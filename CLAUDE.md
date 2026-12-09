# CLAUDE.md

## Langue

Répondre toujours en français.

## Aperçu

**QCMCam 2** est un outil de sondage/QCM en classe (réécriture de qcmcam.net). L'enseignant projette les questions et les élèves répondent à l'aide de cartes physiques (marqueurs ArUco imprimés) orientées (A/B/C/D), lues en direct par webcam ou smartphone.

## Cmds

* `npm install` — Installe deps
* `npm start` — Dev Vite
* `npm run build` — Build prod (`dist/`)
* `npm run preview` — Preview prod local
* `npm run check` — Typecheck TS (`svelte-check` + `tsc`). **0 err req.**
* `npx eslint` — Lint JS/TS
* `npm test` — Suite Vitest (services purs, sans DOM)

## TS Traps

* Vendored (`katex.mjs`, `aruco.js`, `cv.js`) : `// @ts-nocheck` req.
* `tsconfig.json` : `"types": []` (fix type `setInterval`/`setTimeout` DOM).
* **`import ... from 'vitest'` dans un fichier sous `src/` casse le typage DOM de toute l'appli si on ne l'isole pas.** `vitest` tire transitivement `vite/dist/node/index.d.ts`, qui contient `/// <reference types="node" />` : une directive triple-slash s'applique à **tout le programme TypeScript**, pas seulement au fichier qui la déclenche — et `"types": []` ci-dessus ne la filtre pas, puisqu'il ne bloque que l'inclusion *automatique* de `node_modules/@types/*`, pas une référence explicite tirée par un import. Sans précaution : `setInterval`/`setTimeout` retypés en `NodeJS.Timeout` partout, une dizaine de composants Svelte cassés alors qu'ils n'ont pas changé. Parade : `tsconfig.json` exclut `src/**/*.test.ts`, un `tsconfig.test.json` dédié type ces fichiers à part (où la directive ne fait pas de dégât), et `npm run check` enchaîne trois passes (`svelte-check`, puis les deux `tsc -p`).

## Arch & Rules

* **Nav :** Pas de routeur. Params URL `?view=`, `?action=`. Entry `App.svelte`. Nav obligatoire via `goToView()` (`src/lib/ts/services/navigation.ts`).
* **Pages secondaires :** entrées Vite séparées (`vite.config.ts`, `rollupOptions.input`), 1 `X.html` racine + 1 `src/main-X.ts`. Pas de `store.ts`/`storage.ts`/`navigation.ts` dans ces bundles. Ajouter le `.html` au tableau `content` de `scripts/build-vendor-css.mjs`.
  * `eleve.html` : lecteur QCM autonome élève.
  * `anonyme.html` : sondage anonyme, poste (`components/anonyme/`). Réglages en localStorage `qcmcam2-anonyme-*` (`services/anonymeSettings.ts`), résultats volatils (`services/anonymeResults.ts`, **pas** `models/votes.ts` : exigerait `Question` donc Dexie), caméra persistée par deviceId (`services/anonymeCamera.ts`).
  * `anonyme-scan.html` : scan smartphone du sondage anonyme (`components/anonyme/scan/`), modes connecté (PeerJS inchangé) et autonome. **Seule page à manifeste PWA** (`public/manifest-anonyme-scan.webmanifest`, `start_url` fixe = pas de code de pairage figé dans un raccourci) : le mode autonome ne dépend d'aucun réseau. Ailleurs (`index.html`), raccourci d'écran d'accueil par les seules balises `apple-*` + astuce UI (`services/homeScreenShortcut.ts`, partagé avec `Scan.svelte`).
  * **Hauteur plein écran (pages téléphone) :** `100dvh` (repli `100vh` juste avant), sinon la barre d'outils du navigateur masque le bas de page — rien ne défile, elle ne se rétracte donc jamais.
