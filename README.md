QCMCam 2 est un projet de réécriture de https://qcmcam.net

QCMCam est un outil de sondage par QCM et carton de vote.

## Pourquoi une deuxième version ?
QCMCam en se voulant efficace n'est pas tout à fait ergonomique : toutes les commandes d'édition et d'utilisation sont visibles à l'usage et il est parfois compliqué de s'y retrouver dans les différents boutons.
Nous allons travailler à scinder les usages :
- édition des QCM
- édition des listes de participants
- passation des QCM
- analyse des résultats

Nous travaillerons également à permettre aux usager d'enregistrer plus facilement leurs QCM et à ajouter des outils de gestion et gamification de classe.

De plus, nous travaillerons à améliorer la documentation des fichiers pour aider les éventuels co auteurs de cet outil.

## Licence
QCMCam 2 est sous licence Apache 2.0

# Développement
Pour le tester :
- cloner le dépot
- lancer un serveur depuis le répertoire public/ (extention Live Server de VSCode par exemple)

Pour développer :
- cloner le dépôt
- npm install
- npm run tsc pour compiler le ts en js
- modifier les fichiers dans le dossier src si nécessaire
- tester sur le live serveur depuis le répertoire src/

Pour le déploiement :
- gulp pour générer les fichiers concernant la page principale dans public
- gulp update-generator pour générer les fichiers concernant le générateur de cartes (markers)
- uploader les fichiers de public/ sur un serveur

Ou plus simplement, rendez-vous sur le site de développement : https://q2.qcmcam.net