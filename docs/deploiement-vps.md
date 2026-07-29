# Déploiement du broker PeerJS et de coturn sur un VPS Debian

Procédure d'installation du transport temps réel du scan par smartphone
(`docs/specs/webrtc-remote-scan.md`) sur un VPS OVH sous Debian.

## Pourquoi un VPS

L'hébergement mutualisé o2switch de qcmcam.net ne peut pas faire tourner ce transport :

- son reverse proxy accepte l'upgrade WebSocket mais **n'achemine aucune frame de
  données**, puis coupe la connexion (mesuré le 29/07/2026 — détail dans l'encadré en
  tête de `ws-relay/README.md`). `peer-server/` comme `ws-relay/` y sont donc inutilisables ;
- un serveur TURN y est structurellement impossible : Passenger ne route que du
  HTTP/HTTPS vers une socket Unix, alors qu'un TURN exige de l'UDP natif et une large
  plage de ports.

Le VPS lève les deux limites d'un coup. On y installe :

| Service | Rôle | Port interne |
|---|---|---|
| `peer-server/` | Signalisation WebRTC (SDP/ICE) | 3000, sur 127.0.0.1 |
| coturn | Relais TURN, quand le P2P direct échoue | 3478 / 5349 |
| nginx | Terminaison TLS et reverse proxy | 80 / 443 |

`ws-relay/` n'est **pas** déployé : avec un TURN qui fonctionne, le WebRTC aboutit dans
les cas où il échouait, et son intégration côté client reste à écrire. Son code reste
dans le dépôt, prêt à servir si un réseau bloque un jour jusqu'au TURN.

Le repli en polling HTTP (`proxy/scanrelay.php`, sur qcmcam.net) reste en place : il ne
dépend pas du VPS et constitue le dernier filet, conformément à la spec.

## 0. Prérequis

- Un VPS OVH sous **Debian 13** (ou 12), 2 Go de RAM suffisent largement — les deux
  services consomment ensemble moins de 100 Mo.
- Les deux sous-domaines `peer.qcmcam.net` et `turn.qcmcam.net` pointés vers le VPS
  (étape 0 bis ci-dessous).

Toutes les commandes ci-dessous sont à lancer en root (ou préfixées de `sudo`).

## 0 bis. DNS — la zone de qcmcam.net chez o2switch

**À faire en premier, et avant toute demande de certificat** : Let's Encrypt vérifie que
le domaine pointe réellement vers le serveur qui demande le certificat. Tant que le DNS
n'est pas en place et propagé, les étapes 4 et 5 échouent.

### Relever l'adresse IP du VPS

Dans l'espace client OVH, ou depuis le VPS lui-même :

```sh
ip -4 addr show scope global | grep inet    # IPv4
ip -6 addr show scope global | grep inet6   # IPv6, si présente
```

### Vérifier que la zone à modifier est bien celle d'o2switch

```sh
dig NS qcmcam.net +short
```

Si la réponse cite les serveurs d'o2switch (`ns1.o2switch.net`, `ns2.o2switch.net`),
c'est bien la zone cPanel qui fait autorité — c'est donc là qu'il faut agir. Si elle
cite d'autres serveurs (Cloudflare, OVH, le registrar…), les enregistrements sont à
créer **chez eux**, et modifier la zone cPanel n'aurait aucun effet.

### Les enregistrements à créer

Dans cPanel → **Éditeur de zone** (*Zone Editor*) → **Gérer** sur `qcmcam.net` →
*Ajouter un enregistrement* :

| Nom | Type | TTL | Valeur |
|---|---|---|---|
| `peer.qcmcam.net.` | A | 300 | *IPv4 du VPS* |
| `turn.qcmcam.net.` | A | 300 | *IPv4 du VPS* |
| `peer.qcmcam.net.` | AAAA | 300 | *IPv6 du VPS* (si le VPS en a une) |
| `turn.qcmcam.net.` | AAAA | 300 | *IPv6 du VPS* (si le VPS en a une) |

Un TTL de 300 s (5 min) pendant la mise en place permet de corriger une erreur sans
attendre des heures. Le remonter à 3600 une fois tout validé.

> **Piège n° 1 — ne pas créer de « sous-domaine » cPanel.** L'outil *Sous-domaines* de
> cPanel crée un dossier web **et** un enregistrement A vers l'IP mutualisée d'o2switch,
> ce qui dirigerait `peer.qcmcam.net` vers l'hébergement mutualisé au lieu du VPS. Il
> faut passer uniquement par l'*Éditeur de zone*.