* **State :** Stores Svelte (`src/lib/ts/services/store.ts`). Mutate array => `$store = $store`.
* **DB :** Dexie IndexedDB `db_qcmcam2` (`src/lib/ts/services/storage.ts`).
* **Dexie Rule :** Raw object interdit. Réhydrater via `Model.remake(raw)`.
* **CSS appli :** Défaut = `<style>` du composant. `src/styles/` réservé au partagé : `base.css` (surcharges Bulma + contenu CKEditor, importé par `main.ts`), `question.css` (rendu d'une question, 5 vues), `show.css` (grille du diaporama, dossier `show/`). Ordre figé dans `main.ts`. DOM créé en JS (`utils.DOM.create`) => `:global()` obligatoire.
* **CSS tiers :** Sources dans `vendor-css/` (hors `public/`, non déployé). `public/css/vendor.css` = élagué + concaténé, **généré** par `npm run css:vendor`. Jamais éditer à la main. Élagage sûr **tant qu'aucune classe n'est construite dynamiquement** (`'prefix-' + var`) : cette règle est la condition de validité de tout le dispositif.

## Models (`src/lib/ts/models/`)

* `Qcm` : QCM, ordre, import/export.
* `Question` : HTML, timer, answers (0 ans = slide info).
* `Answer` : Option (`content`, `isCorrect`, `color`).
* `Group` / `Student` : Classes & num cartes (`links_groups_students`).
* `QcmList` : Index mémoire sélecteur.
* `Section` : Dossier QCM. Arborescence (`parentId`, 0 = racine) => `services/sections.ts` (aplatissement, chemin de dossiers Nextcloud, création à l'import).
* `Session` : Stats sessions (normal/double/duel).
* `Votes` : Agrégateur/filtrage realtime.
* `Config` : Prefs app.

## Structure

```text
src/
  main.ts
  components/            (UI par vue)
  lib/
    ts/
      models/            (Classes & Dexie)
      services/          (Stores, storage, camera, markerdetection, nav, MD, WebRTC, bibliothèques)
    js/                  (aruco, chartjs, ckeditor5, katex, quill)
  styles/                (CSS global : base.css, question.css, show.css)
public/
proxy/nextcloud.php      (Relais WebDAV)
proxy/scanrelay.php      (Repli polling HTTP votes poste/scan — seul transport OK sur o2switch)
proxy/turncredentials.php (Identifiants TURN éphémères ; secret dans turnconfig.php, non versionné)
peer-server/             (Signalement PeerJS)
turn-worker/             ([fork] Worker Cloudflare : identifiants TURN éphémères pour GitHub Pages, URL via VITE_TURN_CREDENTIALS_ENDPOINT)
ws-relay/                (Relais WebSocket de secours — inexploitable sur o2switch, cf. son README)
```[cite: 4]

**Transports scan smartphone :** o2switch n'achemine aucune frame de données WebSocket (`peer-server/`+`ws-relay/` KO là-bas). Déploiement cible : VPS Debian (PeerJS + coturn), cf. `docs/deploiement-vps.md`. Repli permanent : `proxy/scanrelay.php`.

## Feats
1. **MD Syntax :** `# Titre`, `## Q {timer=30 shuffle=false}`, `- [x] Vrai`, `- [ ] Faux`[cite: 4].
2. **Imports :** Auto-detect `qcmcam2`, `qcmcam1`, `Markdown`, `Aiken`[cite: 4].
3. **ArUco :** `camera.ts` (res max), `markerdetection.ts` (scan realtime, mode Duel). `detection.showMarkerIds = false` masque les numéros dessinés sur l'image (mode anonyme).
   * **Jeu de cartes :** quatre jeux interchangeables, QCMCam (`QCMCAM_4X4_157h3`, 157 cartes), QCMCam 1 (`QCMCAM1_4X4_125`, 125 cartes imprimées de la première version, `../qcmcam` : chaque ligne de la grille est un des 4 motifs `0010/0011/1110/1011`, la carte 16 est le code 142 du générateur ; deux codes y diffèrent d'un bit rotations comprises, donc `ARUCO_MAX_HAMMING` = 1 = lecture exacte seulement, jamais de correction) et Live-quiz (`LIVEQUIZ_4X4_50`, 50 cartes, projet forge.apps.education.fr ; codes = matrices d'origine à bits inversés, ici 1 = blanc) ; le quatrième, `grid5` (`GRID5X5_63`, 63 cartes 5×5 **sans bordure noire** : 18 cellules de gabarit communes, distance minimale 2 rotations comprises donc `ARUCO_MAX_HAMMING` = 1, lecture exacte seulement), n'est **jamais généré** : `generationSet()` (`arucoSet.ts`) fait retomber `marker.ts` sur les cartes QCMCam, et son nom de marque n'apparaît que dans le libellé des Réglages (autre part : « 5×5 (63 cartes) »). Il suit un chemin à part d'`aruco.js` (`dictionary.border === false`) : candidats par enveloppe convexe (`CV.convexHull` ; les 4 coins sont toujours noirs), redressement à 50 px, et `maxHullDeviation` (0,05) refuse un carré dont un coin est coupé : sans lui une carte à une cellule fausse se lisait comme une autre (carte 29, cellule 1 inversée, lue comme la 25, distance 0). Ne pas relâcher ce seuil ni le remplacer par un rapport d'aires (le carré approché en perd 2 à 4 % même sans défaut : le rappel tombe à 50 %). Il ne suffit pas seul (un coin masqué ou une rangée blanche donne un trapèze que l'écart ne distingue pas d'une carte inclinée) : `minCellConfidence` (0,3) refuse toute lecture dont la cellule la plus douteuse est à cheval sur les deux couleurs, signe d'une grille décalée ; au banc, 0 lecture à mauvais id sur 6300 cartes à une cellule fausse (4 rotations) aux côtés de 30, 40, 60 et 100 px, mais **1 cas résiduel** (carte 22, cellule 15, rotation 3, aux côtés de 70, 80 et 160 px : un coin isolé redonne exactement une autre carte) ; coût : rappel par image de 98,8 à 96,1 % à 40 px (rattrapé par le vote), rien à 60 px et plus (banc de 1728 cartes dégradées). Ne pas monter le seuil à 0,5 : le rappel à 40 px tombe à 72 %. Choix dans les réglages (`ModalSettings.svelte`), mémorisé en `localStorage` `qcmcam2-aruco-set` (`services/arucoSet.ts`, pas Dexie : lu par toutes les pages). `marker.ts` lit le jeu à chaque appel ; `markerdetection.ts` recrée son détecteur via `detection.setArucoSet()`. Le poste impose son jeu au smartphone via le champ optionnel `arucoSet` du message `session` (`scanProtocol.ts`) ; le sondage autonome du téléphone a son propre sélecteur (`AnonymeScanSetup.svelte`).
   * **Fiabilité de la lecture (ne pas défaire) :** `aruco.js` juge chaque cellule sur sa zone centrale (`cellMargin`, 2 px sur 8) et n'accepte une lecture à 1 bit d'erreur que si la cellule à corriger est proche du seuil noir/blanc (`maxCorrectionConfidence`, 0,5), parmi les deux plus douteuses des 16 (`maxCorrectionRank`, 1) et sur un quadrilatère presque carré (`maxCorrectionAspect`, 2 ; une lecture exacte n'est jamais refusée pour sa forme). Sans cela, un panneau clair à bordure sombre avec une tache est lu « carte 1 » (code à 14 cellules blanches sur 16) : constaté en salle ; sans la règle du rang, la lettre « B » de l'interface ou une étiquette à chiffres sont validées comme cartes. Ne pas imposer la lecture exacte à la carte 1, la vraie carte y perd jusqu'à 30 points de rappel. `detect()` fait deux passages de recherche de carrés : pleine résolution (fenêtre de seuillage 5x5) puis image réduite de moitié (fenêtre 7x7, `findCoarseCandidates`), avec coins ajustés au sous-pixel (`refineCorners`) et fusion des doublons (`mergeMarkers`). Le second passage existe parce que la fenêtre 5x5 ne remplit pas la bordure noire d'une carte grosse ou floue (80 px, flou de 2 px : 0 lue sur 128 avec un seul passage) ; les coins au sous-pixel sont indispensables à ce passage (1 px de l'image réduite = 2 px). Les tampons de `detect()` (dont ceux de l'image réduite) sont des `Uint8Array`/`Int32Array` (30 % plus rapide) ; ne jamais en mélanger avec des tableaux ordinaires dans `cv.js` (déoptimisation JIT, ×6). `markerdetection.ts` vote sur une fenêtre glissante de 20 images (`minVotes` 6 points, exact = 2, corrigé = 1 ; comptée en images et non en secondes pour ne pas pénaliser un poste lent), un seul poids par id et par image ; la réponse validée reste acquise quand la carte est baissée, et l'appel (`getSeenIds`) exige la même validation.
4. **Scan Phone :** `Scan.svelte` (WebRTC / PeerJS + QR Code)[cite: 4]. Caméra et boucle d'analyse des pages smartphone (`Scan.svelte`, `AnonymeScanApp.svelte`) : `services/phoneCamera.ts`. **Toujours demander une taille** (`phoneCameraConstraints()`, 1920x1080 en `ideal`) : sans elle Chrome Android et Safari iOS ouvrent en 640x480 et les cartes du fond de salle sont illisibles. Boucle par `startDetectLoop()` (pas `setInterval`, qui empile les analyses sur un téléphone lent et fige l'image). La résolution réelle du flux s'affiche dans le bandeau d'état.
5. **Bibliothèques distantes :** trois familles de fournisseurs interchangeables, voir `src/lib/ts/services/library/` — WebDAV (Nextcloud/Apps Éducation et tout autre serveur autorisé, partage ou compte) via le proxy `proxy/nextcloud.php`, dont la liste blanche d'hôtes se complète dans `proxy/webdavhosts.php` (non versionné, modèle : `proxy/webdavhosts.php.exemple`) ; dépôts publics GitHub et GitLab (dont `forge.apps.education.fr`) en appel direct depuis le navigateur, sans passer par le proxy[cite: 4].

```
