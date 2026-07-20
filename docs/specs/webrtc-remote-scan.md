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

## Architecture

### Appairage

1. Poste prof : bouton « Scanner avec un smartphone » → génère un id de
   session court (ex. 6 caractères alphanumériques non ambigus) →
   s'enregistre auprès du broker PeerJS sous `qcmcam-<id>` → affiche un
   QR code contenant `https://q2.qcmcam.net/scan#<id>` + le code en clair
   (saisie manuelle possible).
2. Téléphone : scan du QR (ou saisie du code) → la page `/scan` se
   connecte au pair `qcmcam-<id>` → DataChannel établi.
3. Poste : indicateur visuel de connexion (téléphone connecté / en
   attente / perdu).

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
TURN.

- Étape 1 (v1) : broker PeerJS auto-hébergé (PeerServer sur
  l'hébergement existant ou le NAS) si le broker public est filtré —
  config d'URL de broker centralisée.
- Étape 2 (v1 également, indispensable) : fallback en **polling HTTP**
  via un petit endpoint PHP sur qcmcam.net : le téléphone POSTe ses
  votes, le poste les récupère en GET (long-polling simple ou intervalle
  1 s). Déclenché automatiquement si le DataChannel n'est pas établi en
  ~8 s, ou sur perte durable. Les données étant minuscules et
  pseudonymes (id de carte → lettre), le passage serveur reste
  RGPD-acceptable ; stockage éphémère en mémoire/fichier temporaire,
  purgé à la fin de session (TTL court).
- L'UI indique le mode actif (direct / relais) discrètement.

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
- [ ] Bascule automatique en fallback HTTP vérifiée (broker bloqué
      simulé) et transparente pour l'utilisateur.
- [ ] Reconnexion après mise en veille du téléphone sans perte de votes.
- [ ] Wake Lock actif pendant le scan (téléphone ne se verrouille pas).

## Questions ouvertes

- Le poste doit-il pouvoir cumuler webcam locale ET smartphone
  simultanément (deux sources de votes fusionnées dans le même
  accumulateur) ? Techniquement simple avec l'accumulateur actuel —
  proposition : oui en v1, c'est le même chemin de code.
- PeerServer auto-hébergé : sur l'hébergement mutualisé qcmcam.net
  (Node possible ?) ou sur une autre machine ? À trancher selon
  l'hébergement.
- Multi-scanners (plusieurs téléphones, AED/collègue qui aide) : v2.
