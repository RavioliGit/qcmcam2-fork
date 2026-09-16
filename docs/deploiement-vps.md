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
| coturn-443 (option, étape 5 bis) | Même relais, pour les clients arrivés par le 443 | 3479, sur 127.0.0.1 |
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
# Après renouvellement du certificat de turn.qcmcam.net :
# - recopie à l'usage exclusif de coturn (TLS du 5349), puis rechargement de
#   coturn. Volontairement limité à ce domaine : coturn n'a aucune raison
#   d'accéder aux autres certificats de la machine ;
# - rechargement de nginx, qui sert lui-même ce certificat sur le 443 si
#   l'étape 5 bis est en place (sans effet gênant sinon).
set -e
SRC=/etc/letsencrypt/live/turn.qcmcam.net
DEST=/etc/coturn/certs

# certbot lance les hooks de déploiement pour CHAQUE certificat renouvelé
# (peer.qcmcam.net compris) : n'agir que pour celui du TURN.
[ "$RENEWED_LINEAGE" = "$SRC" ] || exit 0

install -o root -g turnserver -m 640 "$SRC/fullchain.pem" "$DEST/fullchain.pem"
install -o root -g turnserver -m 640 "$SRC/privkey.pem" "$DEST/privkey.pem"
systemctl reload-or-restart coturn
# Un reload ne coupe aucune connexion en cours (scans, broker PeerJS).
systemctl reload nginx
EOF
chmod +x /etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh
```

Ce hook ne se déclenchant qu'au renouvellement, il faut le lancer une fois à la main pour
la copie initiale, en lui fournissant la variable que certbot positionne d'ordinaire :

```sh
RENEWED_LINEAGE=/etc/letsencrypt/live/turn.qcmcam.net \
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
# user-quota est décompté sur l'étiquette qui suit « : » dans le username, pas
# sur le username entier : proxy/turncredentials.php en tire une aléatoire à
# chaque émission, sans quoi toute l'appli partagerait ces 12 allocations.
# Un couple poste + smartphone en consomme jusqu'à ~16 (≈ 2 par URL TURN), et
# total-quota borne le nombre de séances simultanées.
total-quota=2500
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
recharge coturn et nginx à chaque renouvellement.

`certbot renew --dry-run` valide la méthode de renouvellement, mais **n'exécute pas les
hooks de déploiement** : il ne prouve rien sur ce dernier. Pour le hook, le lancer à la
main comme certbot le ferait, puis vérifier qu'il ignore les autres certificats :

```sh
RENEWED_LINEAGE=/etc/letsencrypt/live/turn.qcmcam.net \
  /etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh && echo OK
systemctl status coturn nginx --no-pager | grep Active

# Doit s'arrêter sur « exit 0 », sans aucun install ni systemctl.
RENEWED_LINEAGE=/etc/letsencrypt/live/peer.qcmcam.net \
  sh -x /etc/letsencrypt/renewal-hooks/deploy/coturn-certs.sh
```

Après un renouvellement réel, la date d'expiration servie doit être celle qu'annonce
`certbot certificates` pour `turn.qcmcam.net`, sur le 5349 comme sur le 443 :

```sh
for p in 5349 443; do
  echo | openssl s_client -connect turn.qcmcam.net:$p -servername turn.qcmcam.net 2>/dev/null \
    | openssl x509 -noout -enddate
done
```

## 5 bis. TURNS sur le port 443 (réseaux d'établissement filtrés)

Optionnel : à faire seulement si le TURN sur 3478/5349 ne suffit pas déjà (cas d'un
réseau scolaire qui ne laisse sortir que le port 443, HTTP/HTTPS mis à part). Un
navigateur en scan smartphone ne fait aucune différence entre « HTTPS classique » et
« TLS vers un serveur TURN » : les deux sont juste une connexion TLS vers un port 443,
distingués côté serveur uniquement par le nom du serveur demandé pendant la poignée de
main TLS (SNI, en clair même avant le chiffrement). C'est ce qui permet de faire cohabiter
deux services sur le même 443 sans qu'ils se marchent dessus : nginx regarde le SNI sans
déchiffrer, et aiguille le flux vers l'un ou l'autre.

Contrainte qui dicte tout le montage : **coturn doit connaître l'adresse réelle du
client**. Derrière un simple relais nginx, il voit `127.0.0.1` et le renvoie dans
`XOR-MAPPED-ADDRESS` ; Firefox rejette alors la réponse d'allocation (aucun candidat
`relay`, erreur ICE `701` au bout d'environ 13 s), quand Chromium, lui, l'accepte. La seule
voie offerte par coturn est le PROXY protocol, mais son `tcp-proxy-port` (vérifié dans les
sources, de la 4.6.1 à la branche principale) n'accepte que du TCP **en clair**, et
s'applique à **tous** les ports TCP de l'instance. D'où trois étages :

