# Relais de polling HTTP pour le scan par smartphone — `scanrelay.php`

Transport de secours entre le poste et le téléphone-scanner, prévu par
`docs/specs/webrtc-remote-scan.md` (section *Fallback si le P2P échoue*).

## Pourquoi ce relais existe

Deux transports temps réel ont été écrits avant celui-ci, et aucun ne fonctionne sur
l'hébergement o2switch de qcmcam.net :

| Transport | Dossier | Statut |
|---|---|---|
| Signalisation PeerJS (WebRTC) | `peer-server/` | Bloqué par o2switch (ticket support) |
| Relais WebSocket | `ws-relay/` | Bloqué par o2switch (mesuré le 29/07/2026) |
| **Polling HTTP (ce fichier)** | `proxy/` | **Fonctionne** — HTTP classique |

Le reverse proxy Apache/Passenger d'o2switch accepte l'upgrade WebSocket mais
n'achemine **aucune** frame de données, puis coupe la connexion (détail et mesures dans
l'encadré en tête de `ws-relay/README.md`). Seul le HTTP classique passe de façon
fiable ici — ce que `nextcloud.php` démontre déjà en production.

`ws-relay/` reste dans le dépôt : son code est correct (validé en local de bout en bout)
et redeviendra utilisable tel quel le jour où le blocage sera levé, ou si le relais est
déployé ailleurs (VPS, NAS…). Le polling HTTP restera de toute façon utile comme dernier
filet, conformément à la spec.

## Déploiement

Un seul fichier à déposer à côté de `nextcloud.php`, dans le même dossier public
(`proxy/` sur qcmcam.net). Aucune dépendance, aucune extension particulière : PHP seul,
sans cURL — comme `nextcloud.php`.

Le stockage des sessions utilise `sys_get_temp_dir()` (répertoire temporaire du compte
d'hébergement, hors document root, donc jamais servi directement).

## API

Un seul appel, qui dépose et relève en même temps — d'où une seule requête par cycle de
polling, dans les deux sens.

**Requête** (POST, corps JSON, en-tête `X-Requested-With` obligatoire) :

```json
{
  "action": "sync",
  "code": "AB12CD",
  "role": "host",
  "clientId": "identifiant-stable-de-cet-appareil",
  "since": 0,
  "messages": [ { "v": 1, "type": "session", "question": 1, "expectedIds": [0, 1] } ]
}
```

**Réponse** :

```json
{
  "ok": true,
  "since": 12,
  "messages": [ { "v": 1, "type": "votes", "question": 1, "votes": { "0": "A" } } ],
  "peerPresent": true,
  "serverTime": 1785351520
}
```

- `since` : curseur à renvoyer tel quel au cycle suivant. Les messages ne sont pas
  effacés à la lecture — une requête perdue peut être rejouée sans perte tant que le TTL
  (120 s) n'est pas écoulé.
- `peerPresent` : le pair a synchronisé il y a moins de 15 s. Remplace la notion de
  « connexion établie » qu'offrait le WebSocket.
- `messages` : contenu **opaque**, restitué à l'identique. Le relais ne connaît pas le
  protocole applicatif (`src/lib/ts/services/scanProtocol.ts`) et ne valide rien de son
  contenu — les deux extrémités le font déjà (`isScanMessage`).

En cas de refus : `{ "source": "relay", "code": "...", "error": "..." }` avec un statut
HTTP parlant. Codes notables : `scanner_already_connected` (409, un autre téléphone tient
déjà la session), `origin_not_allowed` / `missing_marker_header` (403).

## Règles de fonctionnement

- **Un seul scanner à la fois** par code de session, comme côté WebRTC
  (`hostSession()`, `scanConnection.ts`). La place se libère d'elle-même après 15 s sans
  synchronisation, pour qu'un téléphone ayant perdu le réseau puisse revenir.
- **Un nouveau host remplace toujours l'ancien** (rechargement de page côté poste) : le
  poste est la seule source de vérité pour un code donné.
- **Rien n'est journalisé**, aucun contenu de QCM ne transite (seuls les ids de cartes
  attendus, le numéro de question et les votes, cf. la section Sécurité de la spec).
- **Purge automatique** : messages effacés après 120 s, session entière après 1 h sans
  appel (balayage déclenché au hasard, environ une requête sur vingt).

## Intégration côté client — pas encore faite

Ce fichier ne fournit que le serveur. `src/lib/ts/services/scanConnection.ts` ne sait
pour l'instant parler qu'au broker PeerJS. Câbler ce transport (bascule automatique
lorsque le P2P n'aboutit pas en ~8 s, cf. spec) reste à faire.

## Tester

`scanrelay-test.html` est une page de diagnostic autonome, à servir **depuis une origine
autorisée** (qcmcam.net, q2.qcmcam.net ou la forge) — sinon le relais répond 403.

1. Déposer la page sur le site, l'ouvrir dans deux onglets.
2. Même code de session dans les deux, un rôle différent dans chacun.
3. « Démarrer le polling » des deux côtés : « Pair présent » doit passer à *oui*.
4. « Envoyer un ping » : l'autre onglet le reçoit et répond automatiquement par un pong.

La page envoie aussi un keepalive toutes les 5 s, ce qui rend le diagnostic autonome —
des messages circulent sans qu'on ait à cliquer.

**Penser à retirer cette page du site après le test** : elle n'a rien à faire en
production.

### En local

```sh
cd proxy && php -S 127.0.0.1:8099
```

Puis ouvrir `http://127.0.0.1:8099/scanrelay-test.html`. En local il n'y a pas d'en-tête
`Origin` (same-origin), et l'absence d'`Origin` est acceptée — le test fonctionne donc
sans configuration particulière.
