<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte'
  import Qcm from '../../lib/ts/models/qcm'
  import { currentQcm, qcms, config } from '../../lib/ts/services/store'
  import { renderMarkdownPreview, compileMarkdownQcm } from '../../lib/ts/services/markdownQcm'
  import { textToQuestionWidthFactor } from '../../lib/ts/services/qcm'
  import { syncMarkdownQcm } from '../../lib/ts/services/markdownQcmSync'
  import { renderLatex } from '../../lib/ts/services/katex'
  // [fork Primaria] l'aperçu reprend le thème des diapositives
  import { slideThemeClasses } from '../../lib/ts/services/forkSlides'
  import { saveSettings } from '../../lib/ts/services/settings'
  import { goToView } from '../../lib/ts/services/navigation'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  // Rendu du markup de question fabriqué par services/qcm.ts ; feuille partagée
  // car plusieurs vues affichent la même structure (cf. son en-tête).
  import '../../styles/question.css'

  export let selectedQcmId: number

  const PREVIEW_ID = 'md-qcm-preview'
  // Contenu d'exemple prérempli pour un nouveau QCM Markdown vide : les
  // marqueurs de syntaxe (#, ##, - [ ], - [x]) restent volontairement en dur
  // (syntaxe technique du format, cf commentaire de LEGEND ci-dessous), seul
  // le texte d'exemple est traduit via t().
  function buildPlaceholder (): string {
    return `# ${t('qcm.markdown.placeholder.qcmName')} {colored}

## ${t('qcm.markdown.placeholder.question')}

- [ ] ${t('qcm.markdown.placeholder.wrongAnswer')}
- [x] ${t('qcm.markdown.placeholder.correctAnswer')}
- [ ] ${t('qcm.markdown.placeholder.wrongAnswer')}
- [ ] ${t('qcm.markdown.placeholder.wrongAnswer')}
`
  }
  // aide-mémoire affiché en filigrane en haut à droite de la zone de texte -
  // toute la syntaxe tient sur ces lignes, pour éviter d'avoir à retourner
  // consulter CLAUDE.md/la doc pendant la frappe. Volontairement NON traduit
  // (cf CLAUDE.md, limite de portée i18n) : c'est la syntaxe technique du
  // format de fichier .md (parsée par markdownQcm.ts), qui doit rester
  // identique dans toutes les langues.
  const LEGEND = `# Titre {colored}
## Question {timer=30 zoom=1.2 shuffle=false disposition=...}
disposition: classic imageAbove imageAside imagesInAnswers answerWithoutContent
- [ ]  - [x]    $maths$  $$maths$$`

  let qcm: Qcm
  let source = ''
  let lastSavedSource = ''
  let previewHtml = ''
  let coloredAnswers = false
  let saving = false
  let debounceTimer: ReturnType<typeof setTimeout> | null = null

  // mêmes règles de repli que setStyleSheetColor() (services/qcm.ts) : couleur
  // propre au qcm si définie, sinon couleur par défaut de la config
  $: colorA = qcm?.colors[0] !== undefined && qcm.colors[0] !== '' ? qcm.colors[0] : $config.defaultColors[0]
  $: colorB = qcm?.colors[1] !== undefined && qcm.colors[1] !== '' ? qcm.colors[1] : $config.defaultColors[1]
  $: colorC = qcm?.colors[2] !== undefined && qcm.colors[2] !== '' ? qcm.colors[2] : $config.defaultColors[2]
  $: colorD = qcm?.colors[3] !== undefined && qcm.colors[3] !== '' ? qcm.colors[3] : $config.defaultColors[3]

  onMount(async () => {
    qcm = await Qcm.load($qcms.list[selectedQcmId][0])
    currentQcm.set(qcm)
    source = qcm.markdownSource !== '' ? qcm.markdownSource : buildPlaceholder()
    lastSavedSource = qcm.markdownSource
    await updatePreview()
    window.addEventListener('resize', adjustPreviewFontSize)
  })
  onDestroy(() => { window.removeEventListener('resize', adjustPreviewFontSize) })

  // Même technique que setQCMCardsFontSize() (QCMSelection.svelte),
  // setQCMQuestionFontSize() (services/qcm.ts) et LibraryPreview.svelte : .question
  // (question.css) ne fixe qu'un font-size:1em, relatif au conteneur - sans ce
  // calcul, l'aperçu hérite du corps de texte ambiant de l'appli (~1rem) au lieu de
  // la taille large utilisée partout ailleurs pour une question (édition, diaporama,
  // vignettes), d'où un texte minuscule dans cet aperçu (bug constaté, cf CLAUDE.md).
  function adjustPreviewFontSize (): void {
    const container = document.getElementById(PREVIEW_ID)
    if (container === null) return
    const width = container.getBoundingClientRect().width
    if (width > 0) container.style.fontSize = String(width / textToQuestionWidthFactor) + 'px'
  }

  async function updatePreview (): Promise<void> {
    coloredAnswers = compileMarkdownQcm(source).coloredAnswers
    previewHtml = renderMarkdownPreview(source)
    await tick()
    adjustPreviewFontSize()
    renderLatex(PREVIEW_ID, { sansSerif: $config.katexSansSerif })
  }

  function onInput (): void {
    if (debounceTimer !== null) clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => { updatePreview().catch(err => { console.error(err) }) }, 200)
  }

  const ANSWER_LINE = /^(-\s*\[[ xX]?\]\s*)(.*)$/

  /** Nombre de lignes-réponse ("- [ ]"/"- [x]") depuis le début du bloc de la question courante (le dernier "##" avant cursorPos, ou le début du document) */
  function countAnswersInCurrentBlock (text: string, cursorPos: number): number {
    const lines = text.slice(0, cursorPos).split('\n')
    let count = 0
    for (let i = lines.length - 1; i >= 0; i--) {
      if (/^##\s/.test(lines[i])) break
      if (ANSWER_LINE.test(lines[i])) count++
    }
    return count
  }

  /** Repositionne le curseur après que Svelte ait reflété la nouvelle valeur de `source` dans le textarea */
  function setCaret (el: HTMLTextAreaElement, pos: number): void {
    tick().then(() => { el.selectionStart = el.selectionEnd = pos }).catch(err => { console.error(err) })
  }

  // Complétion des crochets ("[" ouvre automatiquement "]", "]" tapé juste
  // avant un "]" déjà là saute par-dessus plutôt que d'en insérer un second)
  // et poursuite automatique de la liste de réponses ("- [ ] ") tant que la
  // question courante n'en compte pas déjà 4 - une ligne-réponse vide (Entrée
  // sur "- [ ] " sans texte) sort de la liste au lieu de la poursuivre à
  // l'infini, convention standard des éditeurs Markdown à listes "intelligentes".
  function onKeydown (event: KeyboardEvent): void {
    const el = event.currentTarget as HTMLTextAreaElement
    const { selectionStart, selectionEnd, value } = el
    if (selectionStart === null || selectionEnd === null) return

    if (event.key === '[' && selectionStart === selectionEnd) {
      event.preventDefault()
      source = value.slice(0, selectionStart) + '[]' + value.slice(selectionEnd)
      setCaret(el, selectionStart + 1)
      onInput()
      return
    }

    if (event.key === ']' && selectionStart === selectionEnd && value[selectionStart] === ']') {
      event.preventDefault()
      setCaret(el, selectionStart + 1)
      return
    }

    if (event.key === 'Enter' && selectionStart === selectionEnd) {
      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
      const currentLine = value.slice(lineStart, selectionStart)
      const answerMatch = ANSWER_LINE.exec(currentLine)
      if (answerMatch === null) return
      event.preventDefault()
      if (answerMatch[2].trim() === '') {
        // ligne-réponse vide : on quitte la liste en retirant juste son "- [ ] " -
        // le saut de ligne de la touche Entrée elle-même n'a pas besoin d'être
        // ajouté séparément, la ligne (et son \n final s'il y en avait un) reste
        // intacte une fois son préfixe de liste effacé
        source = value.slice(0, lineStart) + value.slice(selectionEnd)
        setCaret(el, lineStart)
        onInput()
        return
      }
      const insertion = countAnswersInCurrentBlock(value, selectionStart) < 4 ? '\n- [ ] ' : '\n'
      source = value.slice(0, selectionStart) + insertion + value.slice(selectionEnd)
      setCaret(el, selectionStart + insertion.length)
      onInput()
    }
  }

  async function save (): Promise<void> {
    saving = true
    try {
      await syncMarkdownQcm(qcm, source)
      $qcms.updateQcm(qcm)
      lastSavedSource = source
    } finally {
      saving = false
    }
  }

  $: isDirty = source !== lastSavedSource
</script>

{#key $currentLocale}
<div class="qcm-edition-markdown" class:fork-editor-dark={$config.forkEditorDark || $config.forkDark}>
  <div class="qcm-edition-markdown-toolbar">
    <button class="button" on:click={(mouseEvent) => { goToView(mouseEvent, 'qcm') }}>
      <i class="ri-arrow-left-line mr-2"></i>{t('qcm.edition.backToList')}
    </button>
    <span class="qcm-edition-markdown-name">{qcm?.name ?? ''}</span>
    {#if isDirty}<span class="qcm-edition-markdown-dirty">{t('qcm.markdown.unsavedChanges')}</span>{/if}
    <!-- [fork] mode sombre de l'éditeur -->
    <button class="button" class:is-dark={$config.forkEditorDark} title={t('fork.editor.darkMode')} on:click={() => { $config.forkEditorDark = !$config.forkEditorDark; saveSettings() }}>
      <i class={$config.forkEditorDark ? 'ri-sun-line' : 'ri-moon-line'}></i>
    </button>
    <button
      class="button is-success"
      disabled={saving}
      on:click={() => { save().catch(err => { console.error(err) }) }}
    >
      {saving ? t('qcm.markdown.saving') : t('qcm.markdown.save')}
    </button>
  </div>
  <div class="qcm-edition-markdown-panes">
    <div class="qcm-edition-markdown-source-wrapper">
      <textarea
        class="qcm-edition-markdown-source"
        spellcheck="false"
        bind:value={source}
        on:input={onInput}
        on:keydown={onKeydown}
      ></textarea>
      <pre class="qcm-edition-markdown-legend">{LEGEND}</pre>
    </div>
    <div
      id={PREVIEW_ID}
      class="qcm-edition-markdown-preview {slideThemeClasses($config).join(' ')}"
      class:colored={coloredAnswers}
      style="--color-a: {colorA}; --color-b: {colorB}; --color-c: {colorC}; --color-d: {colorD}"
    >
      {@html previewHtml}
    </div>
  </div>
</div>
{/key}

<style>
  .qcm-edition-markdown {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .qcm-edition-markdown-toolbar {
    display: flex;
    align-items: center;
    gap: 1em;
    padding: 0.5em 1em;
  }
  .qcm-edition-markdown-name {
    font-weight: bold;
    flex-grow: 1;
  }
  .qcm-edition-markdown-dirty {
    color: #b45f06;
    font-size: 0.9em;
  }
  .qcm-edition-markdown-panes {
    display: flex;
    /* hauteur FIXE (pas juste min-height) : sans ancêtre à hauteur bornée
       (ni html/body ni le conteneur de vue n'ont de height:100% dans cette
       appli), un simple min-height ne plafonne rien - le panneau grandit avec
       son contenu et c'est la PAGE entière qui défile, faisant défiler
       éditeur et aperçu ensemble au lieu de chacun indépendamment. Calculée
       par rapport au viewport moins la barre du haut de l'appli et la barre
       d'outils de cet éditeur, pour que chaque volet obtienne sa propre
       hauteur bornée et donc son propre ascenseur interne. */
    height: calc(100vh - 100px);
    gap: 1em;
    padding: 0 1em 1em;
  }
  .qcm-edition-markdown-source-wrapper,
  .qcm-edition-markdown-preview {
    flex: 1 1 50%;
    min-width: 0;
    overflow: hidden;
  }
  .qcm-edition-markdown-source-wrapper {
    position: relative;
    background: white;
    border: 1px solid #ccc;
  }
  .qcm-edition-markdown-source {
    /* fond transparent + z-index explicite, indispensable pour que la légende
       (positionnée derrière, z-index inférieur) soit visible "en arrière-plan" :
       une <textarea> est un élément natif opaque, un sibling absolute peint
       toujours au-dessus d'elle par défaut quel que soit l'ordre dans le DOM -
       seule une textarea transparente laisse apparaître ce qu'il y a dessous */
    position: relative;
    z-index: 1;
    background: transparent;
    width: 100%;
    height: 100%;
    box-sizing: border-box;
    font-family: monospace;
    font-size: 0.95em;
    padding: 1em;
    border: none;
    resize: none;
  }
  /* aide-mémoire de syntaxe, en filigrane derrière le texte tapé - z-index
     inférieur à la textarea (cf ci-dessus), pointer-events:none pour ne
     jamais gêner la frappe/le clic */
  .qcm-edition-markdown-legend {
    position: absolute;
    z-index: 0;
    top: 0.6em;
    right: 1em;
    margin: 0;
    font-family: monospace;
    font-size: 0.68em;
    line-height: 1.5;
    color: #d8d8d8;
    text-align: right;
    pointer-events: none;
    user-select: none;
    white-space: pre;
  }
  .qcm-edition-markdown-preview {
    overflow-y: auto;
    border: 1px solid #ccc;
    padding: 1em;
  }
  /* la carte de question elle-même (.question/.answers/.answer/.is-correct) est
     stylée par src/styles/question.css - ce sont des classes globales, non
     scopées à Show.svelte, réutilisées ici volontairement pour que l'aperçu
     corresponde exactement à ce qui sera affiché en direct (cf le commentaire
     de renderMarkdownPreview dans markdownQcm.ts). Seuls les éléments propres
     à l'éditeur (label "Question N", bandeau d'erreur) sont stylés ici. */
  .qcm-edition-markdown-preview :global(.md-qcm-preview-question) {
    margin-bottom: 1.5em;
  }
  .qcm-edition-markdown-preview :global(.md-qcm-preview-label) {
    font-weight: bold;
    color: #555;
    margin-bottom: 0.3em;
  }
  /* couleur des réponses ("{colored}" sur le titre du qcm) : mêmes règles de
     repli que setStyleSheetColor() (services/qcm.ts) - couleurs du qcm si
     définies, sinon couleurs par défaut de la config, passées en variables
     CSS depuis le composant. Seule la variante ":not(.is-correct)" est utile
     ici puisque chaque carte a en permanence la classe showCorrectAnswers. */
  .qcm-edition-markdown-preview.colored :global(.answer:not(.is-correct):nth-of-type(1)) {
    background-color: var(--color-a) !important;
    --fork-qcm-color: var(--color-a);
  }
  .qcm-edition-markdown-preview.colored :global(.answer:not(.is-correct):nth-of-type(2)) {
    background-color: var(--color-b) !important;
    --fork-qcm-color: var(--color-b);
  }
  .qcm-edition-markdown-preview.colored :global(.answer:not(.is-correct):nth-of-type(3)) {
    background-color: var(--color-c) !important;
    --fork-qcm-color: var(--color-c);
  }
  .qcm-edition-markdown-preview.colored :global(.answer:not(.is-correct):nth-of-type(4)) {
    background-color: var(--color-d) !important;
    --fork-qcm-color: var(--color-d);
  }
  .qcm-edition-markdown-preview :global(.md-qcm-preview-errors) {
    color: #c00;
    font-weight: bold;
    margin-bottom: 0.5em;
  }
</style>
