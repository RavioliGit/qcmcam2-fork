# Broker de signalisation PeerJS — qcmcam-peer-server

Petite application Node.js séparée, indépendante du reste du dépôt QCMCam2 (pas de
build Vite, pas de dépendances partagées) : un broker de signalisation WebRTC
auto-hébergé (paquet npm [`peer`](https://www.npmjs.com/package/peer)), utilisé par la
fonctionnalité de scan des cartes par smartphone (voir
`docs/specs/webrtc-remote-scan.md`). Il ne relaie **aucun** flux vidéo ni vote — juste
les petits messages SDP/ICE nécessaires à deux navigateurs pour négocier un
DataChannel direct entre eux.

## Pourquoi un dossier séparé avec son propre `package.json`

Cette application tourne comme un process Node.js à part (via l'outil *Setup Node.js
App* d'o2switch), pas dans le navigateur — elle n'a donc rien à faire dans l'arbre de
dépendances npm du projet principal (bundlé par Vite) ni dans son build. Voir
`CLAUDE.md` du dépôt principal pour le contexte général du projet.

## Déploiement sur l'hébergement o2switch

Contraintes détaillées dans `docs/specs/webrtc-remote-scan.md` (section *Déploiement du
broker PeerJS sur o2switch*) — déjà respectées par `server.js` : reverse port binding
via le mot-clé `'passenger'`, jamais de port en dur, `http.Server` créé côté
application (pas le `PeerServer()` autonome du paquet `peer`).

1. **Sous-domaine** : créer dans cPanel le sous-domaine choisi pour le broker (ex.
   `peer.q2.qcmcam.net` — nom exact à trancher séparément) et le faire pointer vers un
   dossier **hors** du document root public du site principal (recommandation
   o2switch : le code source d'une appli Node ne doit pas être exposé publiquement si
   l'appli est arrêtée).
2. **Upload** : transférer le contenu de ce dossier (`package.json`, `server.js`,
   `.gitignore`) — **sans** `node_modules/` — dans le dossier créé à l'étape 1, via le
   gestionnaire de fichiers cPanel ou FTP/SFTP.
3. **Setup Node.js App** (outil cPanel) :
   - *Application root* : le dossier uploadé à l'étape 2.
   - *Application URL* : le sous-domaine créé à l'étape 1.
   - *Application startup file* : `server.js`.
   - *Node.js version* : la version la plus récente proposée par l'outil (le paquet
     `peer` est pur JavaScript, aucune compilation native attendue — si `npm install`
     échoue avec des erreurs `gcc`/`node-gyp`, demander le déblocage des compilateurs
     au support o2switch).
   - Bouton **Run NPM Install** de l'outil (pas de `npm install` manuel, sauf accès SSH
     disponible et déjà utilisé pour d'autres besoins).
   - Variable d'environnement `QCMCAM_ALLOWED_ORIGIN` (optionnelle) : à renseigner
     uniquement si l'origine à autoriser en CORS n'est pas `https://q2.qcmcam.net`
     (par exemple pour un premier test depuis `http://localhost:5173`). Sans cette
     variable, `https://q2.qcmcam.net` est utilisé par défaut.
   - Démarrer l'application.
4. **Vérifier les logs** de l'outil : un timeout au démarrage (~90 s) indique un
   problème de reverse port binding (le code actuel le gère déjà correctement — à
   surveiller seulement si l'erreur apparaît malgré tout, par exemple après une
   modification future de `server.js`).
5. **Après toute modification du code** : *Restart* explicite depuis l'outil Setup
   Node.js App — pas de rechargement à chaud.

## Tester avant d'attaquer le code client

Deux vérifications, dans l'ordre, **avant** de commencer la phase 2 (code client dans
le dépôt principal) :

### Test 1 — l'application répond (santé HTTP simple)

```sh
curl https://<sous-domaine-choisi>/health
```

Réponse attendue : `{"status":"ok","allowedOrigin":"https://q2.qcmcam.net"}` (ou l'origine
renseignée via `QCMCAM_ALLOWED_ORIGIN`). Une absence de réponse/timeout signale un
problème de déploiement (reverse port binding, chemin de l'app, etc.) à corriger avant
d'aller plus loin.

### Test 2 — signalisation WebRTC réelle (échange ping/pong entre deux pairs)

`test/index.html` est une page de diagnostic autonome (utilise le client `peerjs` via
CDN, complètement indépendante du dépôt principal — ne pas la déployer sur
qcmcam.net, elle ne sert qu'à ce test manuel) :

1. Ouvrir `peer-server/test/index.html` en local (double-clic, ou tout serveur statique
   type `python3 -m http.server`) dans **deux onglets** de navigateur (idéalement sur
   deux appareils/réseaux différents pour approcher les conditions réelles — ex. un
   poste filaire et un téléphone en 4G).
2. Dans chaque onglet, section 1 : renseigner le host (`<sous-domaine-choisi>`), port
   `443`, path `/`, cocher *Secure*, puis « Se connecter au broker ». Le journal doit
   afficher « Connecté au broker en tant que … ».
3. Noter l'identifiant affiché dans l'un des deux onglets, le coller dans le champ
   « Identifiant du pair distant » de l'**autre** onglet (section 2), puis « Se
   connecter à ce pair ».
4. Une fois « DataChannel ouvert » affiché des deux côtés, cliquer « Envoyer un ping »
   dans l'un des deux onglets : l'autre onglet doit recevoir le ping et répondre
   automatiquement par un pong, visible dans les deux journaux.

Ce test valide le broker et la négociation WebRTC de bout en bout (signalisation +
DataChannel réel) sans qu'une seule ligne du code client final (dans le dépôt
principal) n'ait été écrite.

## Dépannage

**Chromium se déconnecte juste après la connexion au broker, avec une erreur console
du type « WebSocket connection to 'wss://…/peerjs?…' failed: One or more reserved bits
are on » (et Firefox reste connecté mais l'appairage n'aboutit jamais)** — corruption
constatée en conditions réelles sur l'hébergement o2switch : le reverse proxy
Apache/Passenger devant ce process ne relaie pas les frames WebSocket compressées de
façon transparente. `server.js` désactive maintenant la compression WebSocket
(`permessage-deflate`, via `createWebSocketServer`) pour éliminer cette source de
corruption — si l'erreur réapparaît après un déploiement, vérifier que la version
déployée de `server.js`/`package.json` (avec la dépendance `ws`) est bien à jour, puis
*Restart* explicite depuis l'outil Setup Node.js App.

## Ce que ce dossier ne couvre pas (volontairement)

Pas de serveur TURN (v1 de la spec n'en a pas — fallback prévu en polling HTTP côté
client), pas d'authentification sur le broker lui-même (seule la génération d'un id de
session aléatoire côté client protège contre une connexion non désirée — voir la
section *Sécurité* de la spec), pas de code client QCMCam (`Peer`/DataChannel/protocole
de votes) : tout ceci arrive dans une phase ultérieure, après validation des deux tests
ci-dessus.
