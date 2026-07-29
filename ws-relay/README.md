# Relais WebSocket de secours — qcmcam-ws-relay

> ## ⚠️ Statut : bloqué sur o2switch (testé le 29/07/2026, sur `wsrelay.qcmcam.net`)
>
> **Ce relais ne fonctionne pas sur l'hébergement o2switch**, pour la même raison que
> `peer-server/` (cf. l'avertissement en tête de `peerServerConfig.ts` et le ticket
> support en cours) : le reverse proxy Apache/Passenger accepte l'upgrade WebSocket, mais
> **n'achemine aucune frame de données**, puis coupe la connexion.
>
> Mesures relevées lors du test, côté navigateur comme côté serveur :
>
> - la connexion s'établit des deux côtés (`/debug` journalise bien deux `connected`) ;
> - le navigateur émet réellement — `bufferedAmount` ne s'accumule pas d'un envoi à
>   l'autre (36 puis 44 constant, soit la taille du seul message en cours, et non un
>   cumul 36 → 80 → 124…) ;
> - **aucun** événement `message` n'atteint jamais le serveur ;
> - fermeture en **code 1006** (anormale, sans frame de close) ~47 s après la connexion.
>
> Le code de ce relais est fonctionnellement correct : validé en local de bout en bout,
> y compris en simulant un client qui ne répond jamais aux pong natifs. **Inutile de
> chercher un bug ici** — tant que le blocage o2switch n'est pas levé, aucun transport
> WebSocket ne peut fonctionner sur cet hébergement.
>
> Repli prévu par la spec dans ce cas : le **polling HTTP** via un endpoint PHP sur
> qcmcam.net (`docs/specs/webrtc-remote-scan.md`, section *Fallback si le P2P échoue*).
> PHP passe par Apache de façon classique, sans WebSocket, donc sans ce blocage — et
> `proxy/nextcloud.php` prouve déjà que PHP fonctionne sur cet hébergement.

Petite application Node.js séparée (comme `peer-server/` : pas de build Vite, pas de
dépendances partagées avec le dépôt principal), destinée à servir de **repli** pour le
scan de cartes par smartphone (`docs/specs/webrtc-remote-scan.md`) quand le broker
PeerJS configuré (`peerServerConfig.ts`) n'est pas joignable.

Contrairement à `peer-server/` (qui ne fait que de la **signalisation** WebRTC — SDP/ICE
— pour que les deux navigateurs négocient un DataChannel direct), ce relais transporte
lui-même les messages du protocole (`scanProtocol.ts`, votes compris) via une simple
connexion WebSocket : pas de négociation P2P, pas de dépendance à STUN/TURN, donc
utilisable même sur un réseau qui bloque le WebRTC.

## Ce que ce relais fait, et ne fait pas

- Relaie tel quel (sans les interpréter) les messages JSON échangés entre le poste et
  son téléphone-scanner, appairés par un code de session (même code que celui affiché
  en QR par le poste).
- Un seul host (poste) et un seul scanner (téléphone) actifs par code — un deuxième
  scanner sur un code déjà occupé est immédiatement rejeté, exactement comme
  `hostSession()` côté WebRTC (`scanConnection.ts`).
- N'accepte que les connexions dont l'en-tête `Origin` figure dans la liste autorisée
  (voir *Configuration* ci-dessous) — toute autre origine est rejetée avant même
  l'ouverture de la connexion WebSocket.
- Ne stocke rien, ne journalise aucun contenu de message.
- Ne fait pas de découverte multi-sessions ni d'authentification au-delà du code de
  session + de l'origine — mêmes garanties que le broker PeerJS actuel (cf. spec,
  section Sécurité).

## Intégration côté client — pas encore faite

Ce dossier ne fournit que le serveur. Le code du dépôt principal
(`src/lib/ts/services/scanConnection.ts`) ne sait pour l'instant parler qu'au broker
PeerJS. Câbler ce relais comme transport de repli (bascule automatique si le broker
PeerJS est injoignable) est une étape ultérieure, à faire séparément.

## Configuration

Variable d'environnement `QCMCAM_ALLOWED_ORIGINS` (optionnelle), liste d'origines
séparées par des virgules. Sans elle, valeur par défaut :

```
https://qcmcam.net,https://qcmcam.forge.apps.education.fr
```

**Important — l'en-tête `Origin` ne contient jamais de chemin**, seulement
schéma + hôte + port. Une page servie depuis
`https://qcmcam.forge.apps.education.fr/qcmcam2` envoie l'origine
`https://qcmcam.forge.apps.education.fr` (sans `/qcmcam2`) : c'est cette forme sans
chemin qu'il faut renseigner, quelle que soit la sous-page exacte d'où provient la
connexion. Ajouter un chemin dans cette variable n'aurait aucun effet (aucune connexion
ne matchera jamais).

Penser aussi à couvrir une éventuelle variante `www.` si le site y répond
(`https://www.qcmcam.net`) — sinon les visiteurs arrivés par cette forme précise seront
rejetés.

## Déploiement sur l'hébergement o2switch

Mêmes contraintes et même procédure que `peer-server/` (voir son `README.md` pour le
détail) — reverse port binding via Passenger déjà géré par `server.js`, aucun port codé
en dur ailleurs :