1. nginx, sur le 443 public, aiguille par SNI sans déchiffrer et préfixe chaque flux d'un
   en-tête PROXY portant l'adresse du client ;
2. pour `turn.qcmcam.net`, un second bloc nginx termine le TLS et retransmet en clair à
   coturn, précédé d'un nouvel en-tête PROXY ;
3. une **seconde instance coturn**, dédiée, lit cet en-tête. L'instance principale
   (3478/5349) n'est pas touchée.

Or le 443 public est déjà pris par le bloc HTTPS de `peer.qcmcam.net` (ajouté par certbot
à l'étape 4). Le partage se fait donc en deux temps : le bloc existant recule sur un port
interne, et un bloc `stream` prend sa place sur le 443 public pour aiguiller par SNI.

### Le module stream de nginx

```sh
nginx -V 2>&1 | tr ' ' '\n' | grep stream
```

- Rien de listé : réinstaller avec `apt install -y nginx-full` (remplace `nginx-light`
  sans perdre la configuration, le module y est compilé en dur).
- `--with-stream=dynamic` : ajouter en toute première ligne de `/etc/nginx/nginx.conf`
  (avant tout `http {}`) :

  ```conf
  load_module modules/ngx_stream_module.so;
  ```

- `--with-stream` (sans `=dynamic`) : rien à faire, déjà compilé en dur.

Le montage exige aussi `--with-stream_realip_module` et `--with-stream_ssl_module` dans
cette même liste. Si `stream_realip` manque, le paquet Debian ne suffit pas : passer au
paquet `nginx` du dépôt officiel nginx.org, qui compile tous les modules stream.

### Reculer le bloc HTTPS de peer.qcmcam.net

Dans `/etc/nginx/sites-available/peer.qcmcam.net`, le bloc ajouté par certbot à l'étape 4
ressemble à ceci — seules les lignes `listen` changent, tout le reste (`location`,
`proxy_pass`, en-têtes) reste identique :

```nginx
server {
    server_name peer.qcmcam.net;

    # proxy_protocol : l'étage stream préfixe chaque flux de l'adresse du client.
    listen 127.0.0.1:8443 ssl proxy_protocol;
    listen [::1]:8443 ssl proxy_protocol;
    # … que ces deux lignes restituent : les journaux et $remote_addr montrent le
    # vrai client, et plus 127.0.0.1.
    set_real_ip_from 127.0.0.1;
    set_real_ip_from ::1;
    real_ip_header proxy_protocol;

    ssl_certificate /etc/letsencrypt/live/peer.qcmcam.net/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/peer.qcmcam.net/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    location / {
        # … inchangé
    }
}
```

Le bloc `listen 80` (redirection HTTP→HTTPS + défi ACME) reste public, inchangé : seul le
443 est contesté, pas le 80.

`proxy_protocol` sur `listen` est **obligatoire** : l'étage stream envoie l'en-tête à tous
ses destinataires sans distinction, et un bloc qui ne l'attend pas répond
`400 Bad Request` à chaque requête. Il en va de même pour **tout autre site HTTPS** de ce
nginx : chacun recule sur son propre port local (`127.0.0.1:8444`, …), avec
`proxy_protocol` et les trois lignes `real_ip`, et reçoit sa ligne dans les `map`
ci-dessous. Un seul `listen 443` public oublié ailleurs suffit à faire échouer le `bind`
du bloc stream, et nginx refuse alors de redémarrer entièrement.

### La seconde instance coturn

Même secret, même realm et mêmes interdictions que l'instance principale ; elle n'écoute
qu'en TCP clair sur `127.0.0.1:3479`, derrière nginx. coturn ne sait pas inclure un
fichier dans un autre : la configuration est complète, et **le secret doit rester
identique** à celui de `/etc/turnserver.conf` (et de `proxy/turnconfig.php`).

```sh
install -o root -g turnserver -m 640 /dev/null /etc/turnserver-443.conf
```

```conf
# /etc/turnserver-443.conf — instance dédiée aux clients arrivés par le 443.
# Tous ses flux passent par nginx, qui termine le TLS et transmet l'adresse réelle
# du client dans un en-tête PROXY : sans elle, Firefox rejette les allocations.

listening-ip=127.0.0.1
# Active le PROXY protocol. Chez coturn, il vaut pour tous les ports TCP de
# l'instance et n'accepte que du TCP en clair : c'est la raison d'être de cette
# seconde instance.
tcp-proxy-port=3479
# Aucun autre écouteur : 3478/udp et 5349 appartiennent à l'instance principale.
no-udp
no-dtls
no-tls

use-auth-secret
static-auth-secret=REMPLACER-PAR-LE-SECRET-DE-TURNSERVER-CONF
realm=turn.qcmcam.net
fingerprint

# L'instance n'écoute que sur 127.0.0.1 : sans relay-ip, elle ouvrirait ses relais
# sur cette adresse et annoncerait un XOR-RELAYED-ADDRESS inutilisable.
# Adresse publique du VPS (enregistrement A de turn.qcmcam.net).
relay-ip=137.74.167.105

# Plage distincte de l'instance principale (49152-65535), pour que les deux ne se
# disputent jamais un port. À garder cohérente avec la règle ufw ci-dessous.
min-port=40000
max-port=49151

# --- Cloisonnement : identique à l'instance principale, à ne surtout pas alléger ---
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

total-quota=2500
user-quota=12
bps-capacity=0

no-cli
# Journal dans journald, distinct de l'instance principale : journalctl -u coturn-443
syslog
```

Le service se calque sur celui du paquet Debian, pour en garder l'utilisateur, le type
et le cloisonnement ; seuls changent le fichier de configuration et, s'ils y figurent, le
fichier PID et le dossier d'exécution (partagés, l'arrêt d'une instance effacerait ceux de
l'autre) :

```sh
sed -e 's|/etc/turnserver.conf|/etc/turnserver-443.conf|g' \
    -e 's|/run/turnserver/|/run/turnserver-443/|g' \
    -e 's|^RuntimeDirectory=turnserver$|RuntimeDirectory=turnserver-443|' \
    -e 's|turnserver\.pid|turnserver-443.pid|g' \
    "$(systemctl show -P FragmentPath coturn)" > /etc/systemd/system/coturn-443.service
cat /etc/systemd/system/coturn-443.service   # relire : plus aucune mention de turnserver.conf
systemctl daemon-reload
systemctl enable --now coturn-443
ss -ltnp | grep 3479                         # doit montrer 127.0.0.1:3479, turnserver
```

### Le bloc stream

Nouveau fichier `/etc/nginx/stream.conf.d/qcmcam-443.conf` (créer le dossier), inclus
depuis `/etc/nginx/nginx.conf` par un bloc `stream {}` ajouté au même niveau que `http {}`
(jamais à l'intérieur) :

```conf
# /etc/nginx/nginx.conf, en dehors de http {}
stream {
    include /etc/nginx/stream.conf.d/*.conf;
}
```

```conf
# /etc/nginx/stream.conf.d/qcmcam-443.conf

# --- Étage 1 : le 443 public, aiguillage par SNI sans déchiffrer ---
#
# IPv4 et IPv6 sont aiguillés séparément, chacun vers une adresse locale de sa
# famille. Raison : à l'étage 2, le module realip remplace l'adresse du client
# mais pas l'adresse locale, et nginx écrit les deux dans l'en-tête PROXY. Un
# client IPv6 arrivé sur 127.0.0.1 produirait « PROXY TCP6 <IPv6> 127.0.0.1 »,
# que coturn rejette (« proxy protocol violated »).
map $ssl_preread_server_name $qcmcam_443_v4 {
    turn.qcmcam.net 127.0.0.1:4443;   # étage 2, ci-dessous
    default         127.0.0.1:8443;   # nginx http, reculé plus haut
}
map $ssl_preread_server_name $qcmcam_443_v6 {
    turn.qcmcam.net [::1]:4443;
    default         [::1]:8443;
}

server {
    listen 443;
    ssl_preread on;
    proxy_pass $qcmcam_443_v4;
    # Préfixe chaque flux de l'adresse du client, pour TOUS les destinataires :
    # chacun doit donc l'attendre (listen … proxy_protocol).
    proxy_protocol on;
    # Une session de scan dure une heure, comme le proxy_read_timeout du bloc
    # HTTPS d'origine — sans lui le flux TURN serait coupé bien avant la fin
    # d'un cours.
    proxy_timeout 3600s;
}

server {
    listen [::]:443 ipv6only=on;
    ssl_preread on;
    proxy_pass $qcmcam_443_v6;
    proxy_protocol on;
    proxy_timeout 3600s;
}

# --- Étage 2 : TLS de turn.qcmcam.net terminé ici, TCP clair vers coturn-443 ---
server {
    listen 127.0.0.1:4443 ssl proxy_protocol;
    listen [::1]:4443 ssl proxy_protocol;

    # Adresse du client = celle de l'en-tête PROXY reçu de l'étage 1 ; c'est elle
    # que proxy_protocol, plus bas, transmet à coturn.
    set_real_ip_from 127.0.0.1;
    set_real_ip_from ::1;

    # nginx (root) lit directement le certificat certbot ; la copie de
    # /etc/coturn/certs reste réservée à l'instance principale.
    ssl_certificate     /etc/letsencrypt/live/turn.qcmcam.net/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/turn.qcmcam.net/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;

    proxy_pass 127.0.0.1:3479;
    proxy_protocol on;
    proxy_timeout 3600s;
}
```

```sh
nginx -t && systemctl reload nginx
```

nginx sert désormais lui-même le certificat de `turn.qcmcam.net` sur le 443 : il doit
être rechargé à chaque renouvellement, faute de quoi le 443 servirait un certificat
expiré trois mois plus tard. Le hook `coturn-certs.sh` de l'étape 5 s'en charge
(`systemctl reload nginx` en dernière ligne) — à vérifier sur une installation antérieure
à cette section, dont le hook ne rechargeait que coturn.

### Pare-feu

Le 443 est déjà autorisé (étape 2), et `4443`, `8443`, `3479` restent locaux. Seule la
plage de relais de la seconde instance est à ouvrir :

```sh
ufw allow 40000:49151/udp         # Relais de coturn-443
```

### Vérifier

`tools/turn-check.py` en mode `tls` teste le chemin complet (SNI, certificat, allocation)
et affiche les réponses déchiffrées :

```sh
python3 tools/turn-check.py turn.qcmcam.net '<username>' '<credential>' 443 tls
```

- `XOR-MAPPED-ADDRESS` doit porter l'**adresse publique du poste de test** — jamais
  `127.0.0.1` (sinon l'en-tête PROXY est perdu en route, et Firefox échouera) ;
- `XOR-RELAYED-ADDRESS` doit porter l'IP publique du VPS, sur un port de 40000 à 49151
  (preuve que c'est bien `coturn-443` qui a répondu).

En cas d'échec, `journalctl -u coturn-443` : `proxy protocol violated` désigne un en-tête
PROXY mal formé ou absent (cf. la séparation IPv4/IPv6 de l'étage 1).

Lancé aussi sur `5349 tls`, le script permet de comparer les deux trajets champ par champ.
Il libère son allocation en fin de test ; ce n'est pas le cas d'un navigateur fermé
brutalement ni d'un script interrompu, dont les allocations occupent `total-quota` et
`user-quota` jusqu'à expiration (600 s). Des essais répétés finissent donc en
`486 Allocation Quota Reached` : attendre, ou redémarrer l'instance concernée sur une
machine sans séance en cours.

Puis confirmer que `https://peer.qcmcam.net/health` répond toujours (branche `default` des
`map` : un `400 Bad Request` signale un `listen` sans `proxy_protocol`). Enfin, tester
dans **Firefox** — le navigateur qui a imposé ce montage — la page
[Trickle ICE](https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/)
avec l'URI `turns:turn.qcmcam.net:443?transport=tcp` et les identifiants de l'étape 6 :
un candidat `relay` doit apparaître en moins d'une seconde.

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
        'turns:turn.qcmcam.net:443?transport=tcp',
    ],
];
```

La dernière ligne suppose le multiplexage nginx/coturn de l'étape 5 bis fait ; sans lui,
retirer cette URL (coturn n'écoute alors sur rien en 443, la négociation TLS y échouerait
pour rien au lieu de simplement ne pas être tentée).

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

**Le TURN sur 443**, si l'étape 5 bis a été faite — même script, en TLS (`… 443 tls`) ;
voir la vérification de cette étape pour les champs à contrôler, et tester aussi dans
Firefox.

**En conditions réelles** — le cas qui motive tout ce chantier est le poste filaire au
collège avec le téléphone en 4G. C'est celui à vérifier en priorité, une fois l'étape 7
faite.

## 9. Entretien

```sh
journalctl -u qcmcam-peer -f     # journal du broker
journalctl -u coturn -f          # journal de coturn
journalctl -u coturn-443 -f      # journal de la seconde instance (étape 5 bis)
```

- Les mises à jour de sécurité Debian méritent d'être automatisées :
  `apt install unattended-upgrades`.
- Surveiller de temps à autre le trafic de coturn : une consommation sans rapport avec
  l'usage en classe signalerait un détournement, malgré les quotas et les
  `denied-peer-ip`. Le cas échéant, changer le secret partagé (dans
  `/etc/turnserver.conf` **et** dans `turnconfig.php`) invalide instantanément tous les
  identifiants en circulation.
