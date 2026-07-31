# Captures d'écran à réaliser — guide « Élèves »

Ce fichier n'est pas déployé (`docs/` ≠ `public/docs/`) — c'est une checklist de travail.

Emplacements déjà préparés dans `public/docs/guide/eleve.html` (et copiés à l'identique dans
`guide-en/`, `guide-de/`, `guide-es/`, `guide-it/` — mêmes noms de fichiers image, une seule
capture à faire par écran, pas une par langue sauf si le contenu affiché change de langue).

Une fois les fichiers PNG déposés dans `public/docs/guide/images/` (et si besoin copiés dans les
dossiers `images/` des autres langues), rien d'autre à faire côté HTML : les balises `<img>`
pointent déjà dessus.

## 1. `images/20-eleve-lien-generation.png`
Aperçu d'un QCM de bibliothèque (page Bibliothèques → Parcourir → clic sur un fichier), avec :
- le bouton **« Générer un lien élève »** visible (à côté d'« Ajouter à ma bibliothèque ») ;
- après clic : l'encart affiché avec le **QR code** et le **champ de lien copiable**.

## 2. `images/21-eleve-accueil.png`
Page d'accueil du lecteur élève (`eleve.html?instance=...`), état `landing` :
- nom du QCM affiché en titre ;
- bouton **« Commencer »**.
- Si possible, cadrer pour que ce soit crédible en écran de smartphone (le lecteur élève est
  pensé mobile-first).

## 3. `images/22-eleve-question.png`
Écran de passage d'une question (état `quiz`), idéalement **après validation** d'une réponse pour
montrer :
- le compteur « Question X / Y » ;
- le score provisoire (« Score : n / m ») ;
- la bonne réponse mise en évidence (surlignage vert) ;
- le bouton « Question suivante » (ou « Voir mon score » si dernière question).

## 4. `images/23-eleve-resultat.png`
Écran de résultat final (état `result`) :
- le score final affiché ;
- les deux boutons **« Refaire ce QCM »** et **« Voir l'historique »**.

## 5. `images/24-eleve-historique.png`
Onglet **Historique**, avec au moins deux QCM différents pour illustrer le rappel de révision :
- un QCM avec le rappel **en retard** (texte rouge « J+... : tu devrais le refaire », doit
  remonter en tête de liste) ;
- un QCM **pas encore dû** (texte gris « à refaire dans N jours ») ;
- les étoiles de score (0 à 3, avec éventuellement une demi-étoile) visibles sur les deux ;
- les **3 boutons icône** de chaque QCM bien visibles : ▾ (déplier, avec le nombre de tentatives),
  ↻ (refaire), 🗑 (supprimer) ;
- Bonus si possible : un QCM avec plusieurs tentatives et le bouton ▾ déplié, montrant le détail
  des passages.

## 6. `images/25-eleve-reglages.png`
Nouvel onglet **⚙️** (à côté de « QCM » et « Historique ») :
- le bouton « Effacer toutes les données » bien visible ;
- pas besoin de montrer la boîte de dialogue de confirmation (double `confirm()` natif du
  navigateur, non stylable) — juste l'onglet lui-même.

## Notes
- Les captures 2 à 6 peuvent être prises directement dans `eleve.html` ouvert avec un lien de test
  (`?instance=...&token=...&path=...&name=...`) pointant vers un vrai partage Nextcloud de test.
- Pour forcer artificiellement un historique varié (scénario capture 5) sans attendre plusieurs
  jours réels, il est possible d'insérer des tentatives directement dans IndexedDB (base
  `db_qcmcam2_eleve`, table `attempts`) via la console du navigateur, en import dynamique du
  module `src/lib/ts/services/eleveStorage.ts` (uniquement en dev, via `npm start`).