1. **Sous-domaine dédié**, distinct de celui du broker PeerJS (ex.
   `wsrelay.q2.qcmcam.net`) pointé vers un dossier **hors** du document root public.
2. **Upload** du contenu de un autre dossier (`package.json`, `server.js`, `.gitignore`) —
   **sans** `node_modules/`.
3. **Setup Node.js App** (outil cPanel) :
   - *Application root* : le dossier uploadé.
   - *Application URL* : le sous-domaine créé à l'étape 1.
   - *Application startup file* : `server.js`.
   - *Node.js version* : la plus récente proposée (aucune dépendance native — `ws` est
     pur JavaScript).
   - Bouton **Run NPM Install**.
   - Variable d'environnement `QCMCAM_ALLOWED_ORIGINS` si les valeurs par défaut ne
     conviennent pas (voir *Configuration*).
   - Démarrer l'application.
4. **Après toute modification du code** : *Restart* explicite depuis l'outil (pas de
   rechargement à chaud).

## Tester le relais

### Santé HTTP simple

```sh
curl https://<sous-domaine>/health
```

Réponse attendue :
`{"status":"ok","allowedOrigins":["https://qcmcam.net","https://qcmcam.forge.apps.education.fr"]}`

### Relais réel (deux clients WebSocket, même principe que le test PeerJS de peer-server/)

Depuis la console du navigateur, sur une page **servie par une des origines
autorisées** (l'en-tête `Origin` est vérifié dès la requête d'upgrade) :

```js
// Onglet 1 — simule le poste
const host = new WebSocket('wss://<sous-domaine>/?code=TEST01&role=host')
host.onmessage = (e) => console.log('host reçoit:', e.data)
host.onopen = () => host.send(JSON.stringify({ v: 1, type: 'hello' }))
```

```js
// Onglet 2 — simule le téléphone
const scanner = new WebSocket('wss://<sous-domaine>/?code=TEST01&role=scanner')
scanner.onmessage = (e) => console.log('scanner reçoit:', e.data)
scanner.onopen = () => scanner.send(JSON.stringify({ v: 1, type: 'ping' }))
```

Chaque message envoyé d'un côté doit apparaître dans la console de l'autre onglet.

## Dépannage

**Connexion refusée immédiatement, sans code de fermeture applicatif (4000/4001)** —
vérifier l'en-tête `Origin` envoyé par le navigateur (doit être dans
`QCMCAM_ALLOWED_ORIGINS`, sans chemin, cf. *Configuration*) : ouvrir l'onglet Réseau des
outils de développement, chercher la requête d'upgrade WebSocket, en vérifier le statut
et les en-têtes de la réponse.

**Fermeture avec le code `4001` (`scanner-already-connected`)** — comportement normal :
un scanner est déjà connecté sur ce code de session, cf. règle "un seul scanner à la
fois" ci-dessus.

**Les deux côtés se connectent bien, mais aucun message ne passe — et les connexions
tombent toutes seules au bout d'une quarantaine de secondes, exactement au même instant**
— constaté en conditions réelles sur o2switch. Cause : le reverse proxy Apache/Passenger
devant ce process **n'achemine pas les frames de CONTRÔLE WebSocket (ping/pong)**,
pourtant répondues automatiquement par tout navigateur conforme. Seules les frames de
**données** traversent ce proxy de façon fiable (même famille de problème que la
compression `permessage-deflate`, déjà contournée dans `peer-server/`).

`server.js` ne se fie donc plus du tout aux pong pour juger de la vie d'une socket : la
liveness se mesure sur l'activité applicative réelle (`IDLE_TIMEOUT_MS`, voir le
commentaire de cette constante). **Ne jamais réintroduire un critère du type « pas de
pong reçu au tick suivant → `terminate()` »** : il tue toutes les connexions saines au
bout de ~40 s, et le symptôme est trompeur (le client se croit connecté, ses envois
partent dans le vide sans la moindre erreur).

Signature caractéristique dans `/debug` (voir ci-dessous) : des événements
`close-or-error` pour les deux rôles à la **même milliseconde**, ~40 s après le
`connected`, sans aucun événement `message` entre les deux.

### Journal de diagnostic `/debug`

```sh
curl https://<sous-domaine>/debug
```

Renvoie le `pid` du process et les 30 derniers événements de routage (connexions,
messages relayés avec présence/état du pair, fermetures) — **jamais le contenu d'un
message**, uniquement des métadonnées. Utile quand les logs de l'outil *Setup Node.js
App* sont introuvables.

Le champ `pid` sert aussi à écarter une autre panne possible : si deux appels rapprochés
renvoient des `pid` différents, c'est que Passenger fait tourner **plusieurs processus**
de l'appli en parallèle. Les rooms vivant en mémoire par processus, un host et un scanner
routés vers deux processus différents ne se verraient jamais (connexion OK des deux
côtés, aucun message relayé). Il faudrait alors forcer une instance unique côté cPanel.

`/debug` et les événements associés sont un outil de mise au point : les retirer une fois
le relais éprouvé en production, ou les garder si le coût (30 objets en mémoire) reste
jugé négligeable.
