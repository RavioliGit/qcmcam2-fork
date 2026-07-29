#!/usr/bin/env python3
"""
Vérifie de bout en bout qu'un serveur TURN alloue bien un relais, avec
authentification par identifiants éphémères (le mode `use-auth-secret` de
coturn, cf. docs/deploiement-vps.md).

Contrairement à la page Trickle ICE, ce test dit précisément à quelle étape
ça échoue : joignabilité, authentification, ou allocation.

Usage :
    python3 turn-check.py <hote> <username> <credential> [port]

<username> et <credential> sont les identifiants éphémères générés sur le
serveur (ou par turncredentials.php). Ce ne sont PAS le secret partagé : ils
expirent au bout d'une heure et sont destinés à être transmis au navigateur.
"""
import hashlib
import hmac
import os
import socket
import struct
import sys

# Méthodes et classes STUN/TURN utilisées ici (RFC 5389 et RFC 5766).
BINDING_REQUEST = 0x0001
ALLOCATE_REQUEST = 0x0003
ALLOCATE_SUCCESS = 0x0103
ALLOCATE_ERROR = 0x0113
MAGIC_COOKIE = 0x2112A442

ATTR_USERNAME = 0x0006
ATTR_MESSAGE_INTEGRITY = 0x0008
ATTR_ERROR_CODE = 0x0009
ATTR_REALM = 0x0014
ATTR_NONCE = 0x0015
ATTR_XOR_RELAYED_ADDRESS = 0x0016
ATTR_REQUESTED_TRANSPORT = 0x0019


def pad4(data: bytes) -> bytes:
    """Les attributs STUN sont alignés sur 4 octets."""
    reste = len(data) % 4
    return data if reste == 0 else data + b'\x00' * (4 - reste)


def attribut(type_attr: int, valeur: bytes) -> bytes:
    return struct.pack('>HH', type_attr, len(valeur)) + pad4(valeur)


def construire(methode: int, tid: bytes, attributs: bytes) -> bytes:
    return struct.pack('>HHI', methode, len(attributs), MAGIC_COOKIE) + tid + attributs


def lire_attributs(message: bytes) -> dict:
    attributs = {}
    position = 20
    while position + 4 <= len(message):
        type_attr, longueur = struct.unpack('>HH', message[position:position + 4])
        valeur = message[position + 4:position + 4 + longueur]
        attributs[type_attr] = valeur
        position += 4 + longueur
        if longueur % 4:
            position += 4 - (longueur % 4)
    return attributs


def signer(message: bytes, cle: bytes) -> bytes:
    """
    MESSAGE-INTEGRITY porte sur le message dont le champ « longueur » inclut
    déjà l'attribut de signature à venir (24 octets), mais dont le corps
    s'arrête avant lui — subtilité de la RFC qui fait échouer la plupart des
    implémentations naïves.
    """
    longueur_annoncee = len(message) - 20 + 24
    prefixe = message[:2] + struct.pack('>H', longueur_annoncee) + message[4:]
    return hmac.new(cle, prefixe, hashlib.sha1).digest()


def decoder_adresse_xor(valeur: bytes, tid: bytes) -> str:
    famille = valeur[1]
    port = struct.unpack('>H', valeur[2:4])[0] ^ (MAGIC_COOKIE >> 16)
    if famille == 0x01:
        brut = struct.unpack('>I', valeur[4:8])[0] ^ MAGIC_COOKIE
        adresse = socket.inet_ntoa(struct.pack('>I', brut))
    else:
        masque = struct.pack('>I', MAGIC_COOKIE) + tid
        octets = bytes(a ^ b for a, b in zip(valeur[4:20], masque))
        adresse = socket.inet_ntop(socket.AF_INET6, octets)
    return f'{adresse}:{port}'


def echanger(sock, hote, port, message, timeout=5):
    sock.settimeout(timeout)
    sock.sendto(message, (hote, port))
    return sock.recvfrom(4096)[0]


