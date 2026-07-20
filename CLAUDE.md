# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

QCMCam 2 is a rewrite of https://qcmcam.net — a classroom multiple-choice-quiz (QCM) polling tool. Teachers project questions; students hold up a printed card with an ArUco fiducial marker rotated to show A/B/C/D, and the app's webcam feed reads the answers live. It also manages student groups, quiz (QCM) authoring, and post-session statistics.

The codebase and UI strings are predominantly in French (`qcm` = "questionnaire à choix multiples").

## Commands

Dependencies are installed with npm (`package-lock.json` is the committed lockfile).

- `npm install` — install dependencies
- `npm start` — run the Vite dev server
- `npm run build` — type-check-free production build to `dist/` (deploy by uploading `dist/` contents)
- `npm run preview` — preview the production build locally
- `npm run check` — type-check: runs `svelte-check` against `tsconfig.json` plus `tsc` against `tsconfig.node.json` (covers `vite.config.ts`)

There is no test suite and no `lint` script defined; ESLint config exists (`.eslintrc.cjs`, `eslint-config-standard` + `@typescript-eslint` + `plugin:svelte/recommended`) and can be run ad hoc with `npx eslint`.

**`npm run check` should report 0 errors.** `tsconfig.json` has `checkJs: true`, so TS also type-checks any vendored `.js`/`.mjs` file reached transitively via `import` (not just the `.ts`/`.svelte` files in `include`) — `katex.mjs`, `aruco.js`, and `cv.js` carry a `// @ts-nocheck` at the top for exactly this reason (without it they alone produced ~1400 spurious errors). `communication.ts` (the unused/unfinished PeerJS channel — see below) is `@ts-nocheck`'d too, since its errors are genuinely-missing implementation, not type annotations. If a change resurfaces errors here, first check whether it's from one of these four files before chasing it as a regression in your own code.

## Architecture

### File structure

```
src/
  main.ts                    entry point — mounts App.svelte into #app
  app.css                    global app styles
  components/                one directory per feature area (see "Component layout")
    App.svelte                top-level router/composition root
    header/                   top nav bar + connect/new-user/settings modals
    home/                     landing view
    qcm/                       QCM authoring
      selection/                QCM picker (list/grid of existing QCMs)
    group/                    student group management, group import modal
    marker/                   printable marker sheets
      generate/                 single-marker generator UI
      download/                 bulk marker sheet download UI
    show/                     live session (the "play a QCM to the class" screen)
      settings/                 pre-session setup (roll call, group maker)
    stats/                    post-session statistics/results
    about/                    about/credits view
    shared/                   generic reusable UI (e.g. Button.svelte)
  lib/
    ts/
      models/                 domain classes — data shape + persistence (see "Data models")
      services/               stateless helpers, Svelte stores, and integrations:
        store.ts                 all global writable Svelte stores
        storage.ts                Dexie database + table definitions
        navigation.ts             goToView() — the only sanctioned way to change view/action
        settings.ts               persists the config store to store_settings
        qcm.ts                    QCM display helpers (colors, font sizing)
        camera.ts                 getUserMedia wrapper
        markerdetection.ts        per-frame ArUco detection → answers
        marker.ts                 marker sheet generation (canvas drawing)
        communication.ts          PeerJS/PHP remote-scan channel (WIP)
        colors.ts, modal.ts, slider.ts, ckeditor.ts, katex.ts, language.ts, utils.ts, types.ts
    js/                       vendored third-party libraries (see "Vendored third-party libraries")
  vite-env.d.ts
public/
  css/                        Bulma, Tailwind output, w3.css, qcmcam.css, katex CSS, fonts
  images/                     logos, illustrations, icons
  docs/                       printable marker-sheet PDFs (linked from marker/download) + guide/ (user-facing HTML documentation, see below)
proxy/
  nextcloud.php               read-only WebDAV relay for the Nextcloud library feature (see "Bibliothèque Nextcloud" below) — deployed by hand alongside dist/, not built/bundled by Vite
```

### No router — URL query params drive view state

There's no SvelteKit/svelte-routing/etc. `App.svelte` reads `?view=` and `?action=` from the URL on mount and on `popstate`, validates them against the literal-union types `View`/`Action` (`src/lib/ts/models/navigation.ts`), and writes the result into the `currentView`/`currentAction` Svelte stores. `App.svelte` then conditionally renders one top-level feature component based on `$currentView` (`home`, `qcm`, `group`, `stats`, `show`, `marker`, `about`). Navigating is done by calling `goToView()` (`src/lib/ts/services/navigation.ts`), which updates the stores and pushes a new URL via `history.pushState` — never navigate by other means.

### Global state: Svelte stores, one module

All cross-component state lives as `writable` stores in `src/lib/ts/services/store.ts` (`groups`, `qcms`, `currentQcm`, `currentQuestions`, `config`, `currentView`/`currentAction`, etc.). There's no state-management library; components import the specific stores they need directly from this module.

Mutating a store's array in place (`$groups.push(x)`) does **not** notify subscribers on its own — it must be followed by `$groups = $groups` (or an equivalent reassignment) for Svelte to re-run dependent reactive statements/`{#each}` blocks. `App.svelte`'s initial group load does this per-group after `Group.remake()` resolves; any other code that mutates a store's array contents directly needs the same reassignment.

