# Jeu de cartes « grille 5×5 sans bordure » — conception

Date : 2026-11-17. Branche : `feat/jeu-cartes-grille5`.

## Intention

Des enseignants possèdent déjà un jeu de 63 cartes imprimées, de type grille 5×5 sans bordure
noire. Ils doivent pouvoir les faire lire par QCMCam 2 sans réimprimer. Le jeu est un quatrième
choix dans Réglages, à côté de QCMCam, QCMCam 1 et Live-quiz.

## Objectifs

- Lire les 63 cartes, avec leur orientation (réponse A/B/C/D), par le même vote que les autres jeux.
- Choix dans Réglages, mémorisé comme les autres jeux (`localStorage`), transmis au smartphone par le
  message `session` (champ `arucoSet`).
- Code écrit de zéro. Les 63 codes sont des **données** relevées par script sur le PDF fourni
  (`docs/` est ignoré par git : ni le PDF ni le script d'extraction ne sont commités).

## Non-objectifs et contraintes explicites (décision de l'utilisateur)

- **Aucune génération ni aucun téléchargement de ces cartes.**
- **Le nom de marque ne figure que dans le libellé du radio de Réglages** (chaînes de traduction
  `settings.arucoSet.<id>`, 5 langues). Nulle part ailleurs : ni code, ni identifiants, ni commentaires,
  ni documentation, ni messages de commit, ni vues de génération/téléchargement.
  Identifiant interne : `grid5`. Dictionnaire : `GRID5X5_63`.
- Quand `grid5` est le jeu choisi, les vues de génération et de téléchargement proposent **les cartes
  QCMCam par défaut** (dictionnaire `qcmcam`, 157 cartes), sans aucune mention du jeu choisi.
- Le sélecteur du sondage autonome du smartphone (`AnonymeScanSetup`) n'est pas Réglages : le jeu y
  porte un nom neutre, « 5×5 (63 cartes) ».

## Ce que l'analyse des cartes a établi

- Grille 5×5, aucune bordure noire. Orientée avec A en haut (B à droite, C en bas, D à gauche, comme
  QCMCam) : 18 cellules identiques sur les 63 cartes (gabarit), 7 cellules variables, 63 motifs distincts,
  nombre de cellules noires toujours pair.
- Distance de Hamming minimale entre deux cartes, rotations comprises : 2. On détecte une erreur, on ne
  la corrige pas : lecture exacte seulement (`ARUCO_MAX_HAMMING` = 1, comme QCMCam 1).
- Les 4 coins sont toujours noirs et la tache noire est d'un seul tenant : l'enveloppe convexe du
  contour est le carré entier, bien que les bords aient des encoches.

## Approches considérées

1. **Étendre `aruco.js` par un type de dictionnaire « sans bordure »** (retenue). Réutilise redressement,
   fusion des doublons, passage grossier, vote de `markerdetection.ts`. Les trois jeux existants gardent
   leur chemin.
2. Détecteur séparé en parallèle : duplique tout ce qui entoure la lecture de grille. Écartée.
3. Faire passer la grille pour un marqueur à bordure : impossible, la bordure n'existe pas. Écartée.

## Conception retenue

### `aruco.js` / `cv.js`

- Dictionnaire à champ `border: false` : `markSize = sqrt(nBits)` (5) au lieu de `+ 2`. Les 25 bits
  sont tous des bits de code (gabarit compris), 1 = cellule claire comme ailleurs.
- `generateCANVAS` / `generateSVG` : sans objet pour ce type, ne pas les rendre utilisables.
- Candidats : pour ce type seulement, enveloppe convexe du contour (chaîne monotone), puis
  `approxPolyDP` sur l'enveloppe, filtre « 4 sommets » inchangé. Fonction ajoutée à `cv.js` avec des
  tableaux ordinaires pour les points (comme `approxPolyDP`), jamais mélangée aux `Uint8Array`/`Int32Array`
  des tampons de `detect()` (cf. CLAUDE.md : déoptimisation JIT).
- `getMarker` : branche sans test de bordure ; lecture de la grille 5×5 ; les confiances par cellule
  restent calculées. `isCorrectionPlausible` généralisée à une largeur de grille quelconque (sans effet
  pour ce jeu : `tau` = 1, aucune correction).
- Seuil noir/blanc : Otsu du carré redressé, inchangé.

### Services et UI

- `arucoSet.ts` : type `ArucoSet` étendu à `'grid5'`, `ARUCO_SETS`, noms, dictionnaire, `ARUCO_MAX_HAMMING`.
- `marker.ts` : `currentDictionary()` sert à la génération ; il renvoie le dictionnaire `qcmcam` quand le
  jeu choisi est `grid5`. `getDicLength()` suit (157). La détection, elle, utilise le dictionnaire du jeu choisi.
- `ModalSettings.svelte` : le radio apparaît tout seul par `ARUCO_SETS`. Libellés dans les 5 locales
  `header/*.ts`. Le texte d'aide de Réglages indique que les cartes générées par l'appli sont celles de QCMCam.
- `scanProtocol.ts` : `isArucoSet` couvre déjà le nouveau jeu.
- `CLAUDE.md` : décrire le jeu comme « jeu 5×5 sans bordure (`grid5`) » sans nom de marque.

### Tests

- `arucoSet.test.ts` : 63 codes distincts, distance min 2 rotations comprises, gabarit identique,
  convention d'orientation (rotation → lettre) identique aux autres jeux.
- `arucoDetector.test.ts` : images synthétiques nettes des 63 cartes aux 4 rotations, lues exactement ;
  carte avec une cellule fausse refusée ; panneau/décor non lu.
- Banc local (hors dépôt) : cartes du PDF rendues puis dégradées (flou, bruit, perspective, taille),
  rappel et faux positifs mesurés, comme pour l'étude du jeu QCMCam.

## Risques connus

- Aucune photo de vraies cartes en salle : la robustesse se mesure sur rendus dégradés, la preuve finale
  se fait en classe.
- Les cartes générées par l'appli (QCMCam) ne correspondent pas au jeu détecté quand `grid5` est choisi :
  choix voulu, signalé dans l'aide de Réglages.
- Coût CPU de l'enveloppe convexe sur les contours volumineux : à mesurer sur le banc (le calcul ne
  s'applique qu'au jeu `grid5`).

## Laissé au réalisateur

Algorithme exact de l'enveloppe, seuils de taille minimale des candidats, découpage des fonctions,
formulation des textes des 5 locales.