def main():
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(1)
    hote, username, credential = sys.argv[1], sys.argv[2], sys.argv[3]
    port = int(sys.argv[4]) if len(sys.argv) > 4 else 3478

    print(f'Serveur : {hote}:{port} (UDP)')
    try:
        print(f'Résolution : {socket.gethostbyname(hote)}\n')
    except OSError as e:
        print(f'ECHEC — le nom ne se résout pas : {e}')
        sys.exit(1)

    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    # Étape 1 — joignabilité, sans aucune authentification.
    print('1. Joignabilité (Binding Request)')
    try:
        reponse = echanger(sock, hote, port, construire(BINDING_REQUEST, os.urandom(12), b''))
        print(f'   OK — le serveur répond ({len(reponse)} octets)\n')
    except socket.timeout:
        print('   ECHEC — aucune réponse. Port filtré, ou coturn arrêté.')
        sys.exit(1)

    # Étape 2 — première tentative d'allocation, volontairement sans
    # identifiants : le serveur doit répondre 401 en fournissant realm et nonce.
    print('2. Défi d\'authentification (Allocate sans identifiants)')
    tid = os.urandom(12)
    requete = construire(
        ALLOCATE_REQUEST, tid,
        attribut(ATTR_REQUESTED_TRANSPORT, struct.pack('>BBBB', 17, 0, 0, 0))
    )
    try:
        reponse = echanger(sock, hote, port, requete)
    except socket.timeout:
        print('   ECHEC — pas de réponse à Allocate alors que Binding passait.')
        sys.exit(1)

    attributs = lire_attributs(reponse)
    realm = attributs.get(ATTR_REALM, b'').decode('utf-8', 'replace')
    nonce = attributs.get(ATTR_NONCE, b'')
    if not realm or not nonce:
        code = attributs.get(ATTR_ERROR_CODE, b'')
        print(f'   ECHEC — ni realm ni nonce reçus. ERROR-CODE brut : {code!r}')
        sys.exit(1)
    print(f'   OK — realm « {realm} », nonce reçu\n')

    # Étape 3 — allocation authentifiée. La clé « long-term credential »
    # combine username, realm et mot de passe (ici le HMAC éphémère).
    print('3. Allocation authentifiée')
    cle = hashlib.md5(f'{username}:{realm}:{credential}'.encode('utf-8')).digest()
    tid = os.urandom(12)
    corps = (
        attribut(ATTR_REQUESTED_TRANSPORT, struct.pack('>BBBB', 17, 0, 0, 0))
        + attribut(ATTR_USERNAME, username.encode('utf-8'))
        + attribut(ATTR_REALM, realm.encode('utf-8'))
        + attribut(ATTR_NONCE, nonce)
    )
    partiel = construire(ALLOCATE_REQUEST, tid, corps)
    complet = construire(
        ALLOCATE_REQUEST, tid,
        corps + attribut(ATTR_MESSAGE_INTEGRITY, signer(partiel, cle))
    )
    try:
        reponse = echanger(sock, hote, port, complet)
    except socket.timeout:
        print('   ECHEC — aucune réponse à l\'allocation authentifiée.')
        sys.exit(1)

    type_reponse = struct.unpack('>H', reponse[:2])[0]
    attributs = lire_attributs(reponse)

    if type_reponse == ALLOCATE_SUCCESS:
        relais = attributs.get(ATTR_XOR_RELAYED_ADDRESS)
        detail = decoder_adresse_xor(relais, tid) if relais else 'adresse non fournie'
        print(f'   OK — relais alloué : {detail}\n')
        print('RESULTAT : le serveur TURN fonctionne (joignable, identifiants acceptés,')
        print('           relais effectivement attribué).')
        sock.close()
        return

    if type_reponse == ALLOCATE_ERROR:
        brut = attributs.get(ATTR_ERROR_CODE, b'')
        if len(brut) >= 4:
            numero = brut[2] * 100 + brut[3]
            raison = brut[4:].decode('utf-8', 'replace')
            print(f'   ECHEC — erreur {numero} : {raison}\n')
            if numero == 401:
                print('RESULTAT : identifiants refusés. Trois causes possibles —')
                print('  - le secret de turnserver.conf diffère de celui utilisé pour')
                print('    calculer le credential ;')
                print('  - le credential a été tronqué à la copie (le « = » final compte) ;')
                print('  - l\'horodatage du username est dépassé (validité : 1 h).')
            elif numero == 486 or numero == 508:
                print('RESULTAT : quotas atteints côté serveur (total-quota / user-quota).')
            sys.exit(1)

    print(f'   ECHEC — réponse inattendue, type 0x{type_reponse:04x}')
    sys.exit(1)


if __name__ == '__main__':
    main()