> **Piège n° 2 — supprimer un enregistrement préexistant.** Si `peer` ou `turn` existe
> déjà (A ou CNAME, éventuellement créé lors d'essais antérieurs), le supprimer avant
> d'ajouter le nouveau : deux enregistrements A concurrents pour un même nom font
> répondre l'un ou l'autre au hasard, et le symptôme est déroutant (ça marche une fois
> sur deux). À vérifier notamment si un sous-domaine `peer.q2.qcmcam.net` avait été créé
> lors du déploiement o2switch du broker.

Une zone cPanel contient souvent un enregistrement générique `*` vers l'IP mutualisée.
Ce n'est pas un problème : un enregistrement explicite est plus spécifique et l'emporte.

### Vérifier la propagation

```sh
dig +short peer.qcmcam.net
dig +short turn.qcmcam.net
```

Les deux doivent renvoyer l'IP du VPS, et **rien d'autre**. Si l'IP d'o2switch apparaît
encore, soit le TTL de l'ancien enregistrement n'est pas écoulé, soit un enregistrement
concurrent subsiste (piège n° 2).

Attendre d'avoir la bonne réponse avant de passer aux certificats. Aucun proxy ni CDN ne
doit être interposé : le TURN a besoin d'UDP, qu'aucun proxy HTTP ne relaie.

## 1. Mise à jour et compte de service

```sh
apt update && apt upgrade -y
apt install -y curl git ufw
```

Un compte dédié, sans privilèges, pour faire tourner le broker — jamais root :

```sh
adduser --system --group --home /opt/qcmcam qcmcam
```

## 2. Pare-feu

```sh
ufw allow 22/tcp                  # SSH — à ouvrir en premier, sous peine de se verrouiller dehors
ufw allow 80,443/tcp              # HTTP (challenge Let's Encrypt) et HTTPS
ufw allow 3478                    # STUN/TURN, UDP et TCP
ufw allow 5349                    # TURN sur TLS
ufw allow 49152:65535/udp         # Plage de relais média de coturn
ufw enable
```

> **Attention** : `ufw enable` coupe immédiatement tout ce qui n'est pas autorisé.
> Vérifier que la règle SSH est bien présente (`ufw status`) **avant** de valider, et
> garder la console de secours OVH (KVM) sous la main.

## 3. Node.js et le broker PeerJS

```sh
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
```

Déployer le contenu de `peer-server/` (sans `node_modules/`) dans `/opt/qcmcam/peer-server`,
par exemple via `git clone` du dépôt puis copie, ou en `scp` depuis la machine de dev :

```sh
mkdir -p /opt/qcmcam/peer-server
# ... y déposer package.json, package-lock.json et server.js ...
cd /opt/qcmcam/peer-server
npm ci --omit=dev
chown -R qcmcam:qcmcam /opt/qcmcam
```

Unité systemd, dans `/etc/systemd/system/qcmcam-peer.service` :

```ini
[Unit]
Description=QCMCam — broker de signalisation PeerJS
After=network.target

[Service]
Type=simple
User=qcmcam
Group=qcmcam
WorkingDirectory=/opt/qcmcam/peer-server
ExecStart=/usr/bin/node server.js
Environment=PORT=3000
Environment=HOST=127.0.0.1
Environment=QCMCAM_ALLOWED_ORIGINS=https://q2.qcmcam.net,https://qcmcam.net,https://qcmcam.forge.apps.education.fr
Restart=always
RestartSec=5

# Cloisonnement : le broker n'a besoin de rien écrire sur le disque.
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

```sh
systemctl daemon-reload
systemctl enable --now qcmcam-peer
systemctl status qcmcam-peer
curl http://127.0.0.1:3000/health
```

La réponse attendue est `{"status":"ok","allowedOrigins":[...]}`.

`server.js` n'écoute que sur `127.0.0.1` hors Passenger : le broker n'est jamais joignable
directement depuis Internet, c'est nginx qui termine le TLS devant lui.

## 4. nginx et certificat TLS

```sh
apt install -y nginx python3-certbot-nginx
```

`/etc/nginx/sites-available/peer.qcmcam.net` :

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name peer.qcmcam.net;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        # Indispensable : PeerJS passe par une connexion HTTP upgradée en
        # WebSocket. Sans ces deux en-têtes, la connexion est refusée.
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        # `proxied: true` côté serveur PeerJS s'appuie sur cet en-tête pour
        # savoir qu'il est derrière une terminaison HTTPS.
        proxy_set_header X-Forwarded-Proto $scheme;

        # Une session de scan dure toute une heure de cours, sans forcément
        # beaucoup de trafic : sans cela, nginx couperait au bout de 60 s.
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

```sh
ln -s /etc/nginx/sites-available/peer.qcmcam.net /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d peer.qcmcam.net
```

Certbot ajoute lui-même le bloc TLS et la redirection HTTP→HTTPS, et installe le
renouvellement automatique.

Vérification depuis n'importe quelle machine :

```sh
curl https://peer.qcmcam.net/health
```

## 5. coturn

```sh
apt install -y coturn
```

Activer le service (Debian le livre désactivé) : dans `/etc/default/coturn`, décommenter

```sh
TURNSERVER_ENABLED=1
```

### Certificat pour le TURN

coturn a besoin de son propre certificat pour `turns:` (TLS).

**Ne pas utiliser `certbot certonly --standalone` ici**, même en arrêtant nginx le temps
de l'émission : cette méthode exige le port 80 libre, et elle est réenregistrée comme
méthode de *renouvellement*. Trois mois plus tard, certbot retenterait un renouvellement
automatique, échouerait faute de port 80 (nginx l'occupe), et coturn se mettrait à servir
un certificat expiré — sans que rien ne le signale. Le symptôme côté application serait
un TURN qui cesse brusquement de fonctionner.

La validation passe donc par nginx, déjà en place. Un vhost minimal, dont le seul rôle
est de répondre au défi ACME (`turn.qcmcam.net` n'héberge aucun site web) :

```sh
mkdir -p /var/www/certbot

cat > /etc/nginx/sites-available/turn.qcmcam.net <<'EOF'
# Ce vhost n'existe que pour la validation des certificats Let's Encrypt du
# serveur TURN. Aucun contenu web n'est servi sur ce nom : coturn écoute sur ses
# propres ports (3478/5349), pas sur 80/443.
server {
    listen 80;
    listen [::]:80;
    server_name turn.qcmcam.net;

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 404;
    }
}
EOF