This asynchronous-boot timing has bitten several components the same way (`Stats.svelte`'s group filter, `QCMSelection.svelte`'s qcm/group lists, and — fixed alongside this documentation pass — `Group.svelte`'s own group list): a component that reads `$groups`/`$qcms` **once**, imperatively, in `onMount()`, can render as empty on a fresh direct load of its view, because `App.svelte`'s `updateDataFromStorage()` hasn't finished pushing data into the store yet. `Group.svelte` used to do exactly `onMount(() => { GroupList($groups) })`; on a fresh `?view=group` load this showed "Pas de groupe" permanently even with groups present in Dexie, since nothing ever re-ran `GroupList` once the store actually populated. Fixed the same way `QCMSelection.svelte` already handles this: keep the `onMount` call (needed so the DOM exists for the *first*, likely-empty render) and add `$: if ($groups.length > 0) { GroupList($groups) }` alongside it — the length guard means the reactive statement's very first synchronous evaluation (while `$groups` is still `[]`, before any DOM has mounted) is a no-op, and it only actually touches the DOM once `$groups` is genuinely populated, by which point `onMount` has long since run. Prefer template-level `{#each $store}` over one-shot `$store` reads wherever the component is simple enough to restructure that way; for the imperative-DOM components in this codebase, the "guarded reactive statement alongside onMount" pattern above is the established fallback.

### Persistence: Dexie (IndexedDB), logic lives inside model classes

`src/lib/ts/services/storage.ts` defines a single Dexie database (`db_qcmcam2`, currently schema `version(5)`) with one table per entity (`store_groups`, `store_qcms`, `store_questions`, `store_students`, `store_sessions`, `store_settings`, `store_sections`) plus a `links_groups_students` join table for the group↔student many-to-many relationship. There is no repository/DAO layer — each domain model class in `src/lib/ts/models/` (`Group`, `Student`, `Qcm`, `Question`, `Session`, `Section`) owns its own `save()`, static `load()`, and static `remake()` methods that call into `storage.db` directly.

**`remake()` is a required pattern, not an optimization**: Dexie returns plain deserialized objects, not class instances, so every model has a static `remake(plainObject, id?)` that reconstructs a proper instance (getters/setters, methods) from that plain data. Any code reading model data back out of storage must go through `remake()`/`load()` — never trust a raw Dexie record to have the class's methods.

Bumping the Dexie schema (adding/changing a table) means adding a new `this.version(n).stores({...})` block that repeats *every* table (not just the new one) in `storage.ts`, per Dexie's migration model — don't just edit the existing latest `version(n)` block in place. `version(5)` (adding `store_sections`) is the most recent example of this pattern.

### Data models (`src/lib/ts/models/`)

All entity classes follow the same shape: private fields prefixed `_`, public getter/setter pairs, an `async init()` that saves-if-new, an `async save()` that adds-or-puts to its Dexie table, a static `async load(id)`, and a static `remake(plainObject, id?)` for reconstructing an instance from a raw Dexie record (see the `remake()` note above — this is not optional boilerplate). Relationships are stored as numeric ids, not nested objects, and are resolved by loading related entities on demand.

- **`Qcm`** (`qcm.ts`) — a quiz: `_name`, `_type` (`'qcmcam1' | 'markdown' | 'qcmcam2'` — `qcmcam1` is the legacy format converted on import), `_questionsList` (ordered array of `Question` ids, not embedded questions), `_uniqueId` (uuid), `_coloredAnswers`/`_colors` (per-answer background colors), `_vignette` (base64 thumbnail), `_sectionId` (the `Section` it's filed under, `0` = unfiled — see "QCM sections" below). Owns question ordering (`moveQuestionUp/Down/OnTop/ToBottom`), import/export to/from the app's own JSON format (`Qcm.import`/`export`, handling both `qcmcam2` and legacy `qcmcam1` shapes), and cascading delete of its questions (`Qcm.delete`).
- **`Question`** (`question.ts`) — one question: `_content` (HTML), `_type` (`text | questionWithMedia | answersWithMedia | questionAndAnswersWithMedia`), `_displayMode` (layout), `_answers` (embedded `Answer[]`, max 4, not a separate table), `_shuffleMode`, `_multipleAnswerMode`, `_timedMode`/`_duration`, `_textSize` (adjusted via `zoomIn`/`zoomOut`). Unlike `Qcm`→`Question`, answers are embedded directly rather than referenced by id. `importQcmV1` parses the legacy `<ol><li>` HTML answer format.
- **`Answer`** (`answer.ts`) — not persisted independently; always embedded inside a `Question`. `_content`, `_isCorrect`, `_color`. Only has a constructor and `remake` — no `save`/`load` of its own.
- **`Group`** (`group.ts`) — a class of students: `_name`, `_size`, `_subgroups` (`number[][]`, exactly two buckets — "Group A"/"Group B" style splits — populated by `moveToSubgroup`/`randomSubgroups`/`setSubgroupsByVotes`). Students are **not** serialized onto the group record itself; `_students: Record<studentId, Student>` is rehydrated in `remake()` by querying the `links_groups_students` join table for that group id and loading each `Student`. Marker-id assignment is managed here too (`getListOfDisponibleMarkers`, `getStudentById(markerId)`).
- **`Student`** (`student.ts`) — `_name`, `_firstname`, `_groups` (list of group *names*, a student can belong to several), `_markerId` (the number printed/encoded on their physical card), `_present` (session-local, not persisted meaningfully across loads). Maintains its own `links_groups_students` rows via `saveLinkWithGroup`/`deleteLinkWithGroup` whenever group membership changes — always go through `Group.addStudent`/`removeStudent` rather than mutating `_groups` directly, or the join table will drift out of sync.
- **`QcmList`** (`qcmsList.ts`) — not a Dexie-backed entity; a lightweight in-memory index (`_list: [qcmId, qcmName, firstQuestionId, questionCount, sectionId][]`) used to populate the QCM picker without loading every full `Qcm`+`Question` graph. Backs the `qcms` store. Has its own JSON export/import for a *list* of QCMs (bundle format, `uid: 'QCMCamQcms'`), distinct from `Qcm.export`/`import` for a single quiz. `moveQcmToSection(qcmId, sectionId)` is the one sanctioned way to reassign a qcm's section — it loads the full `Qcm`, persists the change, and syncs the in-memory list entry via `updateQcm`; any other place that appends to `_list` must include the qcm's current `sectionId` as the 5th tuple element or it silently reads as unfiled (`?? 0` is the fallback used at every read site).
- **`Section`** (`section.ts`) — a named folder qcm can be filed into, for the "Sections" feature (see below): `_name` only, plus the usual `_id`. Minimal by design — no ordering/nesting/color, just `save()`/`loadAll()`/`delete()`/`remake()`. Deleting a section does **not** cascade-delete its qcm; callers must first reassign every qcm in it back to section `0` (see `QCMSelection.svelte`'s `removeSection`).
- **`Session`** (`session.ts`) — a record of one played session, for later playback/audit: `_mode` (`normal | double | duel`), `_qcms` (ids per side, since `double`/`duel` modes run two QCMs in parallel), `_questions` (per-side ordering + shuffled answer order actually shown), `_groups` (group ids, or explicit student-id lists if the group was constructed ad hoc for the session), `_results`. `remake()` reconstructs `_constructedGroups` (real `Group`/`Student` objects) from `_groups`, handling both the "reference an existing saved Group" and "ad hoc list of student ids" cases.
- **`Votes`** (`votes.ts`) — not persisted; a runtime aggregator for the marker-detection pipeline (see "Marker-based answer capture" below).
- **`Config`** (`config.ts`) — a plain interface, not a class (no `save`/`load` methods of its own — persisted as a single row via `settings.ts`/`saveSettings()` and via the `config` store). Holds app-wide preferences: `changeOpinion`, `scanAutoStop`, `defaultSlideTime`, `startMessage`, `language`, `defaultColors`, `isCardList`, `isAlphabeticallySorted`. `emptyConfig` is the default; `isConfig()` is a runtime type guard used when reading back from storage.
- **`navigation.ts`** — not a data model but the same "literal union + runtime type guard" pattern: `View`/`Action`/`QcmAction`/`ShowAction`/`MarkerAction` with `isView`/`isAction`/etc., consumed by `App.svelte`'s query-param routing (see above).

### QCM sections

QCMs can be filed into named sections (folders) so teachers with many quizzes can find them again — this is the `sections` writable store (`store.ts`) backed by the `Section` model and the `store_sections` Dexie table, loaded alongside `groups`/`qcms` in `App.svelte`'s `updateDataFromStorage()`.

The UI lives entirely in `src/components/qcm/selection/`:
- **`QCMSelection.svelte`** groups the flat `$qcms.list` into per-section buckets with a local `groupQcmsBySection()` (derives original list indices per `sectionId`, so `QcmSelectionCard`/`QcmSelectionLine` keep working off the real index into `$qcms.list`/`$qcms.miniatures`, not a filtered copy). Named sections are sorted alphabetically (`localeCompare`, on a copy of `$sections` — never sorts the store array in place) before being turned into groups; "Sans section" (id `0`) always stays pinned first regardless, and is only rendered at all when it's non-empty or no sections exist yet, so the layout is unchanged for teachers who never use this feature. `addSection`/`renameSection`/`removeSection` do the CRUD; `moveQcmToSection` is passed down as a prop.
- **`QCMSelectionCard.svelte`** / **`QCMSelectionLine.svelte`** each render a `<select class="qcm-section-select">` (options = "Sans section" + `$sections`) that calls `moveQcmToSection(qcmId, sectionId)` on change.

A qcm belongs to at most one section (`Qcm._sectionId`), sections aren't nested, and sections aren't part of the qcm export/import JSON format — reassign after import if needed.

`ShowSettings.svelte`'s qcm picker (`#select-qcm-choice`/`#select-qcm-choice0`, one per side — the second only used in double mode) has its own text filter (`#qcm-filter`/`#qcm-filter0`, min 2 characters, name substring) plus a section `<select>` (`#qcm-section-filter`/`0`, populated from `$sections`) on the same line, toggled together by the funnel icon. Both are combined with AND logic inside `qcmsFilter(number)`, which always rebuilds the option list from scratch off `$qcms.list` rather than filtering already-rendered DOM — so which criterion was set first/last never matters, the result is recomputed fresh from both current values every time either changes. If both criteria are back at their neutral state (empty text, "Toutes les sections"), it calls `restoreQcmList()` instead, which also resets the section `<select>` back to `''` — needed because, unlike the text input, nothing else clears it when the filter panel is toggled closed. The input and select are wrapped together in an `is-flex is-align-items-center` `<div>` (the `is-hidden`/visible toggle now lives on that wrapper, not on each control individually) — putting the `hidden`/`''` toggle class straight on the `<input>`/`<select>` elements themselves, as the text filter alone used to do, doesn't force them onto the same row: Bulma's `.input`/`.select` aren't flex/inline-flex by default, so the select just fell to its own line below.

The group `<select multiple>` (`#select-group-choice`) appends `" (sous-groupes)"` to a group's name in its option label when `group.subgroups[0].length > 0 && group.subgroups[1].length > 0` (both buckets populated — the same condition `setQcmGroupSelect()` already uses to decide whether a single selected group's subgroups are usable for double/duel mode) — a native `<option>` can't hold markup/icons, so this has to be a plain text suffix.

**`QcmSelectionCard`/`QcmSelectionLine` must derive `id`/`title`/`sectionId` reactively (`$: if (qcms) {...}`), never in `onMount`**: `QCMSelection.svelte`'s `{#each group.indices as index (index)}` keys each child component instance on the numeric list index, not on the qcm's own id. Sorting (`sortQcms()`, the alphabetical/numeric toggle) mutates `$qcms.list` in place, so the same index value can end up pointing at a *different* qcm after a sort — but since the index (the key) itself didn't change, Svelte reuses the existing component instance rather than recreating it. A component that only reads `qcms.list[index]` once in `onMount()` (fired exactly once per instance) then keeps showing the pre-sort qcm's name/id forever, even though its own data prop updated underneath it — this exact bug existed in `QCMSelectionLine.svelte` (list view) while `QCMSelectionCard.svelte` (grid view) already used the correct reactive pattern, so sorting silently did nothing in list view specifically (most visible with several qcm in the same section, where a resort actually reorders items within view). Fixed by switching `QCMSelectionLine.svelte` to the same `$:` pattern already used by the card component.

### Markdown QCM editor (implemented)

A second authoring mode for QCMs, alongside the existing CKEditor-based `QCMEdition.svelte`: a split-pane editor (raw Markdown on the left, live-rendered preview on the right). This is a distinct *authoring* mode, not a new storage format — a Markdown-authored QCM still persists as ordinary `Question`/`Answer` records with HTML `_content`, so `Show.svelte`, vignettes, `Stats.svelte`, and export/import are entirely unaffected and need no changes. `Qcm._type === 'markdown'` (the type literal already existed, unused, before this feature) records which editor authored the QCM, so re-opening it for editing routes to the right UI. The raw Markdown document is the sole source of truth for re-editing — no HTML→MD round-trip — stored verbatim in a new `Qcm._markdownSource: string` field. No Dexie schema bump needed for this: `store_qcms: '++uid,data'` stores the whole `Qcm` instance as one opaque `data` blob (only `uid` is an indexed column), so a new plain field on the class just serializes along with everything else — a version bump is only required when a *new indexed/queryable column* is added.

**Syntax ("QCMCam-Markdown")**:
```markdown
# Géographie et maths de base

## Quelle est la capitale de la France ?

- [ ] Lyon
- [x] Paris
- [ ] Marseille
- [ ] Toulouse

## Parmi ces nombres, lesquels sont premiers ?

- [x] 2
- [ ] 4
- [x] 7
- [ ] 9

## Calculer $\int_0^1 x^2\,dx$ {timer=30}

- [ ] $\frac{1}{2}$
- [x] $\frac{1}{3}$
- [ ] $1$
```
- `# Titre` at the top of the document (optional) sets the QCM name; if absent, the name already entered at QCM creation is kept.
- `## Énoncé` starts a new question; everything until the first answer line is the question content (standard markdown formatting/links/math allowed). The heading line itself always compiles to `<h3>Énoncé</h3>` (any further lines before the first answer become normal paragraphs after it) — matching `QCMSelection.svelte`'s `addQcm()`, which seeds every classic-editor question with `<h3>Question 1</h3>` by default; `.question header h3` has its own sizing in `qcmcam.css`, so a Markdown-authored question needs the same wrapper to look consistent with a classic one.
- `- [ ] texte` / `- [x] texte` is an answer, max 4 per question; `[x]` marks it correct.
- Single- vs. multiple-answer mode is **inferred, not authored**: exactly one `[x]` → single-answer; two or more → `_multipleAnswerMode = true` automatically. Zero `[x]` is an invalid question, flagged inline in the preview pane (non-blocking — doesn't stop editing elsewhere in the document).
- `$...$` (inline) / `$$...$$` (block) math compiles to the same `<span class="math-tex">` markup CKEditor's math plugin already produces (`ckeditor.ts`'s `math: { engine: 'katex', outputType: 'span', className: 'math-tex' }`), so the existing `renderLatex()` (`katex.ts`) renders it unchanged in the diaporama/vignettes — no parallel math pipeline.
- **Metadata blocks** — a trailing `{clé=valeur clé2=valeur2 flag}` suffix, space/comma-separated, parsed generically by `extractMetadataBlock()` (a bare key with no `=` is a boolean flag, value `'true'`); each consumer (title line vs. question heading) only looks at the keys it understands and ignores the rest:
  - On the `# Titre` line: `{colored}` sets `Qcm._coloredAnswers = true` (per-answer-position background colors — `qcm.colors[0..3]` if set, else `config.defaultColors`, exactly `setStyleSheetColor()`'s own fallback logic).
  - On a `## Question` line: `{timer=30}` → `_timedMode`/`_duration`; `{shuffle=false}` → `_shuffleMode` (default `true`); `{zoom=1.2}` → `_textSize` (default `1`, same field the classic editor's zoom in/out buttons adjust); `{disposition=imageAbove}` → `_displayMode` (one of `classic` (default) `| imageAbove | imageAside | imagesInAnswers | answerWithoutContent`). An unrecognized `disposition` value doesn't fall back silently — it's reported as a per-question error in the preview (`"disposition inconnue "…" (valeurs possibles : …)"`) while still keeping `classic` as the effective value, consistent with the "never block, always surface" convention for parse errors.
  - All four keys can combine on one line: `## Énoncé {timer=30 zoom=1.2 shuffle=false disposition=imageAbove}`.
- Images themselves (actually authoring `imageAbove`/`imageAside`/`imagesInAnswers` content) are still out of scope for v1 — only the `disposition` *label* is settable via Markdown, the classic CKEditor editor remains the only way to actually attach an image. `answerWithoutContent` works today since it doesn't require one.

**On-screen legend**: `QCMEditionMarkdown.svelte` overlays a small always-visible `<pre>` cheat-sheet (`.qcm-edition-markdown-legend`, `pointer-events: none`, light grey) listing the exact metadata syntax above, sitting *behind* the textarea's own text — a `<textarea>` is an opaque native element, so a `position: absolute` sibling always paints above it regardless of DOM order or z-index alone; making it look like a background watermark requires the textarea itself to have `background: transparent` plus an explicit higher `z-index` than the legend, with the visible white background moved to the wrapping `<div>` instead. So teachers don't need to leave the editor or consult this doc while writing. **Colored-answer preview**: the preview container gets a `.colored` class plus four `--color-a/b/c/d` CSS custom properties (computed reactively in the component with the same qcm-color-or-config-default fallback as `setStyleSheetColor()`), matched by scoped rules targeting `:global(.answer:not(.is-correct):nth-of-type(n))` — only the "correct answer already green via `showCorrectAnswers`" variant is needed since the preview's cards always carry that class permanently (see above).

**Independent scrollbars**: `.qcm-edition-markdown-panes` sets an explicit `height: calc(100vh - 100px)` (accounting for the app's top nav bar plus this editor's own toolbar) rather than `min-height` — this app has no `height: 100%` cascade from `html`/`body` down, so a bare `min-height` never actually caps anything; the pane just grows with its content and the *whole page* scrolls, taking editor and preview along together instead of each getting its own internal scrollbar. With a real fixed height on the row, `overflow-y: auto` on each pane (plus the shared `overflow: hidden` on both, so a pane never leaks past its flex-assigned half) gives the textarea and the preview genuinely independent scroll — confirmed via `scrollHeight`/`clientHeight` on both under a deliberately long (30-question) document, at two different viewport sizes.

**Parser (implemented)**: `markdown-it` (new npm dependency — small, no runtime deps) drives `src/lib/ts/services/markdownQcm.ts`, exposing `compileMarkdownQcm(source): ParsedQcm` (→ structured `{ name?, questions: [{ content, answers, multipleAnswerMode, timedMode, duration, shuffleMode, errors }] }`, used on save) and `renderMarkdownPreview(source): string` (HTML, used for the live preview pane). `$...$`/`$$...$$` math is extracted with a regex *before* the text ever reaches markdown-it — each match is swapped for an opaque Unicode placeholder token (`extractMath`/`restoreMath`), so markdown-it's emphasis/underscore parsing never sees the raw LaTeX at all (avoids corruption without needing a custom markdown-it inline rule); the placeholders are swapped back for `<span class="math-tex">…</span>` after rendering. Both math forms compile to the same inline `<span>`, matching CKEditor's `outputType: 'span'` config, so `renderLatex()` needs no changes. `renderMarkdownPreview()` does **not** run the raw document through generic markdown rendering (that would show literal `[ ] Lyon` text with no real value) — it calls `compileMarkdownQcm()` and renders its *compiled* result. Each question reuses **exactly** the DOM structure `Show.svelte`'s `slidePopulate()` builds for a real diaporama slide — `.question.classic > header.question-content.text > div` + `ol.answers.text > li.answer.text.is-correct` — because these are plain global classes in `public/css/qcmcam.css`, not scoped to the Show component (the same base `.question` card style already backs `QCMEdition.svelte`'s own `#questions-list`), reusing them costs nothing and guarantees the preview looks like what the class will actually see, not an editor-only approximation. `showCorrectAnswers` is added permanently (not toggled, unlike the live reveal button) since an authoring context always wants the correct answer visible — this reuses the exact same `greenyellow` highlight (`.showCorrectAnswers .is-correct`) as the real in-session reveal. Per-question parse errors (e.g. "no `[x]` checked") are shown in an editor-only banner above the card (`.md-qcm-preview-errors`, not part of the reused slide markup), so the preview always matches exactly what will be persisted plus a clear warning when it wouldn't play correctly. The QCM name is deliberately **not** rendered in the preview — it's already shown in the editor's toolbar and in the raw `# Titre` line the teacher is looking at on the left, so a third copy would be redundant.

**Question-id preservation**: because `Session._questions` (see `Session` model above) stores historical answer data keyed by question id, saving a Markdown QCM must not blindly delete-and-recreate every `Question` on every save — that would orphan past sessions' statistics. `src/lib/ts/services/markdownQcmSync.ts`'s `syncMarkdownQcm(qcm, source)` matches purely by **position**: it calls `compileMarkdownQcm(source)`, then walks `qcm.loadQuestions()` (already ordered per `qcm.questionsList`) alongside the parsed questions by index — index *i* reuses the existing question's `_id` (updates its content/answers/settings in place and `save()`s it) if one exists at that index, otherwise creates a new `Question` (`init()`); any existing questions beyond the new count are `Question.delete()`d. `qcm.markdownSource`/`qcm.name` (from the document's `# Titre`, if present) are updated the same call, followed by one `qcm.save()`. This is a pure index match, not content-similarity — reordering questions in the raw Markdown is indistinguishable from replacing them, an accepted v1 limitation. Compilation errors (e.g. a question with no `[x]`) never block the sync — they're informational only, surfaced in the editor's preview pane, matching the existing WYSIWYG editor's permissiveness (e.g. `Question.addAnwser` only `alert()`s past 4 answers rather than blocking). Verified end-to-end via Playwright: syncing a 3-question document then a 1-question revision preserves question index 0's `_id` and actually removes the other two rows from `store_questions` (checked directly against Dexie, not just `qcm.questionsList`).

**UI and routing**: `src/components/qcm/QCMEditionMarkdown.svelte` is the split-pane editor — a `<textarea>` (left) bound to `source`, debounced 200ms `on:input` re-render into a preview `<div>` (right, via `renderMarkdownPreview()` + `{@html}` + `renderLatex()` after `tick()`), an "Enregistrer" button calling `syncMarkdownQcm()`, and a dirty-state indicator (`source !== lastSavedSource`). A brand new Markdown QCM starts with an empty `_markdownSource`; the component detects this and seeds the textarea with a placeholder template (not a blank box), without persisting it until the teacher actually saves.

Both `QCMSelectionCard.svelte` and `QCMSelectionLine.svelte` show a small `ri-markdown-line` indicator (derived from the entry tuple's `[5]` type element, see above) when a qcm is Markdown-authored — in the card view it replaces the generic `ri-file-line` icon in place; in the line view it's a small grey icon prefixing the title, only rendered when `isMarkdown` is true (nothing shown for classic qcms, kept deliberately minimal).

**Editing assistance** (`onKeydown` on the textarea, since a plain `<textarea>` has no native hooks for this — everything is done by hand with `selectionStart`/`selectionEnd` + reassigning `source` + `tick()` to restore the caret afterward, since Svelte's `bind:value` re-render resets it otherwise):
- Typing `[` auto-inserts the matching `]` and leaves the caret between them; typing `]` when the very next character is already a `]` skips over it instead of inserting a second one (standard bracket-pair completion).
- Pressing Enter at the end of a non-empty `- [ ]`/`- [x]` answer line auto-inserts `\n- [ ] ` to start the next answer — but only while the current question's block (since the last `##`) has fewer than 4 answer lines already; at 4, Enter behaves like a plain newline so a 5th isn't offered.
- Pressing Enter on an **empty** answer line (`- [ ] ` with no text typed after the brackets) exits the list instead of continuing it forever: the `- [ ] ` prefix is stripped from that line, with no extra newline inserted (the line's own trailing `\n`, or lack thereof at end-of-document, is preserved as-is) — the standard "empty list item exits the list" convention used by most Markdown editors. Without this, a teacher who deliberately writes fewer than 4 answers would get stuck having to manually delete an unwanted trailing `- [ ] ` before typing their next question heading.
- Every keydown-triggered edit calls `onInput()` too (not just the native `bind:value`/`on:input` path) — programmatically reassigning `source` doesn't fire a DOM `input` event, so the debounced preview re-render has to be triggered explicitly or it goes stale.

`QCM.svelte` — previously a flat `{#if $currentAction === 'edit'} <QcmEdition> {:else} <QcmSelection>` — now branches a level deeper on the QCM's type: `$qcms.list[selectedQcmId]?.[5] === 'markdown'` picks `QcmEditionMarkdown` instead of `QcmEdition`. This required extending `QcmList`'s `entry` tuple (`qcmsList.ts`) from 5 to 6 elements, appending the qcm's `type` — mirroring exactly how `sectionId` was added as the 5th element previously (same "every construction site must append the new field or it's silently missing" pattern). The construction sites that needed the new 6th element: `App.svelte`'s boot-time load from Dexie, `QcmList.importQcm`/`importQcmList`/`updateQcm`, `QCMSelectionCard.svelte`/`QCMSelectionLine.svelte`'s `copyQcm`, and `QCMSelection.svelte`'s `addQcm`. `QCMSelection.svelte` also gained `addMarkdownQcm()` (a new "Créer un qcm (Markdown)" button) — creates a `Qcm('Titre', 'markdown')` with **zero** questions (no starter question, unlike `addQcm()`'s classic flow) and pushes its list entry with `0` as the placeholder first-question-id (not `undefined`, which would throw when later code calls `Question.load()` on it — `0` is safe because Dexie's `++uid` autoincrement never assigns `0`, so it resolves to today's existing "not found" fallback with no error).

Verified end-to-end via Playwright against a real dev server: create → type a document → live preview shows the correct answer marked (`is-correct`) → save → direct Dexie check confirms `_type: 'markdown'` and `_markdownSource` persisted verbatim → full page reload → reopening the same QCM via "Modifier" routes to `QcmEditionMarkdown` (not the classic editor) with the saved document restored in the textarea.

### Marker-based answer capture

This is the core differentiator of the app, spread across a few files:

- `src/lib/js/aruco*.js` — vendored ArUco fiducial marker detector/dictionary (not npm-managed; treat as third-party vendor code).
- `src/lib/ts/services/marker.ts` — generates the printable marker cards (`generateMarker`), using the `QCMCAM_4X4_157h3` custom dictionary and drawing student name/marker number/A-B-C-D labels onto the canvas.
- `src/lib/ts/services/camera.ts` — thin wrapper over `getUserMedia`/`MediaDevices` for webcam capture and device switching. `start()` (strict mode) requests a deliberately unrealistic `ideal` (7680×4320) so the browser negotiates the camera's actual native maximum instead of an arbitrary capped value, then `maximizeResolution()` re-applies `width`/`height` constraints from `track.getCapabilities().width/height.max` once the stream is open — some browsers under-deliver on the initial `ideal` until asked again with the real capability range known. Chrome/Edge only (`getCapabilities` unreliable elsewhere); fails silently, falling back to whatever `buildConstraints` already negotiated. The `strict=false` degraded fallback (triggered on `OverconstrainedError`) intentionally skips this and uses the plain `resolution`/`setResolution()` value instead.
  - **Framerate**: `buildConstraints` requests only width/height at open time — no `frameRate` at all. The 15fps cap (`frameRate: { ideal: 15, max: 15 }`) is applied *inside* `maximizeResolution()`/`applyResolution()`, in the same `applyConstraints()` call as the resolution, once the stream is open. This is load-bearing, not a style choice: `applyConstraints()` does not merge with the track's previous constraints, so a separate call mentioning only `frameRate` leaves width/height completely unconstrained for that renegotiation — on real hardware this was observed to snap the camera back to its bare default (640×480) even though a correct resolution had just been negotiated. Confirmed via `track.getSettings()` logging at each step: 2560×1440@30fps right after `getUserMedia`, unchanged after a resolution-only `applyConstraints`, then collapsed to 640×480@15fps after a *separate* frameRate-only `applyConstraints`. Any future change to this negotiation must keep resolution and frameRate in the same `applyConstraints()` call. 15fps is intentional (ArUco detection debounces over several frames anyway; a lower framerate buys more exposure time per frame in a dim classroom).
  - **Resolution selection**: `RESOLUTION_PRESETS` (2160p/1440p/1080p/720p) + `testResolutions(videoElement)` probe the *already-open* track with `exact` constraints (accept/reject, unlike `ideal` which always settles for the closest match) to build `camera.resolutionTestResults` — the actual list of resolutions this specific camera supports, since `getCapabilities()`'s width/height range can't distinguish a handful of discrete supported modes from a truly continuous range. A failed `exact` `applyConstraints` call leaves the track's active constraints unchanged, so probing sequentially is safe; the resolution active before the probe (preferred, or native max) is restored afterward. `setPreferredResolution(w,h)`/`useMaxResolution()`/`getPreferredResolution()` hold the user's explicit choice (`null` = default native-max behavior via `maximizeResolution()`); `buildConstraints`/`start()` consult it instead of always maximizing. `ShowSettings.svelte` calls `testResolutions()` right after each camera-select `onchange` (once `camera.start()` has resolved) and rebuilds the `#cameraResolutionChoice` `<select>` from the results — any option ≤720p is styled in red with a tooltip ("Résolution un peu basse pour bien fonctionner") since low resolution makes ArUco markers harder to resolve, without blocking the choice.
- `src/lib/ts/services/markerdetection.ts` — per-frame: draws the video frame to a canvas, runs the ArUco detector, and derives an A/B/C/D answer per marker from the corner rotation of the detected square (`detectAnswers`).
  - **`camera.stop()` is the only thing that actually turns off the webcam** (it stops every `MediaStreamTrack` on `#videotest`'s `srcObject`) — `detection.stop()`/`stopSession()` only stop marker processing, and unmounting the `<video>` element does *not* stop its tracks (the browser keeps the camera light on until `.stop()` is called explicitly). `camera.start()` is only called from `ShowSettings.svelte`'s camera-select `onchange`. `camera.stop()` is called from three places, all in `Show.svelte`: the FIN branch of `nextQuestion()` (both the `normal`/`duel` case and the `double` case, once both sides are done), `cancelShow()`, and `ShowSettings.svelte`'s `onDestroy()` (covers navigating away to another tab, or closing settings without ever starting a QCM). Any new way to end/leave a session needs to route through one of these, or add its own `camera.stop()` call — nothing else releases the stream.
- `src/lib/ts/models/votes.ts` (`Votes` class) — debounces raw per-frame marker reads into confirmed answers: a reading must be seen `minVues` (4) consecutive times before being accepted, with separate timing windows for single- vs. multiple-answer questions (`_simpleInterval`/`_multiInterval`) and a `changeOpinion` config flag controlling whether a student can revote.

When touching any of this pipeline, changes need to be reasoned about frame-by-frame (video → canvas → detector → per-frame answer → debounced vote), not just at the call-site level.

Revealing results to the class (`displayStatsOfAnswers`/`btn-slide-stats`, `showGoodAnswer`/`btn-slide-goodAnswer`) stops an active scan first (`stopDetection` + `setPlayButtonState`, mirroring the `dectectionWithCamera && detection.isStarted()` guard already used by `slideAddCache`) — votes shouldn't keep moving once the class can see the results. Both buttons follow the same on/off convention as the rest of the show toolbar (`.is-toggled-on` via `setButtonActive`), reset to off in `slideMarkersReset()` on every new question — `showGoodAnswer`'s toggle state is button-scoped, not slide-scoped, so it needs resetting explicitly even though the underlying `showCorrectAnswers` class lives on each question's own (never-revisited) DOM node and doesn't strictly need resetting itself.

### Duel mode sub-modes ("en équipe" / "en relais")

`ShowSettings.svelte` shows a "Duel" column (only when `mode === 'duel'`, to the right of the existing QCM params) with two radios (`qcm-duel-mode`, values `team`/`relay`) and, when relay is selected, a reveal-delay number input (`qcm-duel-relay-delay`, default 3s). `Show.svelte`'s `startQCM` reads these into `duelSubMode`/`relayRevealDelay` when `session.mode === 'duel'`.

- **`team`** (default) is the original duel behavior: both teams' full rosters answer every question simultaneously; final score is `computeDuelTeamScore()` — per-student average (+1 correct, `-1/(n-1)` wrong on an n-choice question to cancel a random guess's expectancy, 0 unanswered), divided by roster size so teams of different sizes stay comparable.
- **`relay`**: `computeRelayGroups(group, numQuestions)` draws, once at QCM start, one mini-group of markers per question — size `floor(rosterSize / numQuestions)`, forced to 1 if there are more questions than students. It's a shuffle-and-consume queue (refilled with a fresh full-roster shuffle whenever it runs short), which guarantees nobody repeats before everyone in the roster has had a turn. `currentRelayMarkers()` returns the active mini-group (both teams) for `currentQuestionIndex`. `startDetection()` passes only the active mini-group's markers to `detection.startSession()` (not the whole team) and, after `relayRevealDelay` seconds (`relayRevealTimer`, cancelled on question change via `clearRelayReveal()`), adds `.is-relay-active` to those students' rows so the class shows who must answer. `detectionInterval()` filters each frame's detections (`mks`) down to the active mini-group's marker ids *before* calling `votes.analyseAnswers()`/`votes2.analyseAnswers()` — non-active teammates' markers are invisible to the vote pipeline for that question, even if the camera sees them. Final score is `computeRelayTeamScore()` — sum (not average-of-students) across questions of `correctAnswersInMiniGroup / miniGroupSize` for that question, no penalty for wrong answers — since each question only ever involves one mini-group rather than the whole team, a plain per-student average wouldn't be meaningful the way it is in `team` mode.

`showDuelFinale()` branches on `duelSubMode` to pick the scoring function; both now return `{ value, label }` so the podium rendering code stays mode-agnostic.

### Session history & statistics (`Stats.svelte`)

Lists every recorded `Session` (`store_sessions`) as one row each: session number, date, group (+ `" (sous-groupes)"` suffix when the session only used part of a group rather than the whole thing — detected by comparing the stored student-id count against the live `Group.size`), the QCM's section, and its full title, plus a group filter above the list and per-row export/delete actions. Clicking a row renders its score table into `#scores-container` via `sessionStatistics()`.

Group/QCM/section labels are resolved by reading the raw stored fields directly off the Dexie record (`entry.data._groups`, `entry.data._qcms`) rather than going through `Session.remake()` — cheaper (no need to hydrate full `Group`/`Student` graphs just for a label) and consistent with the `_date` access already in this file; see the `remake()` note above for why raw private-field access is required here, not just tolerated.

**Two gotchas fixed here that will resurface if this list is touched again:**
- The list renders as a CSS Grid of `<div>` rows (`.stats-session-row`), not a real `<table>`. A `<table>` was tried first and rendered with the header row and data rows using *different* column widths despite identical markup/CSS (reproducible even with `table-layout: fixed`) — root cause never fully isolated, grid sidesteps it entirely. Don't switch back to `<table>` without watching for this.
- The row/column CSS lives on `.stats-session-row`, but the *rows* also carry the pre-existing `list-item` class (used app-wide, including by this file's `unActiveResultList()`, to mark the selected row). Tailwind ships its own `.list-item { display: list-item }` utility that collides and silently wins on equal specificity, breaking `display: grid` on data rows only (the header row doesn't carry `list-item`, so it looked fine — the mismatch was easy to misdiagnose as a table-layout bug rather than a class collision). Fixed by scoping the grid rule to `.stats-session-list .stats-session-row` (two classes) rather than renaming `list-item`. Any new class also named after a Tailwind display/utility keyword (`block`, `flex`, `hidden`, `list-item`, …) is at risk of the same silent collision.

The group filter (`<select bind:value={groupFilter}>`) is driven directly by `{#each $groups as group}` in the template rather than built imperatively — this matters because `App.svelte` populates `$groups` asynchronously after mount, and a component that snapshots `$groups` once (imperatively, at its own mount time) can render empty on a fresh direct load of `?view=stats`, before the store has caught up. Prefer template-level `{#each $store}` over one-shot `$store` reads for anything that must reflect data loaded at app boot.

**"Voir les scores" from the FIN slide**: `Show.svelte`'s `createSeeScoresButton()` builds a button (`session.id` is already assigned by then — `session.init()` is awaited in `startQCM` before the show starts) that sets `pendingStatsSessionId` (a plain writable in `store.ts`, `undefined` by default) then calls `goToView(event, 'stats')`. It's called from two places: `slidePopulate()` (the default FIN slide content) and `showDuelFinale()` — the latter does `slideEnd.innerHTML = ''` to build the podium, which wipes out anything `slidePopulate()` put there, so the button has to be re-added after the podium rather than relying on the one already in the DOM. `Stats.svelte`'s `statisticsDisplay()` reads (and immediately clears) `pendingStatsSessionId` at the top, tracks the matching `$row` while building the session list, and — once the whole list is built — reuses the exact same "open this session" logic as a normal row click (`sessionStatistics()` into `#scores-container` + `unActiveResultList()`), so navigating in from the FIN slide behaves identically to a teacher clicking the row themselves, just automatically. `goToView()` itself has no support for passing arbitrary payload beyond view/action, which is why this needed its own store rather than a URL param or action variant.

### Real-time distribution (partial/legacy)

`src/lib/ts/services/communication.ts` sets up a PeerJS-based P2P channel (with a stubbed PHP-polling fallback, `sessionapp.php`) intended to let a phone act as a remote scanner. `updateState`/`getSessionData` are empty stubs — treat this file as work-in-progress rather than a finished feature.

### Bibliothèque Nextcloud (lecture seule)

Lets a teacher browse QCM files published on public Nextcloud shares (typically the Apps Éducation "nuage") and import one into their local library — read-only, no writing back to Nextcloud (a separate, not-yet-implemented spec, `docs/specs/nextcloud-user-storage.md`, covers a writable personal space and explicitly builds on top of this once this one exists). Full spec: `docs/specs/nextcloud-library.md`.

**Why a PHP proxy is required at all**: the browser cannot call a Nextcloud public share's WebDAV endpoint (`https://<instance>/public.php/webdav/`) directly — CORS blocks it (confirmed by testing a real PROPFIND from the browser). Every request is instead relayed through `proxy/nextcloud.php`, a same-origin PHP script deployed by hand alongside `dist/` on the qcmcam.net host (not part of `npm run build` — this repo had zero backend code before this feature; the only precedent, `ModalQCMImport.svelte`'s `importOnlineFile()` hitting a relative `phploader.php?url=...`, is itself a host-only file not checked into this repo, which is what confirmed the deployment model here). The proxy whitelists `*.apps.education.fr` instances only (not an open proxy — `ALLOWED_INSTANCE_PATTERN`, a hardcoded PHP constant; adding/removing an instance means editing `proxy/nextcloud.php` and redeploying, plus updating its mirror `ALLOWED_INSTANCE_PATTERN` in `nextcloudClient.ts`, a client-side check for an immediate UX-only error message — the PHP one is what actually enforces it), allows only `PROPFIND` (depth 1) and `GET` WebDAV methods, rebuilds Basic auth server-side from the share token (empty password, as Nextcloud public shares expect), caps responses to 2 MB with a 10s upstream timeout (a response landing exactly at the cap is treated as truncated and fails rather than being served corrupt), never follows redirects (`follow_location: 0` — an instance in the whitelist is still one anyone can create a public share on, so a redirect to an arbitrary URL would be an SSRF vector otherwise), and logs neither content nor tokens.

**Transport shape**: the front-end calls the proxy as `POST` with a JSON body (`{method, instance, token, path}`), not `GET` with query-string parameters — keeping the share token out of the server's access logs, a requirement that will matter more once `docs/specs/nextcloud-user-storage.md`'s writable personal space (transmitting a share *password*) is built on top of this. Every request must also carry an `X-Requested-With` header (any value): a cross-site caller can't add that header without triggering a CORS preflight, which the origin check below then rejects — so "blind" cross-site triggers (`<img>` tags, plain form posts, `no-cors` fetches) can't reach the upstream relay at all, while the same-origin front-end sets it freely. The `Origin` check (`ALLOWED_ORIGINS`, currently just `https://q2.qcmcam.net`) only actually runs when an `Origin` header is present at all — a same-origin `POST`/`GET` normally carries none, so treating a missing `Origin` as a rejection would have blocked the app's own legitimate calls (this was an actual bug hit and fixed during manual testing); an absent `Origin` is caught by the `X-Requested-With` requirement instead. Every proxy-emitted rejection is JSON `{source: 'proxy', code, error}` — the explicit `source: 'proxy'` lets a diagnosing developer immediately tell a proxy-level refusal apart from a status relayed verbatim from Nextcloud itself (both can be e.g. a 403), which was genuinely ambiguous before this was added. A relayed (non-proxy) response also carries an `X-Upstream-Status` header mirroring the real upstream HTTP status for the same reason. It deliberately uses `file_get_contents()` + `stream_context_create()` rather than ext-curl, since cURL's availability on the actual qcmcam.net hosting couldn't be verified — `allow_url_fopen` is the more commonly-available default on shared PHP hosts.

**Front-end pieces** (all new):
- `src/lib/ts/services/nextcloudClient.ts` — the only code that talks to the proxy, always as `POST` with a JSON body (`{method, instance, token, path}`) plus the `X-Requested-With` header the proxy requires (see above) — never `GET` with query-string parameters. `parseShareLink(url)` extracts `{instance, token}` from a pasted `https://<instance>/s/<token>` link. `listFolder(share, path)` sends a `PROPFIND` and parses the WebDAV multistatus XML response (`DOMParser`, `DAV:` namespace) into `NextcloudEntry[]`. `getFile(share, path)` sends a `GET` and returns raw text. `validateQcmContent(text, filename?)` recognizes the two formats `Qcm.import()` already accepts and returns a discriminated `QcmPreviewData` (`{format: 'qcmcam2', ...} | {format: 'qcmcam1', ...}`) — without persisting anything, since the preview step (below) must show a QCM before the teacher commits to importing it. For `qcmcam2` it goes further than `Qcm.import()`'s own check (`type === 'qcmcam2'`) by validating the full shape (`questions[]`/`_answers[]` actually arrays of well-typed objects, not just the type discriminator) — a file that merely claims `type: "qcmcam2"` while missing/malforming everything else used to crash the preview component into a misleading generic error instead of "fichier non compatible". For the legacy v1 format (a bare array `[{question, reponse}]`, no discriminant — see `Qcm.import()`'s `json[0] !== undefined` branch and `Question.importQcmV1`) it validates every element loosely (`question` present as a string) and derives the QCM's name from the WebDAV file name (`nameFromFilename()`, stripping the extension) exactly like `Qcm.import()` already does for this format. All of these throw a typed `NextcloudError` (`kind: 'not-found' | 'invalid-format' | 'network' | 'forbidden'`) so the UI can show specific messages (share gone, incompatible file, proxy unreachable, instance not whitelisted) without any of them ever breaking navigation.
- **v1 preview**: `parseQcmV1ToPreview()` (`qcm.ts`, next to `renderQuestionsPreview()`) turns a `format: 'qcmcam1'` result into the same generic `PreviewQuestion[]` shape as the `qcmcam2` path, replicating `Question.importQcmV1`'s exact extraction rules (answers are the HTML's `<li>` elements, stripped out of the displayed question content along with the wrapping `<ol>`; correct answers are marked by position from `reponse`'s comma-separated A–D letters) but as a pure function with no DB writes — the actual import, when the teacher clicks "Ajouter à ma bibliothèque", still goes through the real `Qcm.import()`/`Question.importQcmV1()` (via `qcms.importQcm(rawText, qcmName)`, same call as the `qcmcam2` path), this function only needs to *look* like what will actually be persisted.
- **LaTeX rendering bug (fixed)**: `LibraryPreview.svelte`'s `load()` used to call `renderLatex(PREVIEW_ID)` (after `tick()`) while its own `loading` flag was still `true` — but the `<div id={PREVIEW_ID}>` only exists in the template's `{:else}` branch of `{#if loading}`, so at the moment `renderLatex()` ran, that container (and every `.math-tex` span inside `previewHtml`) genuinely wasn't in the DOM yet; `document.querySelectorAll` found nothing, and every math span was left showing its raw, un-rendered `\(...\)` source. Fixed by setting `loading = false` *before* `await tick(); renderLatex(...)`, so the preview container is actually mounted by the time `renderLatex()` looks for `.math-tex` elements inside it. Confirmed via Playwright: a question/answer containing `<span class="math-tex">` now yields real `.katex` output in the preview, with zero un-rendered `.math-tex` spans left.
- `src/lib/ts/services/nextcloudLibraries.ts` — the list of configured libraries: preconfigured ones from the checked-in `src/lib/ts/data/nextcloud-libraries.json` (ships empty — no real Apps Éducation share tokens are known at commit time; fill in real ones before deploying) plus user-added ones. **No new Dexie table** for this — it reuses `storage.db.store_data` (the existing flat key-value table already holding things like `QCMCamlatestSelectedQCM`/`QCMCamGroups`, see "Persistence" above) under a new key `QCMCamNextcloudLibraries`, storing a `JSON.stringify`'d array of `{name, instance, token}`, exactly the same pattern `Group.svelte` already uses for `QCMCamGroups`. A library's `id` is simply its share token (unique by construction, no separate id counter needed).
- **Where the personal library itself lives, and why import needed no new mechanism**: the personal QCM library is the existing Dexie `store_qcms` table (see "Persistence"/"Data models" above) — nothing about this feature changes that. Crucially, `Qcm.import(jsonStringOrObject, filenameFallback)` (`qcm.ts`) already validates `type === 'qcmcam2'`, rebuilds real `Question`/`Answer` instances, persists everything, and — because `Qcm.remake()` never copies `_uniqueId` — already regenerates a fresh UUID on every import for free. So the Nextcloud import flow calls exactly `$qcms.importQcm(rawText, qcmName)` (the same `QcmList` method the file-picker and remote-URL imports in `ModalQCMImport.svelte` already use), followed by `await $qcms.getMiniatures(); $qcms = $qcms` to refresh the store — no parallel persistence path was written for this feature.
- `src/components/library/` — three new components, one per step of the parcours:
  - **`Library.svelte`** (the `'library'` view's top-level component, wired into `App.svelte`/`navigation.ts`/`Header.svelte` exactly like every other view) lists configured libraries and has an inline "ajouter une bibliothèque" form (paste link + optional display name, via `addLibraryByLink`). Manages its own local `selectedLibrary` state — no store needed, since browsing state is transient and not shared across components (unlike `groups`/`qcms`).
  - **`LibraryBrowser.svelte`** — breadcrumb-driven folder browser for one library. Folders sort before files, both alphabetically (`localeCompare` with `numeric: true` for natural sort); non-`.txt`/`.json` files render `disabled` (Bulma's own disabled button styling is enough to "grey them out", no extra CSS needed). Listings are cached in `storage.session` (the existing `sessionStorage` wrapper, see "Persistence") keyed by `instance:token:path`, 5-minute TTL, with a manual "Rafraîchir" button that bypasses the cache — confirmed via Playwright (mocked proxy) that a stale cached listing is served on a normal re-visit and only a real re-fetch happens after clicking refresh, exactly as intended.
  - **`LibraryPreview.svelte`** — fetches the clicked file, calls `validateQcmContent`, and renders it read-only via a new `renderQuestionsPreview()` helper (`src/lib/ts/services/qcm.ts`, next to the other QCM display helpers). This function takes a generic `PreviewQuestion[]` (`{content, displayMode, answers: {content, isCorrect}[]}`) rather than real `Question[]` instances — deliberately, since at preview time the QCM is still raw fetched JSON, not yet persisted/instantiated, so the component reads the export JSON's private fields directly (`_content`, `_displayMode`, `_answers[]._content`/`_isCorrect`), the same "raw private-field access" convention `Stats.svelte` already uses for session labels (see below). `renderQuestionsPreview()` reuses the exact same global CSS classes as `renderMarkdownPreview()` (`markdownQcm.ts`) and `slidePopulate()` (`Show.svelte`) — `.question.<displayMode>.showCorrectAnswers > header.question-content > div` + `ol.answers > li.answer.is-correct` — so the preview looks identical to what the class will see once the QCM is actually played. The "Ajouter à ma bibliothèque" button triggers the import (see above) and navigates to `?view=qcm` via `goToView()` so the freshly-imported QCM is immediately visible and usable, per the spec's done-criteria.

Verified end-to-end via Playwright with the proxy's network calls mocked (`page.route('**/proxy/nextcloud.php*', ...)`, no real Nextcloud instance available in a dev environment): add a library by pasted link → browse a mocked folder listing (folders-first sort confirmed, non-QCM file confirmed disabled) → descend into a subfolder and back via breadcrumb → open a file → preview renders the question with its correct answer highlighted → import → lands on `?view=qcm` → direct IndexedDB check confirms the QCM was persisted with the name intact and a `_uniqueId` different from the one in the source file (confirming the regeneration described above) → both error paths (malformed JSON file, 404 share) show their respective messages without breaking navigation. **What could not be verified here**: `proxy/nextcloud.php` itself and true end-to-end behavior against a real Apps Éducation share (`docs/specs/nextcloud-library.md`'s own "critères de done" — real-instance folder navigation, token revocation, etc.) require the actual qcmcam.net hosting and a live share, neither available from this environment; treat that as an outstanding manual verification step after deployment, not as done.

### Component layout

`src/components/` is organized by feature area, matching the `View` values: `header/`, `home/`, `qcm/` (authoring, with `qcm/selection/` for the QCM picker), `group/`, `marker/` (`marker/generate/`, `marker/download/`), `show/` (`show/settings/` — the live session/quiz-playing screen, the largest and most stateful component), `stats/`, `about/`, and `shared/` for generic UI (e.g. `Button.svelte`). `App.svelte` is the sole router/composition root.

### Vendored third-party libraries

`src/lib/js/` contains checked-in builds rather than npm packages: `aruco*.js`, `chartjs/`, `ckeditor5/build/` (rich text question editor, custom-built with `@isaul32/ckeditor5-math`), `katex/` (math rendering), `quilljs/`. Don't try to "clean these up" into npm deps as part of unrelated work — they're pinned/vendored deliberately.

### i18n

`src/lib/ts/services/language.ts` is only partially implemented — `loadLang`/`translate` reference a `js/lang/<lang>.json` file and a `data-translate` DOM convention that isn't actually wired up to load anything yet. `config.language` and `getNavigatorLanguage()` work, but don't assume the translation pipeline itself is functional.

### Styling

Bulma (`public/css/bulma.css` + `bulma-checkradio`/`bulma-switch`) is the primary component CSS, layered with Tailwind (`tailwind.config.js`) and a legacy `w3.css`, plus `qcmcam.css` for app-specific overrides. No CSS framework is npm-imported into components — everything is linked as static CSS in `public/css/`.

### User documentation (`public/docs/guide/`)

A self-contained, static HTML documentation site for teachers (not developers — that's this file), served as-is from `public/` (so it ships in `dist/` and is reachable at `/docs/guide/` on a deployed instance, no build step of its own). Seven pages sharing one `style.css` (light/dark aware via `prefers-color-scheme`): `index.html` (overview + table of contents), `qcm.html`, `groupes-marqueurs.html`, `diaporama.html`, `statistiques.html`, `bibliotheque.html`, `reglages.html` — one per top-level app view, cross-linked via a consistent header nav and prev/next footer links. Screenshots live in `images/`, captured against a real running dev server with realistic demo data (a couple of QCMs — one classic, one Markdown, both with colored answers — a group with sub-groups, a played session) rather than an empty app, so the UI states shown (the Markdown icon in the qcm list, the "(sous-groupes)" label, a populated diaporama slide, a filled-in score table) are all genuine, not mocked up. `bibliotheque.html` is the one exception, currently text-only with no screenshots: it documents the Nextcloud library feature (see "Bibliothèque Nextcloud" above), which needs a real Apps Éducation share to demonstrate — not available in this dev environment. Capture and add its screenshots once a real share is configured, rather than faking them. `README.md`'s new "Fonctionnalités" section links here, as does the "En savoir plus" button on `Home.svelte` (`<a href="docs/guide/index.html">` — a plain relative link, not a `goToView()` SPA navigation, since the guide is a separate static page outside the app's own routing; this button previously had no `href`/click handler at all despite its `id="btn-about"` suggesting it once linked to the About view). If UI text/labels change, the corresponding screenshot(s) should be recaptured rather than left stale — a mismatch between the doc's prose and an outdated screenshot is worse than no screenshot.

### Todo list

# Généralités
- [ ] Schémas explicatifs
- [ ] Base de données (qui permet d'avoir accès aux QCM de tout le monde, ou pas ?)
~~- [ ] Interface de connexion - pas dans un avenir proche~~
~~- [ ] Interface de création de compte - pas dans un avenir proche~~
- [ ] Internationalisation (gros boulot surtout que je n'ai pas pris les devants) doit être fait rapidement
- [ ] Toutes les anciennes fonctionnalités (voir plus bas)
- [ ] Documentation
- [ ] Vidéos tuto et présentation

# Anciennes fonctionnalités
- [x] Éditeur de question
- [x] Éditeur de groupes
- [x] Import/export de groupes
- [x] Import/export de QCM
- [x] Scan avec une webcam
- [ ] Scan avec un smartphone
- [x] Réponse multiple possible
- [x] Cacher la question pour discuter
- [x] Afficher la bonne réponse
- [x] Afficher les statistiques de réponses
- [x] Afficher qui a bon ou pas
- [x] Alterner noms des participants / numéros de cartes
- [x] Faire l'appel
- [x] Arrêt automatique du scan (après le dernier vote)
- [x] Minutage des questions
- [ ] outil de création de groupes hétérogènes ou homogènes suite au QCM
- [x] Interroger au hasard un participant
- [ ] Pouvoir indiquer la réponse a posteriori (utile ?)
- [x] Historique des QCM
- [x] ouverture de QCM hébergé à distance
- [x] Afficher les réponses des participants
- [x] Affichage des scores au QCM
- [x] Générateur de cartes de vote
- [x] Export des scores
- [ ] Bibliothèque générale (accès à tous les QCM partagés - ou partagés pour tous ?)

# Nouveaux développements
- [x] Affichage des QCM sous forme de vignettes représentant la première question
- [x] Import des QCM v1
- [ ] Import des QCM v1 en mémoire (dans localstorage de qcmcam.net)
- [x] Possibilité de copier/couper/coller des questions entre les QCM
- [x] Import des anciens groupes
- [x] Colorer les réponses
- [x] Proposer plusieurs mise en forme de QCM
- [x] Mise en page unique quelque soit la résolution de l'écran, format 4:3
- [x] Configuration de la possibilité de changer de vote ou pas
- [x] Éditeur Markdown
- [x] Référencer des QCM non stockés sur QCMCam (bibliothèque Nextcloud en lecture seule, voir section "Bibliothèque Nextcloud")
- [x] Proposer un extrait de questions d'un ou plusieurs QCM
- [x] Proposer un affichage de deux QCM en parallèle
- [x] Proposer un mode duel (fonctionnement décrit plus bas) - modes "en équipe" et "en relais"
- [x] Historique des scores
- [x] Pouvoir classer les QCM dans des dossiers
- [x] Filtrer l'historique des sessions par groupe
- [x] Mélange des réponses
- [x] Possibilité de mixer plusieurs QCM
- [ ] Lecteur de QCM pour entrainement en autonomie (possible si accès à nextcloud ou autre)
- [ ] Stockage des données sur nuage.apps.education.fr (instance nextcloud, utiliser un proxy de l'incubateur education pour y accéder. L'utilisateur utilisera un dossier qu'il aura ouvert au partage avec mot de passe, ou pas)

## Mode duel :
Le(s) mode(s) duel serviront par exemple à :
- émuler la classe :
   - deux groupes sont créés (au hasard ou pas) parmi les présents (qui ont leur carte de vote), tout le monde répond en même temps et les plus rapides font gagner plus de point à leur équipe.
   - deux groupes sont créés (au hasard ou pas) parmi les présents. Une question est affichée et un numéro est affiché indiquant qui doit répondre
- différencier ou éviter la triche :
   - deux QCM sont affichés en parallèle, les questions et les réponses sont mélangées, l'un pour le groupe de gauche, l'autre pour le groupe de droite.
   - deux QCM complètement différents sont affichés, l'un sur un sujet, l'autre sur un autre. Tout le monde répond au rythme de son QCM.
