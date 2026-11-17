# Jeu de cartes grille 5×5 sans bordure — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lire un quatrième jeu de 63 cartes (grille 5×5 sans bordure noire) en choisissant `grid5` dans Réglages, sans jamais générer ces cartes.

**Architecture:** `aruco.js` gagne un type de dictionnaire « sans bordure » (`border: false`) : candidats par enveloppe convexe du contour, grille 5×5 lue en entier, lecture exacte seulement. Les trois jeux existants gardent leur chemin. La génération de cartes retombe sur le jeu QCMCam quand `grid5` est choisi.

**Tech Stack:** TypeScript, Svelte 4, Vite, Vitest (services purs, sans DOM), `aruco.js` / `cv.js` vendored (`// @ts-nocheck`).

**Spec:** `docs/superpowers/specs/2026-11-17-jeu-cartes-grille5-design.md`

## Global Constraints

- Branche `feat/jeu-cartes-grille5`. Chaque commit se termine par la ligne `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Identifiant interne `grid5`, dictionnaire `GRID5X5_63`, `ARUCO_MAX_HAMMING.grid5` = 1 (lecture exacte seulement).
- **Le nom de marque du jeu de cartes ne figure que dans les libellés `settings.arucoSet.grid5` des 5 locales `src/lib/ts/locales/header/*.ts`.** Nulle part ailleurs : code, commentaires, tests, `CLAUDE.md`, plans, messages de commit. Ce plan écrit `<MARQUE>` là où le libellé la porte ; le contrôleur la fournit (c'est le nom donné dans la demande initiale de l'utilisateur).
- Nom neutre dans le sélecteur du sondage autonome : `ARUCO_SET_NAMES.grid5` = `'5×5 (63 cartes)'`.
- Aucune génération ni téléchargement de ces cartes : avec `grid5` choisi, les vues de génération proposent les cartes QCMCam (dictionnaire `QCMCAM_4X4_157h3`, 157 cartes) sans rien mentionner du jeu choisi.
- Ne pas toucher aux trois jeux existants (mêmes lectures qu'avant : tous les tests existants restent verts).
- `cv.js` : jamais de tableaux ordinaires mêlés aux `Uint8Array`/`Int32Array` des tampons de `detect()`. Les points de contour sont déjà des objets `{x, y}` en tableaux ordinaires (comme pour `approxPolyDP`) : l'enveloppe convexe travaille sur ceux-là seulement.
- Ne jamais commiter `docs/live-quiz.forge.apps.education.fr-main/` (ignoré par git) ni le banc local de la tâche 4.
- Lint : `npx eslint <fichiers modifiés>` seulement, jamais `npx eslint` seul.

## Review Focus

- Une carte vue avec **une seule cellule fausse** (doigt, tache) ne doit jamais être lue comme une autre carte : distance minimale 2 → refus. Test en tâche 3.
- Cartes des trois jeux à bordure montrées avec `grid5` choisi, et cartes `grid5` montrées avec chacun des trois jeux : aucune lecture. Test en tâche 3.
- Image vide, entièrement noire, bruit pur, ou contour dégénéré (moins de 3 points, points alignés) : aucun marqueur, aucune exception. Tests en tâches 2 et 3.
- Carte petite (40 px de côté) ou bords encochés (les 63 cartes ont des encoches variables) : lue exactement. Test en tâche 3.
- Valeur `grid5` déjà mémorisée en `localStorage` ou reçue dans le message `session` du poste : acceptée partout (`isArucoSet`, `isScanMessage`), détecteur construit sans exception. Test en tâche 1.

---

### Task 1: Jeu `grid5` : dictionnaire et réglage

**Files:**
- Modify: `src/lib/js/aruco.js` (`AR.DICTIONARIES`, `AR.Dictionary._initialize`, `generateSVG`, `generateCANVAS`)
- Modify: `src/lib/ts/services/arucoSet.ts`
- Test: `src/lib/ts/services/arucoSet.test.ts`

**Interfaces:**
- Produces: `ArucoSet` inclut `'grid5'` ; `ARUCO_SETS`, `ARUCO_SET_NAMES`, `ARUCO_DICTIONARY_NAMES.grid5 = 'GRID5X5_63'`, `ARUCO_MAX_HAMMING.grid5 = 1` ; `new AR.Dictionary('GRID5X5_63')` avec `.border === false`, `.markSize === 5`, `.nBits === 25`, `.codeList` de 63 chaînes de 25 bits (1 = cellule claire, ligne par ligne, carte tenue droite, A en haut). Un dictionnaire à bordure a `.border === true` (aucun changement de comportement).

- [ ] **Step 1: Écrire les tests** dans un nouveau `describe('jeu 5x5 sans bordure', …)` de `arucoSet.test.ts` :
  - `contient 63 codes de 25 bits distincts` : `codeList` de longueur 63, `new Set(...).size === 63`, chaque code `length === 25`.
  - `deux cartes diffèrent d'au moins 2 bits, rotations comprises` : pour toute paire (a, b) et tout quart de tour k de b (k = 0 exclu si a = b), distance de Hamming ≥ 2 ; une carte diffère d'au moins 4 bits de chacune de ses propres rotations non nulles. Aide : rotation d'un quart de tour horaire d'une chaîne de 25 bits lue comme grille 5×5.
  - `n'a pas de bordure et ne se génère pas` : `border === false`, `markSize === 5`, `generateCANVAS(0)` et `generateSVG(0)` lèvent.
  - `jeu valide, mémorisable, accepté` : `isArucoSet('grid5')` vrai, `setArucoSet('grid5')` puis `getArucoSet()` rend `'grid5'`, `ARUCO_MAX_HAMMING.grid5 === 1`, `ARUCO_SET_NAMES.grid5 === '5×5 (63 cartes)'`, `isScanMessage({ v: 1, type: 'session', expectedIds: [1], question: 0, multipleAnswerMode: false, changeOpinion: true, arucoSet: 'grid5' })` vrai (import depuis `./scanProtocol`), `new AR.Detector({ dictionaryName: ARUCO_DICTIONARY_NAMES.grid5, maxHammingDistance: 1 })` sans exception.

- [ ] **Step 2: Lancer** `npx vitest run src/lib/ts/services/arucoSet.test.ts` — attendu : échecs (`grid5` inconnu).

- [ ] **Step 3: Implémenter.**
  - `aruco.js` : entrée `GRID5X5_63: { nBits: 25, border: false, tau: 1, codeList: [...] }` avec ces 63 nombres, dans l'ordre (carte n = indice n−1) :
    `4106, 20482, 20494, 528386, 528398, 544774, 544778, 4198402, 4198414, 4214790, 4214794, 4722694, 4722698, 4739074, 4739086, 2101250, 2101262, 2117638, 2117642, 2625542, 2625546, 2641922, 2641934, 6295558, 6295562, 6311938, 6311950, 6819842, 6819854, 6836230, 6836234, 5122, 5134, 21510, 21514, 529414, 529418, 545794, 545806, 4199430, 4199434, 4215810, 4215822, 4723714, 4723726, 4740102, 4740106, 2102278, 2102282, 2118658, 2118670, 2626562, 2626574, 2642950, 2642954, 6296578, 6296590, 6312966, 6312970, 6820870, 6820874, 6837250, 6837262`
    (`_hex2bin` les convertit déjà en 25 bits). Commentaire de l'entrée : jeu de 63 cartes 5×5 sans bordure noire, 18 cellules de gabarit communes, distance minimale 2 rotations comprises, d'où `tau: 1`.
  - `_initialize` : `this.border = dictionary.border !== false` ; `this.markSize = Math.sqrt(nBits) + (this.border ? 2 : 0)`. Initialiser `this.border = true` dans le constructeur à côté de `tau`.
  - `generateSVG` et `generateCANVAS` : lèvent `'The dictionary "…" has no printable cards.'` quand `!this.border`.
  - `arucoSet.ts` : ajouter `'grid5'` aux types, listes, noms (`'5×5 (63 cartes)'`), dictionnaire, `ARUCO_MAX_HAMMING` (1) ; compléter les commentaires (lecture exacte seulement, comme `qcmcam1`) sans nom de marque.

- [ ] **Step 4: Lancer** `npx vitest run src/lib/ts/services/arucoSet.test.ts` — attendu : PASS, anciens tests compris. Puis `npm run check` — attendu : 0 erreur (les `Record<ArucoSet, …>` ailleurs doivent compiler ; sinon les compléter).

- [ ] **Step 5: Commit** — `feat: dictionnaire et réglage du jeu grid5`.

---

### Task 2: Enveloppe convexe dans `cv.js`

**Files:**
- Modify: `src/lib/js/cv.js` (nouvelle fonction après `CV.perimeter`)
- Test: `src/lib/ts/services/cvHull.test.ts` (nouveau)

**Interfaces:**
- Produces: `CV.convexHull(points: Array<{x: number, y: number}>): Array<{x: number, y: number}>` — sommets de l'enveloppe seulement (sans doublon ni point aligné sur un côté), mêmes objets que ceux de `points`, sens quelconque mais constant. Moins de 3 points distincts ou tous alignés : rend les sommets distincts (0 à 2).

- [ ] **Step 1: Écrire les tests** (`import CV from '../../js/cv.js'`) :
  - `rend les 4 coins d'un carré encoché` : contour d'un carré de 50 px dont les bords ont des encoches de 10 px → exactement les 4 coins.
  - `ignore les doublons et les points alignés` : points d'un segment, plus doublons → ≤ 2 sommets.
  - `entrée vide, d'un point, de deux points` : pas d'exception, longueur égale au nombre de points distincts.
  - `un polygone déjà convexe est rendu tel quel` (triangle, ordre de départ quelconque).

- [ ] **Step 2: Lancer** `npx vitest run src/lib/ts/services/cvHull.test.ts` — attendu : FAIL (`CV.convexHull is not a function`).

- [ ] **Step 3: Implémenter `CV.convexHull`** par chaîne monotone d'Andrew (tri par x puis y, produit vectoriel strictement positif). Ne modifier aucune autre fonction.

- [ ] **Step 4: Relancer** le fichier de test — attendu : PASS.

- [ ] **Step 5: Commit** — `feat: enveloppe convexe dans cv.js`.

---

### Task 3: Détecteur sans bordure

**Files:**
- Modify: `src/lib/js/aruco.js` (`detect`, `findCandidates`, `findMarkers` appelant, `getMarker`, `isCorrectionPlausible`)
- Test: `src/lib/ts/services/arucoSet.test.ts`

**Interfaces:**
- Consumes: `CV.convexHull` (tâche 2), `Dictionary.border` (tâche 1).
- Produces: `new AR.Detector({ dictionaryName: 'GRID5X5_63', maxHammingDistance: 1 }).detect(image)` rend des `AR.Marker` (`id` 0-based, `corners` dans l'ordre qui donne la réponse via `answerFromCorners`, `hammingDistance` 0).

- [ ] **Step 1: Écrire les tests** dans le `describe('jeu 5x5 sans bordure')` de la tâche 1, avec un aide `renderGrid5(code: string, quarterTurns: number, options?: { cell?: number, margin?: number, flip?: number })` : image RGBA, grille 5×5 (bit 1 = blanc, `flip` = indice de cellule inversée), marge blanche de `margin` cellules (défaut 1, `cell` défaut 12), tournée de `quarterTurns` quarts de tour horaires comme `renderMarker` :
  - `lit les 63 cartes aux 4 orientations` : pour chaque carte et chaque tour, un seul marqueur, `id` = indice, `hammingDistance` 0, `answerFromCorners(corners)` = `['A','D','C','B'][tours]` (même convention que les autres jeux).
  - `lit une carte de 40 px de côté` : `cell: 8`, cartes 0, 31 et 62, 4 tours.
  - `refuse toute carte dont une seule cellule est fausse` : cartes 0, 20, 62 × les 25 cellules inversées → `[]`.
  - `ne lit pas les cartes des trois jeux à bordure` : 5 cartes de chaque jeu (`renderMarker`/`withBorder` existants) devant le détecteur `grid5` → `[]`.
  - `les cartes grid5 ne sont lues par aucun des trois jeux à bordure` : 5 cartes devant chaque détecteur à bordure → `[]`.
  - `image vide, entièrement noire ou bruitée : aucun marqueur` : blanche, noire, bruit pseudo-aléatoire à graine fixe, sans exception.

- [ ] **Step 2: Lancer** `npx vitest run src/lib/ts/services/arucoSet.test.ts` — attendu : les tests de lecture échouent, les refus peuvent déjà passer.

- [ ] **Step 3: Implémenter** dans `aruco.js` :
  - `findCandidates(contours, minSize, epsilon, minLength)` : si `!this.dictionary.border`, remplacer `contour` par `CV.convexHull(contour)` pour l'approximation (`approxPolyDP(hull, CV.perimeter(hull) * epsilon)`) ; le filtre « 4 sommets convexes, arête minimale » reste le même. Pour les coins au sous-pixel, passer à `refineCorners` des points de l'enveloppe suffisamment denses (ajouter des points intermédiaires le long de chaque côté de l'enveloppe) plutôt que le contour encoché, qui fausserait l'ajustement des côtés ; en cas d'échec il rend déjà le polygone d'origine.
  - Appel de `findMarkers` : taille de redressement 50 px pour un dictionnaire sans bordure (10 px par cellule), 49 inchangé sinon.
  - `getMarker` : sans bordure, ni test de bordure noire ni décalage d'une cellule : les 5×5 cellules sont les bits. La grille de données a pour côté `markSize - (border ? 2 : 0)`.
  - `isCorrectionPlausible` : largeur de grille prise sur `confidences.length` au lieu du 4 codé en dur (sans effet pour `tau` = 1).

- [ ] **Step 4: Lancer** `npx vitest run src/lib/ts/services` — attendu : tout PASS, `arucoDetector.test.ts` compris (aucune régression des trois jeux).

- [ ] **Step 5: Commit** — `feat: détecteur de grille 5x5 sans bordure`.

---

### Task 4: Banc local et réglages (non commité)

**Files:**
- Create (hors dépôt, dans le répertoire scratchpad de la session) : script de banc ; ne rien ajouter à git.

- [ ] **Step 1: Écrire le banc.** Rendre les 63 cartes du PDF fourni (`pdftoppm`), orientées comme à l'analyse (A en haut), les placer sur fond blanc puis les dégrader : côté 40, 60, 80, 120 px ; flou gaussien σ 0, 1, 2 ; bruit gaussien σ 0, 8, 16 ; inclinaison 0°, 20°, 35° ; 4 rotations. Lire chaque image avec le vrai `AR.Detector` (`GRID5X5_63`, `maxHammingDistance` 1) ; mesurer rappel (id et réponse corrects), lectures à mauvais id, temps par image. Ajouter 1000 images sans carte (bruit, texte rendu, rectangles, cartes des trois autres jeux) pour les faux positifs.

- [ ] **Step 2: Lancer le banc.** Critères d'acceptation :
  - 0 lecture à mauvais id, toutes conditions confondues ;
  - 0 faux positif sur les 1000 images sans carte ;
  - sans dégradation, côté ≥ 60 px : rappel 100 % ;
  - flou σ 1, bruit σ 8, côté ≥ 60 px, inclinaison ≤ 20° : rappel ≥ 95 % par image ;
  - temps par image du jeu `grid5` ≤ 1,5 × celui du jeu `livequiz` à image égale.

- [ ] **Step 3: Si un critère échoue**, ajuster dans `aruco.js` uniquement pour `grid5` (finesse de `epsilon` sur l'enveloppe, `minSize`, `cellMargin`, passage grossier) et relancer le banc ; relancer aussi `npx vitest run src/lib/ts/services` pour garder les trois jeux inchangés. Consigner les mesures finales dans la mémoire du projet (fichier `etude_detection_aruco_*` existant, section dédiée).

- [ ] **Step 4: Commit** des seuls ajustements d'`aruco.js`, s'il y en a — `fix: réglages de lecture du jeu grid5`.

---

### Task 5: Génération : cartes QCMCam par défaut

**Files:**
- Modify: `src/lib/ts/services/arucoSet.ts`
- Modify: `src/lib/ts/services/marker.ts:9-17` (`currentDictionary`, `getDicLength`)
- Test: `src/lib/ts/services/arucoSet.test.ts`

**Interfaces:**
- Produces: `generationSet(set: ArucoSet): ArucoSet` dans `arucoSet.ts` : rend `'qcmcam'` pour `'grid5'`, le jeu lui-même pour les trois autres.

- [ ] **Step 1: Écrire le test** `les vues de génération proposent les cartes QCMCam pour grid5` : `generationSet('grid5') === 'qcmcam'` ; `generationSet` est l'identité pour `qcmcam`, `qcmcam1`, `livequiz` ; `ARUCO_DICTIONARY_NAMES[generationSet('grid5')]` ouvre un dictionnaire de 157 cartes.

- [ ] **Step 2: Lancer** le fichier de test — attendu : FAIL (`generationSet` absent).

- [ ] **Step 3: Implémenter** `generationSet` (commentaire : la génération ne propose que des jeux imprimables par l'appli) et l'utiliser dans `currentDictionary()` de `marker.ts` : `new AR.Dictionary(ARUCO_DICTIONARY_NAMES[generationSet(getArucoSet())])`. `getDicLength()` suit sans autre changement (157). La détection n'est pas touchée (elle lit `getArucoSet()` directement dans `markerdetection.ts`).

- [ ] **Step 4: Lancer** `npx vitest run` — attendu : PASS.

- [ ] **Step 5: Commit** — `feat: la génération de cartes retombe sur QCMCam pour grid5`.

---

### Task 6: Libellés, documentation, vérification finale

**Files:**
- Modify: `src/lib/ts/locales/header/{fr,en,de,es,it}.ts` (clés `settings.arucoSet.grid5` et `settings.arucoSet.help`)
- Modify: `CLAUDE.md` (puce « Jeu de cartes » de la section Feats)

- [ ] **Step 1: Ajouter `settings.arucoSet.grid5`** dans les 5 locales, avec la marque `<MARQUE>` :
  - fr : `Cartes compatibles <MARQUE> (63 cartes)`
  - en : `Cards compatible with <MARQUE> (63 cards)`
  - de : `Mit <MARQUE> kompatible Karten (63 Karten)`
  - es : `Tarjetas compatibles con <MARQUE> (63 tarjetas)`
  - it : `Carte compatibili con <MARQUE> (63 carte)`

  Compléter `settings.arucoSet.help` de chaque locale : l'appli génère toujours les cartes QCMCam (fr : « L'appli génère toujours les cartes QCMCam. » ; traductions équivalentes dans les quatre autres langues). Le radio apparaît tout seul par `ARUCO_SETS` dans `ModalSettings.svelte` ; le sélecteur de `AnonymeScanSetup.svelte` affiche `ARUCO_SET_NAMES.grid5` sans changement de code.

- [ ] **Step 2: Mettre à jour `CLAUDE.md`** : dans la puce « Jeu de cartes », passer à quatre jeux et décrire `grid5` sans nom de marque : grille 5×5 sans bordure noire (`GRID5X5_63`, 63 cartes, 18 cellules de gabarit communes), lecture exacte seulement (distance minimale 2), candidats par enveloppe convexe (`CV.convexHull`), redressement à 50 px, jamais généré : `marker.ts` retombe sur QCMCam (`generationSet`).

- [ ] **Step 3: Vérifier l'absence du nom de marque hors des libellés** : `git grep -il 'pl[i]ckers'` — attendu : exactement les 5 fichiers `src/lib/ts/locales/header/*.ts` ; `git log --format=%B main..HEAD | grep -ic 'pl[i]ckers'` — attendu : `0`.

- [ ] **Step 4: Vérification complète** : `npm run check` (0 erreur), `npm test` (tout PASS), `npx eslint` sur les fichiers modifiés seulement (`git diff --name-only main` filtré sur `.ts`/`.svelte`, hors `aruco.js`/`cv.js` vendored), `npm run build` (réussit).

- [ ] **Step 5: Commit** — `feat: libellés et documentation du jeu grid5`.