ln -sf /etc/nginx/sites-available/turn.qcmcam.net /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

certbot certonly --webroot -w /var/www/certbot -d turn.qcmcam.net
```

nginx n'est jamais arrêté, et le renouvellement automatique fonctionnera sans intervention.

> **Si le certificat a déjà été émis en `--standalone`** (cas d'un premier essai), la
> méthode reste inscrite dans `/etc/letsencrypt/renewal/turn.qcmcam.net.conf` et le
> renouvellement échouera. Pour la corriger, réémettre une fois en forçant :
>
> ```sh
> certbot certonly --webroot -w /var/www/certbot -d turn.qcmcam.net --force-renewal
> ```
>
> `--force-renewal` est nécessaire : sans lui, certbot constate que le certificat est
> encore valide, ne fait rien, et laisse l'ancienne méthode en place.

Vérifier que le renouvellement automatique fonctionne réellement, pour les deux domaines :

```sh
certbot renew --dry-run
```

Les deux doivent être annoncés en succès. C'est le seul moyen de détecter ce genre de
panne avant qu'elle ne survienne pour de bon.

coturn tourne sous l'utilisateur `turnserver`, qui doit pouvoir lire son certificat.

**Ne pas ouvrir `/etc/letsencrypt/` à un groupe** pour y parvenir : ce dossier contient
*toutes* les clés privées de la machine, dont celle de `peer.qcmcam.net`. Un TURN est un
service exposé sur Internet ; lui donner accès à la clé du broker signifierait qu'une
compromission de coturn emporte aussi celle du broker. (Le groupe `ssl-cert`, parfois
utilisé pour cela, n'existe d'ailleurs pas sur une Debian minimale — il vient du paquet
`ssl-cert`, tiré par apache2 ou postfix.)

À la place, une copie du seul certificat du TURN, dans un dossier qui lui est réservé :

```sh
mkdir -p /etc/coturn/certs
chown root:turnserver /etc/coturn/certs
chmod 750 /etc/coturn/certs
```

Un hook de déploiement certbot rafraîchit cette copie à chaque renouvellement et recharge
coturn — sans lui, coturn continuerait de servir un certificat expiré après le
renouvellement silencieux de certbot :

```sh
cat > /etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh <<'EOF'
#!/bin/sh
# Recopie le certificat de turn.qcmcam.net à l'usage exclusif de coturn, puis
# recharge le service. Volontairement limité à ce domaine : coturn n'a aucune
# raison d'accéder aux autres certificats de la machine.
set -e
SRC=/etc/letsencrypt/live/turn.qcmcam.net
DEST=/etc/coturn/certs
[ -d "$SRC" ] || exit 0
install -o root -g turnserver -m 640 "$SRC/fullchain.pem" "$DEST/fullchain.pem"
install -o root -g turnserver -m 640 "$SRC/privkey.pem" "$DEST/privkey.pem"
systemctl reload-or-restart coturn
EOF
chmod +x /etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh
```

Ce hook ne se déclenchant qu'au renouvellement, il faut le lancer une fois à la main pour
la copie initiale :

```sh
/etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh
ls -l /etc/coturn/certs
```

Les deux fichiers doivent apparaître en `root:turnserver`, mode `-rw-r-----`.

### Secret partagé

```sh
openssl rand -hex 32
```

Garder cette valeur : elle va à la fois dans `/etc/turnserver.conf` ci-dessous **et**
dans `proxy/turnconfig.php` sur qcmcam.net (étape 6). Les deux doivent être rigoureusement
identiques.

### `/etc/turnserver.conf`

```conf
listening-port=3478
tls-listening-port=5349

