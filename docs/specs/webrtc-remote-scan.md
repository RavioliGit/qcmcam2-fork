# Spec — Scan des cartes par smartphone (WebRTC)

## Objectif

Permettre au professeur de scanner les cartes ArUco des élèves avec la
caméra de son smartphone, pendant que le poste connecté au vidéoprojecteur
affiche le questionnaire et reçoit les votes en direct. Résout le problème
de lecture en fond de salle (le prof se déplace, la caméra du téléphone
est bien meilleure qu'une webcam) et libère du matériel.

## Principes

- Le téléphone exécute la même détection que le poste (modules
  `camera.ts` + `markerdetection.ts` + `aruco.js` existants, y compris
  l'accumulateur de votes) : **seuls les votes transitent**, jamais de
  flux vidéo. Quelques octets par élève, RGPD-friendly.
- Transport : WebRTC DataChannel via PeerJS (expérience existante sur un
  autre projet), avec fallback si le P2P échoue.
- Aucune installation sur le téléphone : simple page web de q2.qcmcam.net.
- **Broker de signalisation auto-hébergé (décidé, pas une option) :** un
  PeerServer (paquet npm `peer`) est déployé sur l'hébergement o2switch
  « Offre Unique » de qcmcam.net via l'outil *Setup Node.js App* (cPanel).
  On ne dépend pas du broker public `0.peerjs.com` (fiabilité, filtrage
  possible côté réseau collège, dépendance à un tiers).
  Voir la section *Déploiement du broker* ci-dessous pour les contraintes
  précises de cet hébergement, importantes à respecter dans
  l'implémentation.
- **Pas de serveur TURN dans cette v1.** Un hébergement mutualisé façon
  o2switch ne peut pas héberger de relais TURN (Phusion Passenger ne
  route que du HTTP/HTTPS vers une Unix Socket ; un TURN a besoin d'UDP
  natif et d'une large plage de ports pour relayer les flux média, ce
  qu'aucun mutualisé de ce type n'expose). Le fallback en cas d'échec du
  P2P est donc le **polling HTTP** décrit plus bas, pas un relais TURN.
  **Accès à un vrai serveur coturn envisagé plus tard** (sur le NAS
  Synology, ou un service TURN géré) — voir *Évolution future : ajout
  d'un TURN*. Le code doit être écrit pour que l'ajout d'un TURN plus
  tard soit une simple config, sans réécriture (cf. cette section).

## Architecture

### Déploiement du broker PeerJS sur o2switch

Contraintes tirées de la documentation o2switch (Setup Node.js App /
Phusion Passenger), à respecter dans le code du serveur :

- **Reverse port binding obligatoire.** Passenger intercepte l'appel à
  `listen()` et le remplace par une Unix Socket ; il ne faut donc
  **jamais coder un port en dur**. Le serveur PeerJS doit détecter
  Passenger et utiliser le mot-clé spécial, sinon le déploiement part en
  timeout au bout de ~90 s :
  ```js
  if (typeof PhusionPassenger !== 'undefined') {
    PhusionPassenger.configure({ autoInstall: false })
  }
  const port = typeof PhusionPassenger !== 'undefined' ? 'passenger' : 3000
  ```
  Le paquet `peer` expose un `ExpressPeerServer` attachable à un
  `http.Server` classique — c'est ce `http.Server` qui doit appeler
  `listen(port)` avec la valeur ci-dessus, pas `peer` directement.
- **Tout passe en HTTPS standard (443), jamais en WebSocket brut sur un
  port dédié.** PeerJS utilise déjà WebSocket par-dessus une connexion
  HTTP upgradée — compatible avec ce modèle tant que le client PeerJS
  est configuré avec le bon `host`/`path`/`port: 443`/`secure: true` et
  qu'aucune tentative n'est faite de parler à un port nu (ex. 9000, le
  port par défaut de PeerJS en développement).
- **Application root ≠ document root du domaine/sous-domaine** : les
  sources du PeerServer doivent être hors du dossier public, comme
  recommandé par o2switch (sinon code source exposé si l'app est
  arrêtée). Prévoir un sous-domaine dédié (ex.
  `peer.q2.qcmcam.net`) pointé sur l'app via l'outil Node.js.
  Ce sous-domaine doit être ajouté aux instances/origines autorisées
  partout où c'est pertinent (CORS du PeerServer, éventuel proxy).
- **Compilation native :** le paquet `peer` est pur JS (pas de
  dépendance native) — pas de blocage compilateur attendu, mais si
  `npm install` échoue avec des erreurs `gcc`/`node-gyp`, c'est le
  signe qu'il faut demander le déblocage des compilateurs au support
  o2switch (cf. doc).
- **Redémarrage :** après toute mise à jour du code du broker, un
  *Restart* explicite est nécessaire depuis l'outil Setup Node.js App
  (pas de rechargement à chaud).
- **Mémoire/CPU d'un mutualisé :** le PeerServer ne fait que du
  signalement (échange de petits messages SDP/ICE, aucun flux média
  relayé) — charge attendue minime, cohérente avec un mutualisé.
- **Version Node.js :** choisir une version récente disponible sur o2switch
  (au moment de l'écriture, Node.js 22.x LTS).

### Appairage

1. Poste prof : bouton « Scanner avec un smartphone » → génère un id de
   session court (ex. 6 caractères alphanumériques non ambigus) →
   s'enregistre auprès du broker PeerJS auto-hébergé
   (`peer.q2.qcmcam.net`) sous `qcmcam-<id>` → affiche un QR code
   contenant `https://q2.qcmcam.net/scan#<id>` + le code en clair
   (saisie manuelle possible).
2. Téléphone : scan du QR (ou saisie du code) → la page `/scan` se
   connecte au même broker, au pair `qcmcam-<id>` → DataChannel établi.
3. Poste : indicateur visuel de connexion (téléphone connecté / en
   attente / perdu).
4. Configuration PeerJS centralisée dans une seule constante
   (`peerServerConfig.ts` ou équivalent) : host, port, path, `secure`.
   Elle doit être le seul endroit à modifier pour changer de broker ou,
   plus tard, ajouter des serveurs ICE (voir *Évolution future*).

### Protocole de messages (JSON, versionné)

```
{ v: 1, type: "hello", role: "scanner" }
{ v: 1, type: "session", expectedIds: number[], question: number }
{ v: 1, type: "votes", question: number, votes: { [markerId]: "A"|"B"|"C"|"D" } }
{ v: 1, type: "sessionEnd", question: number }
{ v: 1, type: "ping" } / { v: 1, type: "pong" }
```

- Le poste est la source de vérité : il envoie `session` au début de
  chaque question (avec les ids attendus), le téléphone envoie des
  `votes` incrémentaux (uniquement les nouveaux votes validés par
  l'accumulateur), le poste affiche la progression.
- Heartbeat ping/pong (ex. toutes les 5 s) pour détecter la perte de
  connexion et l'afficher des deux côtés.
- Reconnexion automatique avec le même id de session (le téléphone
  réessaie, le poste réaffiche le QR si besoin).

### Fallback si le P2P échoue

Contexte : réseaux de collège filtrés ; téléphone souvent en 4G/5G
(réseau différent du poste) → le P2P direct peut être impossible sans
TURN, et cette v1 n'a pas de TURN (cf. *Principes* et *Évolution
future*).

- Le broker PeerJS auto-hébergé (section ci-dessus) est déjà acquis et
  lève une partie du risque (fiabilité du signalement), mais **ne
  remplace pas un TURN** : il ne fait qu'aider deux pairs à se
  découvrir et négocier, il ne relaie aucun flux si le P2P direct
  échoue au niveau réseau.
- **Fallback en polling HTTP** (v1, indispensable) via un petit endpoint
  PHP sur qcmcam.net : le téléphone POSTe ses votes, le poste les
  récupère en GET (long-polling simple ou intervalle 1 s). Déclenché
  automatiquement si le DataChannel n'est pas établi en ~8 s, ou sur
  perte durable. Les données étant minuscules et pseudonymes (id de
  carte → lettre), le passage serveur reste RGPD-acceptable ; stockage
  éphémère en mémoire/fichier temporaire, purgé à la fin de session
  (TTL court).
- L'UI indique le mode actif (direct / relais HTTP) discrètement.
- Ce fallback restera utile même après l'ajout d'un TURN (dernier
  filet si le TURN lui-même est injoignable), donc ne pas le considérer
  comme du code temporaire à supprimer plus tard.

### Page téléphone `/scan`

- Plein écran, pensée mobile : vue caméra + compteur de votes validés +
  liste des ids manquants (mêmes infos que le retour visuel existant,
  contours verts/rouges).
- Caméra arrière par défaut (`facingMode: environment`) — adapter
  `camera.ts` qui sélectionne aujourd'hui la caméra par index.
- Torche activable si disponible (`torch` dans les capabilities) —
  utile en salle sombre.
- Empêcher la mise en veille pendant le scan (Wake Lock API, avec
  dégradation silencieuse si non supportée).
- Aucune donnée persistée sur le téléphone.

## Parcours utilisateur

1. Le prof lance son QCM sur le poste, choisit « Scanner avec un
   smartphone », scanne le QR affiché.
2. À chaque question, il balaye la salle avec son téléphone ; le poste
   affiche la progression des votes en temps réel ; la question se
   clôt selon les règles existantes (tous détectés + délai, minuteur,
   ou arrêt manuel).
3. En cas de coupure (téléphone en veille, réseau), reconnexion
   automatique sans perte des votes déjà transmis.

## Évolution future : ajout d'un serveur TURN

Non implémenté en v1 (pas d'hébergement adapté disponible pour l'instant
— cf. *Principes*), mais anticipé dans la conception pour rester une
simple config le jour où un vrai coturn est accessible (NAS Synology ou
service géré) :

- **Un seul point d'intégration à prévoir dès la v1** : la config ICE
  passée à `new Peer(...)` (objet `config: { iceServers: [...] }`).
  En v1, ne fournir que les STUN publics habituels (ex. Google STUN) en
  plus du broker maison. Le jour où un TURN existe, il suffit d'ajouter
  une entrée `{ urls: 'turn:...', username, credential }` à ce même
  tableau — **aucune autre partie du code ne doit connaître l'existence
  ou non d'un TURN**.
- Centraliser cette config ICE au même endroit que la config du broker
  (`peerServerConfig.ts`), avec les identifiants TURN en variable
  d'environnement / configuration séparée du code (jamais commités en
  clair si le TURN nécessite un secret partagé).
- Ne pas concevoir de mécanisme de bascule automatique complexe
  broker/TURN : WebRTC gère déjà nativement l'essai des différents
  candidats ICE (host, srflx via STUN, relay via TURN) par ordre de
  préférence ; il n'y a rien à orchestrer manuellement au-delà de
  fournir la bonne liste de serveurs.
- Le fallback HTTP polling (section précédente) reste en place même
  après l'ajout d'un TURN : dernier filet si le TURN lui-même tombe.

## Sécurité

- Id de session aléatoire, non devinable raisonnablement, à durée de
  vie courte (invalide après fermeture de la session de vote).
- Le poste n'accepte qu'un seul scanner connecté à la fois (v1) ;
  message clair si un second tente de se connecter.
- Aucun contenu de QCM transmis au téléphone (seuls les ids attendus et
  le numéro de question) — le téléphone n'affiche pas les questions.

## Critères de done

- [ ] Appairage par QR + saisie manuelle, sur le réseau du collège en
      conditions réelles (poste filaire + téléphone en Wi-Fi ET en 4G).
- [ ] Votes reçus en direct, progression correcte, clôture automatique
      « tous détectés + délai » fonctionnelle avec les votes distants.
- [ ] PeerServer déployé et joignable sur o2switch via Setup Node.js
      App (reverse port binding fonctionnel, pas de timeout au
      démarrage).
- [ ] Bascule automatique en fallback HTTP vérifiée (broker inaccessible
      simulé, ex. app Node stoppée depuis cPanel) et transparente pour
      l'utilisateur.
- [ ] Connexion P2P réussie poste filaire + téléphone Wi-Fi collège
      (cas favorable) ET tentative en poste filaire + téléphone 4G (cas
      probablement défavorable sans TURN — vérifier que le fallback
      HTTP prend le relais proprement dans ce cas).
- [ ] Reconnexion après mise en veille du téléphone sans perte de votes.
- [ ] Wake Lock actif pendant le scan (téléphone ne se verrouille pas).

## Questions ouvertes

- Le poste doit-il pouvoir cumuler webcam locale ET smartphone
  simultanément (deux sources de votes fusionnées dans le même
  accumulateur) ? Techniquement simple avec l'accumulateur actuel —
  proposition : oui en v1, c'est le même chemin de code.
- Nom de domaine exact du broker (`peer.q2.qcmcam.net` proposé) et
  disponibilité du sous-domaine — à créer côté cPanel avant
  l'implémentation.
- Multi-scanners (plusieurs téléphones, AED/collègue qui aide) : v2.
- Quand un TURN sera disponible (NAS ou service géré), refaire le test
  poste filaire + téléphone 4G en conditions réelles pour mesurer le
  gain concret par rapport au fallback HTTP seul — décidera si le
  fallback HTTP peut un jour être rétrogradé en filet de sécurité rare
  plutôt qu'un chemin fréquemment emprunté.
