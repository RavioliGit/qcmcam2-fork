QCMCam 2 est un projet de réécriture de https://qcmcam.net

QCMCam est un outil de sondage par QCM et carton de vote : les élèves répondent en montrant un carton imprimé (marqueur ArUco) orienté selon la réponse A/B/C/D, et la webcam de l'enseignant lit les votes en direct.

## Auteurs
- Sébastien COGEZ (développeur principal)
- Guillaume VALMONT (passage à Vite.js et conseil sur l'architecture)

Pour les bibliothèques de qcm partagés par défaut sur NextCloud, merci à :
- Laurent Crochet du site qcmweb.fr (QCM de physique et chimie en lycée)
- Olivier Fourrier et Catherine Lavie du site histographie.net (QCM d'histoire géo)

## Pourquoi une deuxième version ?
QCMCam en se voulant efficace n'est pas tout à fait ergonomique : toutes les commandes d'édition et d'utilisation sont visibles à l'usage et il est parfois compliqué de s'y retrouver dans les différents boutons.
Nous avons travaillé à scinder les usages en vues dédiées :
- édition des QCM
- édition des listes de participants
- génération des cartes de vote
- passation des QCM
- analyse des résultats

Nous avons également travaillé à permettre aux usagers d'enregistrer plus facilement leurs QCM (rangement par sections/dossiers, import/export, un second éditeur au format Markdown) et à ajouter des outils de gestion et de gamification de classe (mode duel entre deux groupes, en équipe ou en relais).

De plus, nous travaillons à améliorer la documentation des fichiers pour aider les éventuels co-auteurs de cet outil (voir `CLAUDE.md` à la racine du dépôt pour la documentation technique/architecture).

## Fonctionnalités

- **QCM** : éditeur classique (mise en forme riche, images, mise en page par question, minutage, mélange des réponses, réponses colorées) et éditeur alternatif au format **Markdown** (texte à gauche, aperçu fidèle au diaporama à droite, avec aide-mémoire de syntaxe intégré), import/export (format propre à l'appli et anciens QCM v1), rangement des QCM dans des **sections** (dossiers), copier/couper/coller des questions.
- **Groupes** : création/import de listes d'élèves (fichier ou copier-coller, avec assistant de correspondance de colonnes), attribution des numéros de carte, sous-groupes (aléatoires ou manuels) pour les modes duel/double.
- **Cartes de vote** : génération à l'unité ou en lot, anonymes ou nominatives, et feuilles prêtes à imprimer (A4/A5) téléchargeables directement.
- **Passation (diaporama)** : détection par webcam en direct, mode normal, **mode double** (deux QCM/deux groupes en parallèle) et **mode duel** (deux groupes sur le même QCM, en équipe ou en relais avec podium final), appel, sélection aléatoire d'un participant, affichage des bonnes réponses/statistiques en direct, réglage de la résolution/fréquence d'image de la caméra, **scan par smartphone en complément de la webcam** (appairage par QR code, WebRTC — en cours de test, voir `CLAUDE.md`).
- **Statistiques** : historique des sessions jouées, filtre par groupe, export des scores, actions groupées (export/suppression combinés), création de notes adaptées sur plusieurs sessions, accès direct aux scores depuis la diapo de fin de QCM.
- **Bibliothèques** : parcours en lecture seule de QCM partagés sur des dossiers Nextcloud publics (par exemple le « nuage » Apps Éducation), prévisualisation fidèle avant import, ajout direct à la bibliothèque personnelle.

Une documentation détaillée, avec captures d'écran, est disponible dans [`public/docs/guide/`](public/docs/guide/index.html) (accessible aussi depuis l'application déployée à `/docs/guide/`).

## Licence
QCMCam 2 est sous licence Apache 2.0

# Développement
Pour le tester :
- se rendre sur https://q2.qcmcam.net

Pour développer :
- cloner le dépôt
- `npm install` pour installer les dépendances
- `npm start` pour démarrer le serveur local
- `npm run check` pour vérifier les types (doit rapporter 0 erreur)

Pour le déploiement :
- `npm run build` va créer les fichiers dans le dossier dist/
- uploader les fichiers du dossier `dist/` sur le serveur de production
- uploader également le dossier `proxy/` (relais PHP requis par la fonctionnalité Bibliothèques, non généré par `npm run build` — voir `CLAUDE.md`)
- pour le scan par smartphone : déployer séparément le broker `peer-server/` (application Node.js autonome, voir `peer-server/README.md`)