# Authentification par secret partagé (« TURN REST API ») : aucun compte n'est
# créé, coturn recalcule le HMAC des identifiants éphémères émis par
# proxy/turncredentials.php. Voir l'en-tête de ce fichier pour le mécanisme.
use-auth-secret
static-auth-secret=REMPLACER-PAR-LE-SECRET-GENERE

realm=turn.qcmcam.net
fingerprint

# Copie réservée à coturn, entretenue par le hook certbot ci-dessus — jamais
# les fichiers de /etc/letsencrypt directement (cf. la note sur les clés).
cert=/etc/coturn/certs/fullchain.pem
pkey=/etc/coturn/certs/privkey.pem

# Plage de ports de relais, à garder cohérente avec la règle ufw plus haut.
min-port=49152
max-port=65535

# --- Cloisonnement : à ne surtout pas alléger ---
# Un TURN est un relais réseau ouvert sur Internet. Sans ces interdictions, un
# tiers authentifié pourrait s'en servir pour atteindre des machines du réseau
# interne du VPS ou de son hébergeur — un TURN mal bridé est un outil de
# balayage de réseau privé tout fait.
no-multicast-peers
no-loopback-peers
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
denied-peer-ip=::1
denied-peer-ip=fc00::-fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff
denied-peer-ip=fe80::-febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff

# Garde-fous de charge. Le DataChannel de QCMCam ne transporte que des votes
# (quelques dizaines d'octets), jamais de vidéo : ces plafonds sont très larges
# pour l'usage réel et ne servent qu'à contenir un éventuel détournement.
total-quota=100
user-quota=12
bps-capacity=0

