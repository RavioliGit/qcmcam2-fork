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
ws-relay/                (Relais WebSocket de secours — inexploitable sur o2switch, cf. son README)
```[cite: 4]

**Transports scan smartphone :** o2switch n'achemine aucune frame de données WebSocket (`peer-server/`+`ws-relay/` KO là-bas). Déploiement cible : VPS Debian (PeerJS + coturn), cf. `docs/deploiement-vps.md`. Repli permanent : `proxy/scanrelay.php`.

## Feats
1. **MD Syntax :** `# Titre`, `## Q {timer=30 shuffle=false}`, `- [x] Vrai`, `- [ ] Faux`[cite: 4].
2. **Imports :** Auto-detect `qcmcam2`, `qcmcam1`, `Markdown`, `Aiken`[cite: 4].
3. **ArUco :** `camera.ts` (res max), `markerdetection.ts` (scan realtime, mode Duel). `detection.showMarkerIds = false` masque les numéros dessinés sur l'image (mode anonyme).
   * **Jeu de cartes :** deux jeux interchangeables, QCMCam (`QCMCAM_4X4_157h3`, 157 cartes) et Live-quiz (`LIVEQUIZ_4X4_50`, 50 cartes, projet forge.apps.education.fr ; codes = matrices d'origine à bits inversés, ici 1 = blanc). Choix dans les réglages (`ModalSettings.svelte`), mémorisé en `localStorage` `qcmcam2-aruco-set` (`services/arucoSet.ts`, pas Dexie : lu par toutes les pages). `marker.ts` lit le jeu à chaque appel ; `markerdetection.ts` recrée son détecteur via `detection.setArucoSet()`. Le poste impose son jeu au smartphone via le champ optionnel `arucoSet` du message `session` (`scanProtocol.ts`) ; le sondage autonome du téléphone a son propre sélecteur (`AnonymeScanSetup.svelte`).
4. **Scan Phone :** `Scan.svelte` (WebRTC / PeerJS + QR Code)[cite: 4].
5. **Bibliothèques distantes :** trois familles de fournisseurs interchangeables, voir `src/lib/ts/services/library/` — WebDAV (Nextcloud/Apps Éducation et tout autre serveur autorisé, partage ou compte) via le proxy `proxy/nextcloud.php`, dont la liste blanche d'hôtes se complète dans `proxy/webdavhosts.php` (non versionné, modèle : `proxy/webdavhosts.php.exemple`) ; dépôts publics GitHub et GitLab (dont `forge.apps.education.fr`) en appel direct depuis le navigateur, sans passer par le proxy[cite: 4].

```