# Interface d'administration désactivée : inutile ici, et c'est une surface
# d'attaque en moins.
no-cli
```

```sh
systemctl enable --now coturn
systemctl status coturn
```

### Renouvellement du certificat

Rien de plus à faire : le hook `coturn-certs.sh` créé plus haut recopie le certificat et
recharge coturn à chaque renouvellement.

Pour s'en assurer sans attendre trois mois :

```sh
certbot renew --dry-run
```

## 6. Côté q2.qcmcam.net : les identifiants éphémères

Déposer `proxy/turncredentials.php` dans le dossier `proxy/` de **q2.qcmcam.net**, à côté
de `nextcloud.php` — c'est cette origine que le code client interroge
(`TURN_CREDENTIALS_ENDPOINT` dans `peerServerConfig.ts`), pour la même raison que
`PROXY_ENDPOINT` du client Nextcloud : l'application est aussi servie depuis la forge
Apps Éducation, où aucun PHP n'est disponible.

Puis y créer `turnconfig.php` à partir de `turnconfig.example.php` :

```php
<?php
return [
    'secret' => 'LE-MEME-SECRET-QUE-STATIC-AUTH-SECRET',
    'urls' => [
        'turn:turn.qcmcam.net:3478?transport=udp',
        'turn:turn.qcmcam.net:3478?transport=tcp',
        'turns:turn.qcmcam.net:5349?transport=tcp',
    ],
];
```

`turnconfig.php` n'est **jamais** versionné (exclu par `proxy/.gitignore`). Son extension
`.php` fait qu'il ne peut pas être lu en clair par un visiteur, même déposé dans le
dossier public : le serveur l'exécute, et il n'affiche rien.

Vérification :

```sh
curl -H 'X-Requested-With: test' https://q2.qcmcam.net/proxy/turncredentials.php
```

La réponse doit contenir un `iceServers` avec un `username` de la forme
`<horodatage>:qcmcam` et un `credential` en base64. Pour vérifier que ces identifiants
sont réellement acceptés par coturn (et donc que les deux secrets sont bien identiques),
voir le test de l'étape 8.

## 7. Côté application — fait

Les deux points d'intégration prévus par la spec sont en place dans le dépôt :

1. `peerServerConfig.ts` pointe sur le broker auto-hébergé (`peer.qcmcam.net`, port 443,
   `secure: true`), et non plus sur le broker public `0.peerjs.com`.
2. Les serveurs ICE sont chargés à la demande depuis `turncredentials.php`, via
   `loadIceServers()` — mise en cache jusqu'à l'approche de l'échéance, et **repli
   silencieux sur les seuls STUN** si l'endpoint est injoignable ou renvoie une réponse
   invalide. Un TURN indisponible dégrade le scan, il ne le casse pas.

`hostSession()` est devenue asynchrone de ce fait (les identifiants sont demandés au
serveur, ils ne peuvent pas être une constante du bundle). `Show.svelte` pose désormais un
verrou de démarrage par côté (`scanSessionsStarting`) : sans lui, deux appels rapprochés à
`startScanSession()` — `syncPreShowScanSessions()` se déclenche à chaque changement de
réglage Caméra/Mode — pourraient franchir le test d'existence pendant l'attente et
enregistrer deux pairs PeerJS pour le même côté, dont un ne serait jamais détruit.

Aucune autre partie du code ne sait qu'un TURN existe, conformément à la spec.

## 8. Vérifier que tout fonctionne

**Le broker** — la page de diagnostic `peer-server/test/index.html`, ouverte dans deux
onglets, avec pour hôte `peer.qcmcam.net`, port 443, chemin `/`, *Secure* coché. La
procédure détaillée est dans `peer-server/README.md` (test 2).

**Le TURN** — utiliser `tools/turn-check.py`, à lancer **depuis une machine extérieure**
au VPS (c'est tout l'intérêt : vérifier le trajet réseau réel) :

```sh
# Identifiants éphémères, obtenus de l'endpoint lui-même
RESP=$(curl -s -H 'X-Requested-With: test' https://q2.qcmcam.net/proxy/turncredentials.php)
U=$(echo "$RESP" | python3 -c "import json,sys; print(json.load(sys.stdin)['iceServers'][0]['username'])")
C=$(echo "$RESP" | python3 -c "import json,sys; print(json.load(sys.stdin)['iceServers'][0]['credential'])")

python3 tools/turn-check.py turn.qcmcam.net "$U" "$C"
```

Ce script distingue les trois étapes — joignabilité, défi d'authentification, allocation
effective d'un relais — et nomme la cause en cas d'échec (secret désynchronisé, credential
tronqué, ticket expiré, quota atteint). Il valide du même coup la chaîne complète, de
`turncredentials.php` jusqu'à coturn.

Sortie attendue en fin de test :

```
3. Allocation authentifiée
   OK — relais alloué : <ip>:<port>
```

La page [Trickle ICE](https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/)
teste la même chose depuis un navigateur, mais son diagnostic est bien plus difficile à
lire : un simple « Not reachable? », sans distinguer un port filtré d'identifiants
refusés ou d'une URI mal saisie. À réserver à une confirmation depuis un vrai navigateur.

Les identifiants expirant au bout d'une heure, en redemander de frais avant chaque test.

**En conditions réelles** — le cas qui motive tout ce chantier est le poste filaire au
collège avec le téléphone en 4G. C'est celui à vérifier en priorité, une fois l'étape 7
faite.

## 9. Entretien

```sh
journalctl -u qcmcam-peer -f     # journal du broker
journalctl -u coturn -f          # journal de coturn
```

- Les mises à jour de sécurité Debian méritent d'être automatisées :
  `apt install unattended-upgrades`.
- Surveiller de temps à autre le trafic de coturn : une consommation sans rapport avec
  l'usage en classe signalerait un détournement, malgré les quotas et les
  `denied-peer-ip`. Le cas échéant, changer le secret partagé (dans
  `/etc/turnserver.conf` **et** dans `turnconfig.php`) invalide instantanément tous les
  identifiants en circulation.
