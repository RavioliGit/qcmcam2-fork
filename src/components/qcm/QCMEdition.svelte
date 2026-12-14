<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte'
  import type QcmList from '../../lib/ts/models/qcmsList'
  import { currentQcm, qcms, config, inlineEditors, currentQuestions } from '../../lib/ts/services/store'
  import utils from '../../lib/ts/services/utils'
  import { setQuestionFontSize, setStyleSheetColor } from '../../lib/ts/services/qcm'
  import Qcm from '../../lib/ts/models/qcm'
  import { hideModal } from '../../lib/ts/services/modal'
  import Question from '../../lib/ts/models/question'
  import { goToView } from '../../lib/ts/services/navigation'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  import { questionBasket, addToBasket, removeFromBasket, emptyBasket, getBasketItem, type BasketItem } from '../../lib/ts/services/questionBasket'
  // Rendu du markup de question fabriqué par services/qcm.ts ; feuille partagée
  // car plusieurs vues affichent la même structure (cf. son en-tête).
  import '../../styles/question.css'
  import QuestionPreview from './QuestionPreview.svelte'
  import ForkSlidePanel from './ForkSlidePanel.svelte'
  import ForkImageTools from './ForkImageTools.svelte'
  import { parseFigureAlt, type FigureSpec } from '../../lib/ts/services/forkFigures'
  import ForkAiCreator from './ForkAiCreator.svelte'
  import Answer from '../../lib/ts/models/answer'
  import { qcmToMarkdown, questionKey } from '../../lib/ts/services/forkAi'
  import type { ParsedQcm } from '../../lib/ts/services/markdownQcm'
  import { saveSettings } from '../../lib/ts/services/settings'
  import { installImageShrinker, pickImageFile } from '../../lib/ts/services/forkImages'
  import { forkEditorConfig, installMathSizer, installAutoFraction } from '../../lib/ts/services/forkMath'
  import { parseFree, formatFree, setForkImageCropHandler, setForkFigureEditHandler, countLegacyFree, convertLegacyFreeIn, patchLegacyFree } from '../../lib/ts/services/forkImageFree'

  // quand le plugin math sera implémenté pour un usage compatible import du package
  // sans erreur Uncaught CKEditorError: ckeditor-duplicated-modules
  // import inlineEditor from '../../lib/ts/services/ckeditor'

  export let selectedQcmId: number

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type InlineEditor = any // Sera réglé lorsqu'on utilisera le package ckeditor5 au lieu du js actuellement importé

  let qcm: Qcm
  let questionToCopy = 0
  let questionToCut = { question: 0, QCMfrom: 0, index: 0 }
  let inlineEditor: InlineEditor
  let nameEditor: InlineEditor
  let isQCMColored: boolean = false

  // [fork Primaria] état de l'éditeur amélioré : question active (cible des
  // raccourcis clavier), questions repliées (par id Dexie, conservé entre deux
  // refreshQuestions) et actions de chaque question, appelées par les raccourcis.
  interface QuestionActions {
    duplicate: () => Promise<void>
    moveUp: () => void
    moveDown: () => void
    toggleCorrect: (answerIndex: number) => void
    toggleCollapse: () => void
    focus: () => void
  }
  let activeQuestionIndex = -1
  const collapsedQuestions = new Set<number>()
  let questionActions: QuestionActions[] = []
  let showShortcutsHelp = false
  let previewIndex: number | null = null
  let uninstallImageShrinker: (() => void) | undefined
  let uninstallMathSizer: (() => void) | undefined
  let uninstallAutoFraction: (() => void) | undefined
  // [fork Primaria] recorte de imágenes y figuras de fracciones (ForkImageTools)
  let imageTool: { mode: 'crop' | 'figure', file: File | null, targets: Array<{ label: string, element: HTMLElement }>, targetIndex: number, replace?: ((result: File, alt?: string) => Promise<void>) | null, initial?: FigureSpec | null } | null = null
  function editorTargets (article: HTMLElement): Array<{ label: string, element: HTMLElement }> {
    const targets: Array<{ label: string, element: HTMLElement }> = []
    const header = article.querySelector('.question header .ck-editor__editable')
    if (header instanceof HTMLElement) targets.push({ label: t('fork.image.target.question'), element: header })
    article.querySelectorAll('.question .answers > li').forEach((li, i) => {
      const editable = li.querySelector('.ck-editor__editable')
      if (editable instanceof HTMLElement) targets.push({ label: t('fork.image.target.answer', { letter: 'ABCD'[i] ?? String(i + 1) }), element: editable })
    })
    return targets
  }
  function openImageTool (article: HTMLElement, mode: 'crop' | 'figure', file: File | null, lastEditable: HTMLElement | null): void {
    const targets = editorTargets(article)
    const index = lastEditable === null ? 0 : Math.max(0, targets.findIndex(target => target.element === lastEditable))
    imageTool = { mode, file, targets, targetIndex: index }
  }

  function openPreview (index: number): void {
    flushActiveEditor()
    // laisse le temps à la sauvegarde CKEditor (au blur) de mettre à jour la question
    setTimeout(() => { previewIndex = Math.max(0, Math.min(index, $currentQuestions.length - 1)) }, 60)
  }

  /** Force l'enregistrement du champ CKEditor en cours d'édition (sauvegarde au blur). */
  function flushActiveEditor (): void {
    const active = document.activeElement
    if (active instanceof HTMLElement && active.closest('#questions-list') !== null) active.blur()
  }

  function scrollToQuestion (index: number): void {
    activeQuestionIndex = index
    setTimeout(() => {
      const article = document.querySelector(`#questions-list article[data-index="${index}"]`)
      if (article !== null) {
        document.querySelectorAll('#questions-list article.is-active-question').forEach(el => { el.classList.remove('is-active-question') })
        article.classList.add('is-active-question')
        article.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 50)
  }

  // [fork Primaria] panel lateral de diapositivas
  let panelQuestions: Question[] = []
  let panelSelected: number[] = []
  let panelVersion = 0
  let panelOpen = localStorage.getItem('forkSlidePanel') !== 'closed'
  $: localStorage.setItem('forkSlidePanel', panelOpen ? 'open' : 'closed')
  let panelTimer: number | undefined
  // pregunta resaltada en el panel: la enfocada o, al desplazarse, la que está a la vista
  let panelActive = -1
  $: panelActive = activeQuestionIndex
  let scrollTicking = false
  function onEditorScroll (): void {
    if (scrollTicking || draggingIndex !== null) return
    scrollTicking = true
    requestAnimationFrame(() => {
      scrollTicking = false
      const articles = document.querySelectorAll<HTMLElement>('#questions-list article[data-index]')
      for (const article of Array.from(articles)) {
        const r = article.getBoundingClientRect()
        if (r.bottom > window.innerHeight * 0.3) { panelActive = Number(article.dataset.index); break }
      }
    })
  }
  /** Copia la lista de preguntas al panel (las mutaciones con splice no son reactivas). */
  function syncPanel (): void {
    window.clearTimeout(panelTimer)
    panelTimer = window.setTimeout(() => {
      panelQuestions = [...$currentQuestions]
      panelSelected = panelSelected.filter(i => i < panelQuestions.length)
      panelVersion++
    }, 120)
  }

  // [fork Primaria] los editores CKEditor se crean solo cuando su pregunta se acerca
  // a la pantalla: con muchas preguntas, reconstruir la lista (al mover, duplicar…)
  // pasaba de varios segundos a ser instantáneo.
  let editorObserver: IntersectionObserver | undefined
  const pendingEditors = new Map<Element, () => void>()
  function lazyEditor (element: HTMLElement, create: () => Promise<InlineEditor | undefined>): () => Promise<InlineEditor | undefined> {
    let created: Promise<InlineEditor | undefined> | undefined
    const ensure = (): Promise<InlineEditor | undefined> => {
      if (created === undefined) {
        pendingEditors.delete(element)
        editorObserver?.unobserve(element)
        created = create()
      }
      return created
    }
    if (typeof IntersectionObserver === 'undefined') { void ensure(); return ensure }
    editorObserver ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) pendingEditors.get(entry.target)?.()
      }
    }, { rootMargin: '900px 0px' })
    pendingEditors.set(element, () => { void ensure() })
    editorObserver.observe(element)
    // por si se pulsa antes de que el observador lo haya creado
    element.addEventListener('pointerdown', () => {
      if (created !== undefined) return
      void ensure().then(editor => { editor?.editing.view.focus() })
    }, { once: true })
    return ensure
  }
  /** Destruye los editores de la lista antes de reconstruirla (antes se acumulaban). */
  function resetQuestionEditors (dom: HTMLElement): void {
    editorObserver?.disconnect()
    pendingEditors.clear()
    const keep: InlineEditor[] = []
    for (const editor of $inlineEditors) {
      const element = editor?.sourceElement as HTMLElement | undefined
      if (element !== undefined && dom.contains(element)) {
        try { void editor.destroy() } catch { /* ya destruido */ }
      } else keep.push(editor)
    }
    $inlineEditors = keep
  }

  // [fork Primaria] reordenar preguntas arrastrando (asa ⠿ en la cabecera)
  let draggingIndex: number | null = null
  let dragPointerY = -1
  let dragScrollFrame = 0
  function scrollParentOf (element: HTMLElement): HTMLElement {
    let node: HTMLElement | null = element.parentElement
    while (node !== null && node !== document.body) {
      const style = getComputedStyle(node)
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight) return node
      node = node.parentElement
    }
    return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
  }
  function onDragOverWindow (event: DragEvent): void { dragPointerY = event.clientY }
  /** Desplaza la página al acercar la pregunta arrastrada al borde superior o inferior. */
  function dragAutoScroll (): void {
    if (draggingIndex === null) return
    const list = document.getElementById('questions-list')
    if (list !== null && dragPointerY >= 0) {
      const scroller = scrollParentOf(list)
      const isPage = scroller === document.scrollingElement || scroller === document.documentElement
      const top = isPage ? 0 : scroller.getBoundingClientRect().top
      const bottom = isPage ? window.innerHeight : scroller.getBoundingClientRect().bottom
      const zone = Math.min(120, (bottom - top) / 4)
      let speed = 0
      if (dragPointerY < top + zone) speed = -Math.ceil(((top + zone - dragPointerY) / zone) * 22)
      else if (dragPointerY > bottom - zone) speed = Math.ceil(((dragPointerY - (bottom - zone)) / zone) * 22)
      if (speed !== 0) scroller.scrollTop += speed
    }
    dragScrollFrame = requestAnimationFrame(dragAutoScroll)
  }
  function endQuestionDrag (): void {
    draggingIndex = null
    dragPointerY = -1
    cancelAnimationFrame(dragScrollFrame)
    window.removeEventListener('dragover', onDragOverWindow, true)
    const list = document.getElementById('questions-list')
    list?.classList.remove('fork-dragging')
    list?.querySelectorAll('.fork-drop-before, .fork-drop-after').forEach(el => { el.classList.remove('fork-drop-before', 'fork-drop-after') })
  }
  function moveQuestionTo (qcm: Qcm, qcms: QcmList, name: string, from: number, to: number): void {
    if (from === to || to < 0 || to >= qcm.questionsList.length) return
    moveQuestionsTo(qcm, qcms, name, [from], to > from ? to + 1 : to)
  }
  /**
   * Mueve varias preguntas juntas (en su orden) delante de la posición `insertAt`
   * (índice en la lista actual; length = al final).
   */
  function moveQuestionsTo (qcm: Qcm, qcms: QcmList, name: string, indices: number[], insertAt: number): void {
    const sorted = [...new Set(indices)].filter(i => i >= 0 && i < qcm.questionsList.length).sort((a, b) => a - b)
    if (sorted.length === 0) return
    flushActiveEditor()
    const movingIds = sorted.map(i => qcm.questionsList[i])
    const movingQuestions = sorted.map(i => $currentQuestions[i])
    const restIds = qcm.questionsList.filter((_, i) => !sorted.includes(i))
    const restQuestions = $currentQuestions.filter((_, i) => !sorted.includes(i))
    const position = Math.max(0, Math.min(restIds.length, insertAt - sorted.filter(i => i < insertAt).length))
    restIds.splice(position, 0, ...movingIds)
    restQuestions.splice(position, 0, ...movingQuestions)
    if (restIds.every((id, i) => id === qcm.questionsList[i])) return
    qcm.questionsList.splice(0, qcm.questionsList.length, ...restIds)
    qcm.save()
    const qcmId = qcms.getQcmIndex(qcm.id)
    if (qcmId !== undefined && qcms.list[qcmId] !== undefined) qcms.list[qcmId][2] = qcm.questionsList[0]
    $currentQuestions.splice(0, $currentQuestions.length, ...restQuestions)
    refreshQuestions(qcm, qcms, name)
    panelSelected = movingIds.map((_, k) => position + k)
    scrollToQuestion(position)
  }
  function moveSelectedFromPanel (indices: number[], to: number): void {
    if (shownQcm === null) return
    moveQuestionsTo(shownQcm.qcm, shownQcm.qcms, shownQcm.name, indices, to)
  }

  async function addQuestion (qcm: Qcm, qcms: QcmList, container: HTMLElement): Promise<void> {
    flushActiveEditor()
    const newQuestion = await qcm.createQuestion('<h3>' + t('fork.editor.newQuestion') + '</h3>')
    newQuestion.addAnwser('')
    newQuestion.addAnwser('')
    await newQuestion.save()
    await qcm.save()
    qcms.updateQcm(qcm)
    // [fork] la question n'était pas ajoutée à $currentQuestions : elle
    // disparaissait de l'affichage au premier déplacement d'une autre question.
    $currentQuestions.push(newQuestion)
    const index = qcm.questionsList.length - 1
    container.appendChild(displayQuestionEditor(newQuestion, index, qcm, qcms, qcm.name))
    syncPanel()
    scrollToQuestion(index)
    setTimeout(() => { questionActions[index]?.focus() }, 400)
  }

  async function duplicateQuestion (question: Question, index: number, qcm: Qcm, qcms: QcmList, name: string): Promise<void> {
    flushActiveEditor()
    const copy = await Question.createFromData(question)
    qcm.questionsList.splice(index + 1, 0, copy.id)
    await qcm.save()
    qcms.updateQcm(qcm)
    $currentQuestions.splice(index + 1, 0, copy)
    refreshQuestions(qcm, qcms, name)
    scrollToQuestion(index + 1)
  }

  function setAllCollapsed (collapsed: boolean): void {
    for (const question of $currentQuestions) {
      if (collapsed) collapsedQuestions.add(question.id)
      else collapsedQuestions.delete(question.id)
    }
    document.querySelectorAll('#questions-list article').forEach(el => { el.classList.toggle('is-collapsed', collapsed) })
  }

  function onEditorKeydown (event: KeyboardEvent): void {
    if (document.getElementById('questions-list') === null) return
    const ctrl = event.ctrlKey || event.metaKey
    const actions = questionActions[activeQuestionIndex]
    if (ctrl && !event.altKey && !event.shiftKey && event.key === 'Enter') {
      event.preventDefault()
      const container = document.querySelector('#questions-list > .container')
      if (qcm !== undefined && container instanceof HTMLElement) addQuestion(qcm, $qcms, container).catch(console.error)
    } else if (ctrl && !event.altKey && !event.shiftKey && (event.key === 'd' || event.key === 'D')) {
      if (actions === undefined) return
      event.preventDefault()
      actions.duplicate().catch(console.error)
    } else if (event.altKey && !ctrl && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      if (actions === undefined) return
      event.preventDefault()
      flushActiveEditor()
      if (event.key === 'ArrowUp') actions.moveUp()
      else actions.moveDown()
    } else if (event.altKey && !ctrl && ['1', '2', '3', '4'].includes(event.key)) {
      if (actions === undefined) return
      event.preventDefault()
      actions.toggleCorrect(Number(event.key) - 1)
    } else if (event.altKey && !ctrl && (event.code === 'KeyP')) {
      if (previewIndex !== null || $currentQuestions.length === 0) return
      event.preventDefault()
      openPreview(activeQuestionIndex >= 0 ? activeQuestionIndex : 0)
    } else if (event.altKey && !ctrl && (event.code === 'KeyC')) {
      if (actions === undefined) return
      event.preventDefault()
      flushActiveEditor()
      actions.toggleCollapse()
    }
  }

  // Les commandes de collage du panier sont fabriquées en JS avec chaque
  // question : on resynchronise leurs listes à chaque changement du panier.
  $: updateBasketControls($questionBasket)

  function saveQcmName () {
    if (nameEditor === undefined || qcm === undefined) return
    const text = utils.text.extractTextFromTags(nameEditor.getData())
    if (qcm.name !== text) {
      qcm.name = text
      qcm.save()
      $qcms.list[selectedQcmId][1] = text
      $qcms.updateQcm(qcm)
    }
  }

  onMount(async () => {
    setForkImageCropHandler(editor => { void cropSelectedImage(editor) })
    setForkFigureEditHandler(editor => { editSelectedFigure(editor) })
    // [fork] raccourcis clavier, en phase de capture pour passer avant CKEditor
    window.addEventListener('keydown', onEditorKeydown, true)
    window.addEventListener('scroll', onEditorScroll, { passive: true })
    // [fork] réduction automatique des images collées ou glissées
    const questionsList = document.getElementById('questions-list')
    if (questionsList !== null) uninstallImageShrinker = installImageShrinker(questionsList)
    // [fork] mini-barre de taille des formules
    if (questionsList !== null) uninstallMathSizer = installMathSizer(questionsList)
    if (questionsList !== null) uninstallAutoFraction = installAutoFraction(questionsList, () => $config.forkAutoFraction)
    const module = await import('../../lib/js/ckeditor5/build/ckeditor')
    inlineEditor = module.default
    await tick()
    await setup()
    setColorEditor()
  })

  onDestroy(() => {
    setForkImageCropHandler(null)
    setForkFigureEditHandler(null)
    window.removeEventListener('keydown', onEditorKeydown, true)
    window.removeEventListener('scroll', onEditorScroll)
    uninstallImageShrinker?.()
    uninstallMathSizer?.()
    uninstallAutoFraction?.()
  })

  async function setup () {
    qcm = await Qcm.load($qcms.list[selectedQcmId][0])
    const questionListName = utils.DOM.getById('question-list-name')
    const editorQCMName = utils.DOM.create('div', { id: 'editor-qcm-name', text: qcm.name })
    if (questionListName !== null) {
      questionListName.innerHTML = ''
      questionListName.appendChild(editorQCMName)
      if (qcm !== undefined) {
        inlineEditor.create(editorQCMName, {
          toolbar: ['undo', 'redo']
        }).then(
          (editor: InlineEditor) => {
            $inlineEditors.push(editor)
            nameEditor = editor
            editor.editing.view.document.on('blur', () => { saveQcmName() })
          }
        ).catch((error: unknown) => { console.error('Pb création éditeur', error) })
      }
    }
    const dom = utils.DOM.getById('questions-list')
    if (dom !== null) {
      resetQuestionEditors(dom)
      dom.innerHTML = ''
      if (qcm !== undefined) {
        currentQcm.set(qcm)
        updateQCMColors()
        editorQCMName.dataset.id = String(qcm.id)
        const container = utils.DOM.create('div', { class: 'container' })
        isQCMColored = qcm.coloredAnswers
        qcm.loadQuestions().then(questions => {
          currentQuestions.set(questions)
          questionActions = []
          for (const [index, question] of questions.entries()) {
            container.appendChild(displayQuestionEditor(question, index, qcm, $qcms, qcm.name))
          }
          dom.appendChild(container)
          const divImageInCenter = utils.DOM.create('div', { class: 'has-text-centered pointer btn-add-answer' })
          const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: t('qcm.edition.addQuestion') + ' (Ctrl+Enter)', class: 'is-inline-flex' })
          divImageInCenter.appendChild(imagePlus)
          divImageInCenter.onclick = async () => { await addQuestion(qcm, $qcms, container) }
          dom.appendChild(divImageInCenter)
          dom.appendChild(createBasketPasteAtEnd(qcm, $qcms, qcm.name))
          panelSelected = []
          syncPanel()
          // TODO : à revoir !!! ckeditor enregistre la taille des images et les restitue après le changement :(
          setTimeout(() => {
          /** utils.image.calculateSizeInEm('questions-list')
          utils.image.makeEditable('qm-qcm-editor') */
            hideModal(document.getElementById('waitAction'))
          }, 1200)
          setQuestionFontSize()
          migrateLegacyFreeImages()
        }).catch(err => { console.error('Erreur de chargement des questions', err) })
      // renderLatex('questions-list')
      } else dom.appendChild(document.createTextNode(t('qcm.edition.qcmNotFound')))
    } else {
      hideModal(document.getElementById('waitAction'))
    }
  }

  function setColorEditor () {
    utils.DOM.addAction('defaultColorEditor0', 'click', () => { setQCMDefaultColors() })
    for (let i = 1; i < 5; i++) {
      const colorsetter = utils.DOM.getById('defaultColorEditor' + String(i)) as HTMLInputElement
      colorsetter.onchange = () => { setQCMAnswerColor(i, colorsetter.value) }
    }
  }

  function setQCMDefaultColors () {
    if ($currentQcm !== undefined) {
      // [fork] copia: si no, cambiar luego un color del cuestionario cambiaba también los colores por defecto
      $currentQcm.colors = [...$config.defaultColors]
      updateQCMColors()
      $currentQcm.save()
    }
  }

  function setQCMAnswerColor (index: number, colorValue: string) {
    if ($currentQcm !== undefined) {
      $currentQcm.colors[index - 1] = colorValue
      setStyleSheetColor()
      $currentQcm.save()
    }
  }

  function QCMDelete (qcms: QcmList) {
    if (confirm(t('qcm.edition.confirmDeleteQcm'))) {
      const editorQCMName = utils.DOM.getById('editor-qcm-name')
      if (editorQCMName !== null) {
        const qcmID = Number(editorQCMName.dataset.id)
        if ($currentQcm !== undefined && qcmID === $currentQcm.id) {
          qcms.deleteQcmById(qcmID).then(() => {
            // qcms.save()
            emptyQCMQuestionsList()
            document.getElementById('btn-qcm')?.click()
          }).catch(err => { console.error('Erreur de suppression de QCM', err) })
        }
      }
    }
  }
  function emptyQCMQuestionsList (): void {
    const questionListName = utils.DOM.getById('question-list-name')
    if (questionListName !== null) {
      questionListName.innerHTML = ''
      questionListName.appendChild(document.createTextNode(t('qcm.edition.selectQcmPlaceholder')))
    }
    const dom = utils.DOM.getById('questions-list')
    if (dom !== null) {
      dom.innerHTML = `<div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold is-flex">
      <div class="is-flex is-justify-content-center is-flex-direction-column mx-4"><i
          class="ri-arrow-left-s-line"></i></div>
      <div>${t('qcm.edition.selectPrompt')}</div>
    </div>`
    }
  }

  // [fork] la barra flotante de CKEditor vive en <body>: sigue el modo oscuro del editor
  $: document.body.classList.toggle('fork-ck-dark', $config.forkEditorDark || $config.forkDark)
  // [fork] «Añadir con IA»: el cuestionario actual se pasa en Markdown a la IA
  let aiAppend: { name: string, markdown: string, images: string[], imageAttrs: Array<Record<string, string>>, keys: string[] } | null = null
  function openAiAppend (): void {
    if (shownQcm === null) return
    flushActiveEditor()
    setTimeout(() => {
      if (shownQcm === null) return
      const exported = qcmToMarkdown(shownQcm.qcm.name, shownQcm.qcm.coloredAnswers, $currentQuestions.map(q => ({
        content: q.content,
        answers: q.answers.map(a => ({ content: a.content, isCorrect: a.isCorrect })),
        timedMode: q.timedMode,
        duration: q.duration,
        shuffleMode: q.shuffleMode,
        displayMode: q.displayMode
      })))
      aiAppend = { name: shownQcm.qcm.name, ...exported, keys: $currentQuestions.map(q => questionKey(q.content)) }
    }, 80)
  }

  async function appendFromAi (parsed: ParsedQcm): Promise<void> {
    if (shownQcm === null) return
    const { qcm, qcms: list, name } = shownQcm
    const firstNew = $currentQuestions.length
    for (const parsedQuestion of parsed.questions) {
      const question = await qcm.createQuestion(parsedQuestion.content)
      question.shuffleMode = parsedQuestion.shuffleMode
      question.multipleAnswerMode = parsedQuestion.multipleAnswerMode
      question.timedMode = parsedQuestion.timedMode
      question.duration = parsedQuestion.duration
      question.displayMode = parsedQuestion.displayMode
      question.textSize = parsedQuestion.textSize
      question.answers = parsedQuestion.answers.map(parsedAnswer => {
        const answer = new Answer(parsedAnswer.content)
        answer.isCorrect = parsedAnswer.isCorrect
        return answer
      })
      await question.save()
      $currentQuestions.push(question)
    }
    await qcm.save()
    list.updateQcm(qcm)
    aiAppend = null
    refreshQuestions(qcm, list, name)
    scrollToQuestion(firstNew)
  }

  // [fork] cambios en bloque: se recuerda el cuestionario mostrado
  let shownQcm: { qcm: Qcm, qcms: QcmList, name: string } | null = null
  let showBulk = false
  let bulkDuration = 30
  let bulkTextSize = 100
  let bulkLayout = 'classic'
  let bulkShuffle = 'yes'
  let bulkDone = ''
  async function applyToAll (kind: 'duration' | 'textSize' | 'layout' | 'shuffle'): Promise<void> {
    if (shownQcm === null) return
    for (const question of $currentQuestions) {
      if (kind === 'duration') {
        question.duration = Math.max(0, Math.min(360, Math.round(Number(bulkDuration) || 0)))
        question.timedMode = question.duration !== 0
      } else if (kind === 'textSize') {
        question.textSize = Math.round(Number(bulkTextSize)) / 100
      } else if (kind === 'layout') {
        question.displayMode = bulkLayout as Question['displayMode']
      } else {
        question.shuffleMode = bulkShuffle === 'yes'
      }
      await question.save()
    }
    refreshQuestions(shownQcm.qcm, shownQcm.qcms, shownQcm.name)
    bulkDone = kind
    setTimeout(() => { if (bulkDone === kind) bulkDone = '' }, 2000)
  }

  // [fork] botones «Imagen» y «Figura» dentro de la barra flotante de CKEditor
  function addToolbarExtras (editable: HTMLElement, article: HTMLElement): void {
    const editor = (editable as HTMLElement & { ckeditorInstance?: any }).ckeditorInstance // eslint-disable-line @typescript-eslint/no-explicit-any
    const toolbar: HTMLElement | undefined = editor?.ui?.view?.toolbar?.element
    if (toolbar === undefined || toolbar.querySelector('.fork-ck-extras') !== null) return
    const group = document.createElement('div')
    group.className = 'fork-ck-extras'
    const make = (icon: string, label: string, action: () => void): void => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'fork-ck-button'
      button.title = label
      button.innerHTML = '<i class="' + icon + '"></i><span>' + label + '</span>'
      button.addEventListener('mousedown', e => { e.preventDefault() })
      button.addEventListener('click', action)
      group.appendChild(button)
    }
    make('ri-image-add-line', t('fork.ck.image'), () => {
      void pickImageFile().then(file => { if (file !== null) openImageTool(article, 'crop', file, editable) })
    })
    make('ri-pie-chart-2-line', t('fork.ck.figure'), () => { openImageTool(article, 'figure', null, editable) })
    toolbar.prepend(group)
  }

  // [fork] «Recortar»: recorta la imagen seleccionada (o la única del campo) y la sustituye
  async function cropSelectedImage (editor: any): Promise<void> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const isImage = (el: any): boolean => el !== null && el !== undefined && (el.name === 'imageBlock' || el.name === 'imageInline') // eslint-disable-line @typescript-eslint/no-explicit-any
    let element = editor.model.document.selection.getSelectedElement()
    if (!isImage(element)) {
      const images: any[] = [] // eslint-disable-line @typescript-eslint/no-explicit-any
      for (const item of editor.model.createRangeIn(editor.model.document.getRoot()).getItems()) if (isImage(item)) images.push(item)
      element = images.length === 1 ? images[0] : null
    }
    if (!isImage(element)) { alert(t('fork.image.selectFirst')); return }
    const src = String(element.getAttribute('src') ?? '')
    let file: File
    try {
      const blob = await (await fetch(src)).blob()
      file = new File([blob], 'imagen', { type: blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png' })
    } catch {
      alert(t('fork.image.cropUnavailable'))
      return
    }
    imageTool = { mode: 'crop', file, targets: [], targetIndex: 0, replace: imageReplacer(editor, element) }
  }

  // [fork] «Editar fracción»: vuelve a abrir el dibujo de la figura guardado en su alt
  function editSelectedFigure (editor: any): void { // eslint-disable-line @typescript-eslint/no-explicit-any
    const element = editor.model.document.selection.getSelectedElement()
    const initial = element === null ? null : parseFigureAlt(element.getAttribute('alt'))
    if (initial === null) return
    imageTool = { mode: 'figure', file: null, targets: [], targetIndex: 0, replace: imageReplacer(editor, element), initial }
  }

  /** Sustituye la imagen del modelo por otra (recorte o figura editada). */
  function imageReplacer (editor: any, element: any): (result: File, alt?: string) => Promise<void> { // eslint-disable-line @typescript-eslint/no-explicit-any
    return async (result: File, alt?: string): Promise<void> => {
      const dataUrl = await new Promise<string>(resolve => {
        const reader = new FileReader()
        reader.onload = () => { resolve(String(reader.result)) }
        reader.readAsDataURL(result)
      })
      // [fork] imagen libre: se mantiene el ancho y el alto sigue la nueva proporción
      const free = parseFree(element.getAttribute('forkFree'))
      if (free !== null) {
        const size = await new Promise<{ w: number, h: number }>(resolve => {
          const probe = new Image()
          probe.onload = () => { resolve({ w: probe.naturalWidth, h: probe.naturalHeight }) }
          probe.onerror = () => { resolve({ w: 1, h: 1 }) }
          probe.src = dataUrl
        })
        free.h = free.w * size.h / Math.max(1, size.w)
      }
      editor.model.change((writer: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
        if (free !== null) writer.setAttribute('forkFree', formatFree(free), element)
        writer.setAttribute('src', dataUrl, element)
        if (alt !== undefined) writer.setAttribute('alt', alt, element)
        writer.removeAttribute('srcset', element)
        writer.removeAttribute('width', element)
        writer.removeAttribute('height', element)
      })
      editor.editing.view.focus()
      editor.ui.focusTracker.isFocused = true
      setTimeout(() => { (editor.ui.getEditableElement() as HTMLElement | null)?.blur() }, 30)
    }
  }

  // [fork] guarda al salir del campo. Además del «blur» del texto, se guarda cuando el
  // foco sale del editor y de sus barras flotantes: los botones de la barra de imagen
  // (Restablecer, alinear…) se llevan el foco antes de aplicar el cambio, y sin esto
  // ese cambio no llegaba a guardarse.
  function onEditorLeave (editor: InlineEditor, save: () => void): void {
    editor.editing.view.document.on('blur', save)
    // imágenes libres antiguas convertidas al abrir (ver forkImageFree.ts)
    editor.on('forkFreeMigrated', save)
    editor.ui.focusTracker.on('change:isFocused', (_evt: unknown, _name: string, focused: boolean) => { if (!focused) save() })
  }

  function refreshQuestions (qcm: Qcm, qcms: QcmList, name: string): void {
    shownQcm = { qcm, qcms, name }
    const dom = utils.DOM.getById('questions-list')
    if (dom !== null) {
      resetQuestionEditors(dom)
      dom.innerHTML = ''
      const container = utils.DOM.create('div', { class: 'container' })
      questionActions = []
      for (const [index, question] of $currentQuestions.entries()) {
        container.appendChild(displayQuestionEditor(question, index, qcm, qcms, name))
      }
      dom.appendChild(container)
      const divImageInCenter = utils.DOM.create('div', { class: 'has-text-centered pointer btn-add-answer' })
      const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: t('qcm.edition.addQuestion') + ' (Ctrl+Enter)' })
      divImageInCenter.appendChild(imagePlus)
      divImageInCenter.onclick = async () => { await addQuestion(qcm, qcms, container) }
      dom.appendChild(divImageInCenter)
      dom.appendChild(createBasketPasteAtEnd(qcm, qcms, name))
      syncPanel()
      /** setTimeout(() => {
        utils.image.calculateSizeInEm('questions-list')
        utils.image.makeEditable('qm-qcm-editor')
      }, 300) */
      setQuestionFontSize()
      migrateLegacyFreeImages()
    }
  }

  // [fork Primaria] Imágenes libres guardadas con el formato antiguo (en em y
  // ancladas al texto, que cambiaba con el tamaño de letra o el navegador): se pasan
  // a medidas de diapositiva tal como se ven en el editor y se guarda la pregunta.
  function migrateLegacyFreeImages (tries = 0): void {
    void document.fonts.ready.then(() => {
      window.setTimeout(() => {
        let pending = false
        for (const [index, question] of $currentQuestions.entries()) {
          const counts = [question.content, ...question.answers.map(a => a.content)].map(countLegacyFree)
          const total = counts.reduce((a, b) => a + b, 0)
          if (total === 0) continue
          const el = document.getElementById('questionInList' + String(index))
          // con el editor de texto abierto, lo convierte el propio editor
          if (el === null || el.querySelector('.ck-editor__editable') !== null) continue
          const boxes = convertLegacyFreeIn(el, total)
          if (boxes === null) { pending = true; continue }
          let k = counts[0]
          question.content = patchLegacyFree(question.content, boxes.slice(0, k))
          question.answers.forEach((answer, i) => {
            if (counts[i + 1] === 0) return
            answer.content = patchLegacyFree(answer.content, boxes.slice(k, k + counts[i + 1]))
            k += counts[i + 1]
          })
          question.save()
        }
        if (pending && tries < 10) migrateLegacyFreeImages(tries + 1)
      }, 600)
    })
  }
  function displayQuestionEditor (question: Question, index: number, qcm: Qcm, qcms: QcmList, name: string) {
    shownQcm = { qcm, qcms, name }
    const container = utils.DOM.create('article')
    const qcmId = qcms.getQcmIndex(qcm.id)
    let timeOutTextSizer: undefined | number
    let timeOutSaveTimer: undefined | number
    const questionNumero = utils.DOM.create('h2', { class: 'title has-background-grey-light p-2' })
    // [fork] plier/déplier, résumé de la question repliée, avertissements
    container.dataset.index = String(index)
    if (collapsedQuestions.has(question.id)) container.classList.add('is-collapsed')
    container.addEventListener('focusin', () => {
      activeQuestionIndex = index
      document.querySelectorAll('#questions-list article.is-active-question').forEach(el => { el.classList.remove('is-active-question') })
      container.classList.add('is-active-question')
    })
    const buttonCollapse = utils.DOM.createButton({ class: 'button is-small is-white mr-2 fork-collapse-btn', html: '<i class="ri-arrow-down-s-line"></i>' })
    buttonCollapse.title = t('fork.editor.collapseTitle')
    function toggleCollapse (): void {
      const collapsed = container.classList.toggle('is-collapsed')
      if (collapsed) collapsedQuestions.add(question.id)
      else collapsedQuestions.delete(question.id)
      updateSummary()
    }
    buttonCollapse.onclick = toggleCollapse
    questionNumero.appendChild(buttonCollapse)
    // [fork] asa para arrastrar: al empezar, todas las preguntas se pliegan para
    // ver la lista entera; se suelta encima o debajo de otra pregunta
    const dragHandle = document.createElement('span')
    dragHandle.className = 'fork-drag-handle'
    dragHandle.textContent = '⠿'
    dragHandle.title = t('fork.editor.dragTitle')
    dragHandle.draggable = true
    dragHandle.addEventListener('dragstart', event => {
      flushActiveEditor()
      draggingIndex = index
      if (event.dataTransfer !== null) {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('application/x-fork-question', String(index))
        event.dataTransfer.setDragImage(questionNumero, 24, 16)
      }
      // al plegar todas, la pregunta arrastrada se queda donde estaba en pantalla
      const topBefore = container.getBoundingClientRect().top
      setTimeout(() => {
        const list = document.getElementById('questions-list')
        if (list === null) return
        list.classList.add('fork-dragging')
        const delta = container.getBoundingClientRect().top - topBefore
        if (delta !== 0) scrollParentOf(list).scrollTop += delta
        window.addEventListener('dragover', onDragOverWindow, true)
        dragAutoScroll()
      }, 0)
    })
    dragHandle.addEventListener('dragend', endQuestionDrag)
    questionNumero.appendChild(dragHandle)
    container.addEventListener('dragover', event => {
      if (draggingIndex === null) return
      event.preventDefault()
      const rect = container.getBoundingClientRect()
      const after = event.clientY > rect.top + rect.height / 2
      container.classList.toggle('fork-drop-before', !after)
      container.classList.toggle('fork-drop-after', after)
    })
    container.addEventListener('dragleave', event => {
      if (event.relatedTarget instanceof Node && container.contains(event.relatedTarget)) return
      container.classList.remove('fork-drop-before', 'fork-drop-after')
    })
    container.addEventListener('drop', event => {
      if (draggingIndex === null) return
      event.preventDefault()
      const from = draggingIndex
      const insertAt = index + (container.classList.contains('fork-drop-after') ? 1 : 0)
      endQuestionDrag()
      // si la pregunta arrastrada está entre las seleccionadas en el panel, se mueven todas
      const group = panelSelected.length > 1 && panelSelected.includes(from) ? panelSelected : [from]
      moveQuestionsTo(qcm, qcms, name, group, insertAt)
    })
    questionNumero.appendChild(document.createTextNode(t('qcm.edition.questionNumber', { number: index + 1 })))
    const summary = utils.DOM.create('span', { class: 'fork-question-summary' })
    questionNumero.appendChild(summary)
    const warnings = utils.DOM.create('span', { class: 'fork-question-warnings' })
    questionNumero.appendChild(warnings)
    function updateSummary (): void {
      const text = utils.text.extractTextFromTags(question.content).trim()
      summary.textContent = text === '' ? t('fork.editor.emptyQuestion') : text
    }
    function updateWarnings (): void {
      const list: string[] = []
      if (question.answers.length > 0) {
        if (question.answers.length === 1) list.push(t('fork.editor.warning.oneAnswer'))
        if (!question.answers.some(answer => answer.isCorrect)) list.push(t('fork.editor.warning.noCorrect'))
        if (question.answers.some(answer => utils.text.extractTextFromTags(answer.content).trim() === '' && !answer.content.includes('<img'))) list.push(t('fork.editor.warning.emptyAnswer'))
      }
      warnings.innerHTML = ''
      for (const text of list) warnings.appendChild(utils.DOM.create('span', { class: 'fork-warning', text: '⚠ ' + text }))
    }
    updateSummary()
    updateWarnings()
    container.appendChild(questionNumero)
    const buttonDelete = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right', html: '<i class="ri-delete-bin-line"></i>' })
    switchIsQCMColored(qcm.coloredAnswers)
    buttonDelete.onclick = () => {
      if (confirm(t('qcm.edition.confirmDeleteQuestion', { number: index + 1 }))) {
        qcm.removeQuestion(index)
        qcm.save()
        qcms.updateQcm(qcm)
        $currentQuestions?.splice(index, 1)
        refreshQuestions(qcm, qcms, name)
      }
    }
    questionNumero.appendChild(buttonDelete)
    const buttonCancel = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right has-text-danger is-hidden paste-btn', html: '<i class="ri-file-close-line"></i>' })
    buttonCancel.title = t('qcm.edition.cancelCopyTitle')
    buttonCancel.onclick = () => {
      removeCopyCutClasses()
      questionToCopy = 0
      questionToCut = { question: 0, QCMfrom: 0, index: 0 }
    }
    questionNumero.appendChild(buttonCancel)
    const buttonCopy = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right copy-btn', html: '<i class="ri-file-copy-line"></i>' })
    buttonCopy.title = t('qcm.edition.copyQuestionTitle')
    buttonCopy.onclick = () => {
      utils.DOM.addClass('questions-list', 'copy-mode')
      questionContainer.classList.add('copied')
      questionToCopy = question.id
    }
    questionNumero.appendChild(buttonCopy)
    // [fork] duplication en un clic, insérée juste après
    const buttonDuplicate = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right copy-btn', html: '<i class="ri-file-copy-2-line"></i>' })
    buttonDuplicate.title = t('fork.editor.duplicateTitle')
    buttonDuplicate.onclick = async () => { await duplicateQuestion(question, index, qcm, qcms, name) }
    questionNumero.appendChild(buttonDuplicate)
    // [fork] aperçu plein écran façon diapositive
    const buttonPreview = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right copy-btn', html: '<i class="ri-slideshow-3-line"></i>' })
    buttonPreview.title = t('fork.editor.previewTitle')
    buttonPreview.onclick = () => { openPreview(index) }
    questionNumero.appendChild(buttonPreview)
    const buttonCut = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right copy-btn', html: '<i class="ri-scissors-line"></i>' })
    buttonCut.title = t('qcm.edition.cutQuestionTitle')
    buttonCut.onclick = () => {
      utils.DOM.addClass('questions-list', 'copy-mode')
      questionContainer.classList.add('cutted')
      questionToCut = { question: question.id, QCMfrom: qcm.id, index }
    }
    questionNumero.appendChild(buttonCut)
    const buttonBasket = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right copy-btn', html: '<i class="ri-shopping-basket-line"></i>' })
    buttonBasket.title = t('qcm.edition.basket.addTitle')
    buttonBasket.onclick = () => {
      addToBasket(question, questionLabel(question))
    }
    questionNumero.appendChild(buttonBasket)
    questionNumero.appendChild(createBasketPaste(index, qcm, qcms, name))
    const buttonPasteBefore = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right paste-btn is-hidden', html: '<i class="ri-file-upload-line"></i>' })
    buttonPasteBefore.title = t('qcm.edition.pasteBeforeTitle')
    buttonPasteBefore.onclick = async () => {
      if (questionToCopy !== 0) {
        const newQuestionId = Number(await Question.duplicate(questionToCopy))
        if (newQuestionId !== 0) {
          qcm.questionsList.splice(index, 0, newQuestionId)
          const newQuestion = await Question.load(newQuestionId)
          if (newQuestion !== undefined) {
            $currentQuestions?.splice(index, 0, newQuestion)
          }
          qcm.save()
          qcms.updateQcm(qcm)
          refreshQuestions(qcm, qcms, name)
        }
      } else if (questionToCut.question !== 0) {
        // insertion
        qcm.questionsList.splice(index, 0, questionToCut.question)
        qcm.save()
        const thisQuestion = await Question.load(questionToCut.question)
        if (thisQuestion !== undefined) {
          $currentQuestions?.splice(index, 0, thisQuestion)
        }
        qcms.updateQcm(qcm)
        // suppression de l'ancien QCM
        const QCMfrom = await Qcm.load(questionToCut.QCMfrom)
        QCMfrom.questionsList.splice(questionToCut.index, 1)
        QCMfrom.save()
        qcms.updateQcm(QCMfrom)
        refreshQuestions(qcm, qcms, name)
        questionToCut = { question: 0, QCMfrom: 0, index: 0 }
        removeCopyCutClasses()
      }
    }
    questionNumero.appendChild(buttonPasteBefore)
    const buttonPasteAfter = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right paste-btn is-hidden', html: '<i class="ri-file-download-line"></i>' })
    buttonPasteAfter.title = t('qcm.edition.pasteAfterTitle')
    buttonPasteAfter.onclick = async () => {
      if (questionToCopy !== 0) {
        const newQuestionId = Number(await Question.duplicate(questionToCopy))
        if (newQuestionId !== 0) {
          qcm.questionsList.splice(index + 1, 0, newQuestionId)
          qcm.save()
          qcms.updateQcm(qcm)
          const newQuestion = await Question.load(newQuestionId)
          if (newQuestion !== undefined) {
            $currentQuestions?.splice(index + 1, 0, newQuestion)
          }
          refreshQuestions(qcm, qcms, name)
        }
      } else if (questionToCut.question !== 0) {
        // insertion
        qcm.questionsList.splice(index + 1, 0, questionToCut.question)
        qcm.save()
        const thisQuestion = await Question.load(questionToCut.question)
        if (thisQuestion !== undefined) {
          $currentQuestions?.splice(index + 1, 0, thisQuestion)
        }
        qcms.updateQcm(qcm)
        // suppression de l'ancien QCM
        const QCMfrom = await Qcm.load(questionToCut.QCMfrom)
        QCMfrom.questionsList.splice(questionToCut.index, 1)
        QCMfrom.save()
        qcms.updateQcm(QCMfrom)
        refreshQuestions(qcm, qcms, name)
        questionToCut = { question: 0, QCMfrom: 0, index: 0 }
        removeCopyCutClasses()
      }
    }
    function removeCopyCutClasses (): void {
      document.querySelector('#questions-list .copied')?.classList.remove('copied')
      document.querySelector('#questions-list .cutted')?.classList.remove('cutted')
      utils.DOM.removeClass('questions-list', 'copy-mode')
    }
    questionNumero.appendChild(buttonPasteAfter)
    const questionCommands = utils.DOM.create('div', { class: 'question-commands' })
    const questionContainer = utils.DOM.create('div', { class: 'question' + ' ' + question.displayMode, id: 'questionInList' + String(index) })
    if (!isNaN(question.textSize)) questionContainer.style.fontSize = String(question.textSize) + 'em'
    const div = utils.DOM.create('div', { class: 'fork-qtools' })
    /* display mode */
    const divDropDownActions = utils.DOM.create('div', { class: 'dropdown ml-3' })
    div.appendChild(divDropDownActions)
    const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' })
    divDropDownActions.appendChild(divDropDownTrigger)
    const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' })
    buttonDropDownTrigger.setAttribute('aria-haspopup', 'true')
    buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu')
    buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: t('qcm.edition.layout.label') }))
    buttonDropDownTrigger.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })))
    buttonDropDownTrigger.onclick = () => {
      const hisClass = divDropDownActions.classList
      const isActive = hisClass.contains('is-active')
      document.querySelectorAll('#questions-list-container .dropdown.is-active').forEach(el => { el.classList.remove('is-active') })
      if (!isActive) divDropDownActions.classList.add('is-active')
    }
    divDropDownTrigger.appendChild(buttonDropDownTrigger)
    const divDropDownMenu = utils.DOM.create('div', { class: 'dropdown-menu', id: 'questionEdit-' + String(index) })
    divDropDownMenu.setAttribute('role', 'menu')
    divDropDownActions.appendChild(divDropDownMenu)
    const divDropDownContent = utils.DOM.create('div', { class: 'dropdown-content' })
    divDropDownMenu.appendChild(divDropDownContent)
    const buttonDisplayClassic = utils.DOM.createAnchor({ class: 'dropdown-item' })
    const iPrint = utils.DOM.create('i', { class: 'ri-list-check' })
    buttonDisplayClassic.appendChild(iPrint)
    buttonDisplayClassic.appendChild(document.createTextNode(t('qcm.edition.layout.classic')))
    if (question.displayMode === 'classic') buttonDisplayClassic.classList.add('is-active')
    buttonDisplayClassic.onclick = () => {
      divDropDownActions.classList.toggle('is-active')
      unactivDropDownActionsButtons()
      buttonDisplayClassic.classList.add('is-active')
      question.displayMode = 'classic'
      questionContainer.classList.remove('imageAbove', 'imageAside', 'imagesInAnswers', 'answerWithoutContent')
      question.save()
    }
    divDropDownContent.appendChild(buttonDisplayClassic)
    const buttonImage = utils.DOM.createAnchor({ class: 'dropdown-item' })
    buttonImage.appendChild(utils.DOM.create('i', { class: 'ri-image-line' }))
    buttonImage.appendChild(document.createTextNode(t('qcm.edition.layout.imageAbove')))
    if (question.displayMode === 'imageAbove') buttonImage.classList.add('is-active')
    buttonImage.onclick = () => {
      divDropDownActions.classList.toggle('is-active')
      unactivDropDownActionsButtons()
      buttonImage.classList.add('is-active')
      question.displayMode = 'imageAbove'
      questionContainer.classList.remove('imageAside', 'imagesInAnswers', 'answerWithoutContent', 'classic')
      questionContainer.classList.add('imageAbove')
      question.save()
    }
    divDropDownContent.appendChild(buttonImage)
    const buttonImageAside = utils.DOM.createAnchor({ class: 'dropdown-item' })
    buttonImageAside.appendChild(utils.DOM.create('i', { class: 'ri-indent-decrease' }))
    buttonImageAside.appendChild(document.createTextNode(t('qcm.edition.layout.imageAside')))
    if (question.displayMode === 'imageAside') buttonImageAside.classList.add('is-active')
    buttonImageAside.onclick = () => {
      divDropDownActions.classList.toggle('is-active')
      unactivDropDownActionsButtons()
      buttonImageAside.classList.add('is-active')
      question.displayMode = 'imageAside'
      questionContainer.classList.remove('imageAbove', 'imagesInAnswers', 'classic', 'answerWithoutContent')
      questionContainer.classList.add('imageAside')
      question.save()
    }
    divDropDownContent.appendChild(buttonImageAside)
    const buttonImagesInAnswers = utils.DOM.createAnchor({ class: 'dropdown-item' })
    const i2 = utils.DOM.create('i', { class: 'ri-gallery-line' })
    buttonImagesInAnswers.appendChild(i2)
    buttonImagesInAnswers.appendChild(document.createTextNode(t('qcm.edition.layout.imagesInAnswers')))
    if (question.displayMode === 'imagesInAnswers') buttonImagesInAnswers.classList.add('is-active')
    buttonImagesInAnswers.onclick = () => {
      divDropDownActions.classList.toggle('is-active')
      unactivDropDownActionsButtons()
      buttonImagesInAnswers.classList.add('is-active')
      question.displayMode = 'imagesInAnswers'
      questionContainer.classList.remove('imageAbove', 'imageAside', 'answerWithoutContent', 'classic')
      questionContainer.classList.add('imagesInAnswers')
      question.save()
    }
    divDropDownContent.appendChild(buttonImagesInAnswers)
    const buttonAnswerWithoutContent = utils.DOM.createAnchor({ class: 'dropdown-item' })
    buttonAnswerWithoutContent.appendChild(utils.DOM.create('i', { class: 'ri-rectangle-line' }))
    buttonAnswerWithoutContent.appendChild(document.createTextNode(t('qcm.edition.layout.answerWithoutContent')))
    if (question.displayMode === 'answerWithoutContent') buttonAnswerWithoutContent.classList.add('is-active')
    buttonAnswerWithoutContent.onclick = () => {
      divDropDownActions.classList.toggle('is-active')
      unactivDropDownActionsButtons()
      buttonAnswerWithoutContent.classList.add('is-active')
      question.displayMode = 'answerWithoutContent'
      questionContainer.classList.remove('imageAbove', 'imageAside', 'imagesInAnswers', 'classic')
      questionContainer.classList.add('answerWithoutContent')
      question.save()
    }
    function unactivDropDownActionsButtons (): void {
      [buttonAnswerWithoutContent, buttonDisplayClassic, buttonImage, buttonImageAside, buttonImagesInAnswers].forEach(el => { el.classList.remove('is-active') })
    }
    divDropDownContent.appendChild(buttonAnswerWithoutContent)
    div.appendChild(divDropDownActions)
    /* shuffle mode */
    const shuffleModeQuestion = utils.DOM.createSwitchButton('shuffleModeQuestion' + String(index))
    if (question.shuffleMode) shuffleModeQuestion.checked = true
    shuffleModeQuestion.title = t('qcm.edition.question.shuffleTitle')
    shuffleModeQuestion.onclick = () => {
      question.shuffleMode = shuffleModeQuestion.checked
      question.save()
    }
    div.appendChild(shuffleModeQuestion)
    div.appendChild(utils.DOM.createSwitchLabelButton('shuffleModeQuestion' + String(index), t('qcm.edition.question.shuffleLabel')))
    /* answer mode */
    const multipleAnswerModeQuestion = utils.DOM.createSwitchButton('multipleAnswerModeQuestion' + String(index), 'is-info')
    if (question.multipleAnswerMode) multipleAnswerModeQuestion.checked = true
    multipleAnswerModeQuestion.onclick = () => { question.multipleAnswerMode = multipleAnswerModeQuestion.checked; qcm.save() }
    div.appendChild(multipleAnswerModeQuestion)
    div.appendChild(utils.DOM.createSwitchLabelButton('multipleAnswerModeQuestion' + String(index), t('qcm.edition.question.multipleAnswerLabel')))
    /* chronometer mode — [fork] campo compacto y legible: ⏱ [ 30 ] s */
    const divQuestionTimer = utils.DOM.create('label', { class: 'fork-duration' })
    divQuestionTimer.title = t('qcm.edition.question.durationUnlimited')
    divQuestionTimer.appendChild(utils.DOM.create('i', { class: 'ri-timer-line' }))
    const questionTimer = utils.DOM.createInput({ type: 'number', value: String(question.duration), class: 'fork-duration-input' })
    questionTimer.classList.add('fork-duration-input')
    questionTimer.setAttribute('aria-label', t('fork.editor.duration'))
    divQuestionTimer.appendChild(questionTimer)
    const questionTimerUnit = utils.DOM.create('span', { class: 'fork-duration-unit' })
    divQuestionTimer.appendChild(questionTimerUnit)
    questionTimer.min = '0'
    questionTimer.max = '360'
    const refreshTimerLook = (): void => {
      divQuestionTimer.classList.toggle('is-off', question.duration === 0)
      questionTimerUnit.textContent = question.duration === 0 ? '∞' : 's'
    }
    refreshTimerLook()
    const timeOutSaveTime = 800
    questionTimer.oninput = () => {
      question.duration = Math.max(0, Math.min(360, Number(questionTimer.value) || 0))
      question.timedMode = question.duration !== 0
      refreshTimerLook()
      if (timeOutSaveTimer !== undefined) clearTimeout(timeOutSaveTimer)
      timeOutSaveTimer = setTimeout(() => {
        timeOutSaveTimer = undefined
        question.save()
      }, timeOutSaveTime)
    }
    div.appendChild(divQuestionTimer)
    /* zoom buttons */
    const zoomIn = utils.DOM.createButton({ class: 'button is-white px-1', html: '<i class="ri-zoom-in-line is-size-5"></i>' })
    const timeOutSaveSize = 2500
    zoomIn.onclick = () => {
      question.zoomIn()
      questionContainer.style.fontSize = String(question.textSize) + 'em'
      if (timeOutTextSizer !== undefined) {
        timeOutTextSizer = undefined
      }
      timeOutTextSizer = setTimeout(() => {
        question.save()
      }, timeOutSaveSize)
    }
    const zoom1 = utils.DOM.createButton({ text: '1:1', class: 'button is-white px-1' })
    zoom1.onclick = () => {
      question.textSize = 1
      questionContainer.style.fontSize = '1em'
      if (timeOutTextSizer !== undefined) {
        timeOutTextSizer = undefined
      }
      timeOutTextSizer = setTimeout(() => {
        question.save()
      }, timeOutSaveSize)
    }
    const zoomOut = utils.DOM.createButton({ class: 'button is-white px-1', html: '<i class="ri-zoom-out-line is-size-5"></i>' })
    zoomOut.onclick = () => {
      question.zoomOut()
      questionContainer.style.fontSize = String(question.textSize) + 'em'
      if (timeOutTextSizer !== undefined) {
        timeOutTextSizer = undefined
      }
      timeOutTextSizer = setTimeout(() => {
        question.save()
      }, timeOutSaveSize)
    }
    div.appendChild(zoomOut)
    div.appendChild(zoom1)
    div.appendChild(zoomIn)
    // [fork] insérer une image dans l'énoncé (réduite automatiquement)
    const buttonImageInsert = utils.DOM.createButton({ class: 'button is-white px-2', html: '<i class="ri-image-add-line is-size-5"></i>' })
    buttonImageInsert.title = t('fork.editor.insertImage')
    // [fork] la imagen elegida se puede recortar y colocar en el enunciado o en una respuesta
    let lastEditable: HTMLElement | null = null
    container.addEventListener('focusin', event => {
      const editable = event.target instanceof Element ? event.target.closest('.ck-editor__editable') : null
      if (editable instanceof HTMLElement) {
        lastEditable = editable
        addToolbarExtras(editable, container)
      }
    })
    buttonImageInsert.onclick = async () => {
      const file = await pickImageFile()
      if (file !== null) openImageTool(container, 'crop', file, lastEditable)
    }
    div.appendChild(buttonImageInsert)
    const buttonFigure = utils.DOM.createButton({ class: 'button is-white px-2 fork-figure-btn', html: '<i class="ri-pie-chart-2-line is-size-5"></i>' })
    buttonFigure.title = t('fork.figure.buttonTitle')
    buttonFigure.onclick = () => { openImageTool(container, 'figure', null, lastEditable) }
    div.appendChild(buttonFigure)
    /* div inclusion */
    const divDropDownMoveActions = utils.DOM.create('div', { class: 'dropdown ml-3 is-float-right' })
    div.appendChild(divDropDownMoveActions)
    const divDropDownTrigger2 = utils.DOM.create('div', { class: 'dropdown-trigger' })
    divDropDownMoveActions.appendChild(divDropDownTrigger2)
    const buttonDropDownTrigger2 = utils.DOM.createButton({ class: 'button' })
    buttonDropDownTrigger2.setAttribute('aria-haspopup', 'true')
    buttonDropDownTrigger2.setAttribute('aria-controls', 'dropdown-menu')
    buttonDropDownTrigger2.appendChild(utils.DOM.create('span', { text: t('qcm.edition.move.label') }))
    buttonDropDownTrigger2.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })))
    buttonDropDownTrigger2.onclick = () => {
      const hisClass = divDropDownMoveActions.classList
      const isActive = hisClass.contains('is-active')
      document.querySelectorAll('#questions-list-container .dropdown.is-active').forEach(el => { el.classList.remove('is-active') })
      if (!isActive) divDropDownMoveActions.classList.add('is-active')
    }
    divDropDownTrigger2.appendChild(buttonDropDownTrigger2)
    const divDropDownMenu2 = utils.DOM.create('div', { class: 'dropdown-menu', id: 'questionMove-' + String(index) })
    divDropDownMenu2.setAttribute('role', 'menu')
    divDropDownMoveActions.appendChild(divDropDownMenu2)
    const divDropDownContent2 = utils.DOM.create('div', { class: 'dropdown-content' })
    divDropDownMenu2.appendChild(divDropDownContent2)
    const questionId = index
    function moveUp (): void {
      if (index === 0) return
      qcm.moveQuestionUp(questionId)
      qcm.save()
      if (index === 1 && qcmId !== undefined) {
        qcms.list[qcmId][2] = qcm.questionsList[0]
      }
      const thisQuestion = $currentQuestions[index]
      $currentQuestions.splice(index, 1)
      $currentQuestions.splice(index - 1, 0, thisQuestion)
      refreshQuestions(qcm, qcms, name)
      scrollToQuestion(index - 1)
    }
    function moveDown (): void {
      if (index >= qcm.questionsList.length - 1) return
      qcm.moveQuestionDown(questionId)
      qcm.save()
      if (index === 0 && qcmId !== undefined) {
        qcms.list[qcmId][2] = qcm.questionsList[0]
      }
      const thisQuestion = $currentQuestions[index]
      $currentQuestions.splice(index, 1)
      $currentQuestions.splice(index + 1, 0, thisQuestion)
      refreshQuestions(qcm, qcms, name)
      scrollToQuestion(index + 1)
    }
    if (index > 0) {
      const buttonMoveToTop = utils.DOM.createAnchor({ class: 'dropdown-item' })
      const itop = utils.DOM.create('i', { class: 'ri-skip-up-line' })
      buttonMoveToTop.appendChild(itop)
      buttonMoveToTop.appendChild(document.createTextNode(t('qcm.edition.move.toTop')))
      buttonMoveToTop.onclick = () => {
        qcm.moveQuestionOnTop(questionId)
        qcm.save()
        if (qcmId !== undefined) {
          qcms.list[qcmId][2] = qcm.questionsList[0]
          // qcms.save()
        }
        const thisQuestion = $currentQuestions[index]
        $currentQuestions.splice(index, 1)
        $currentQuestions.splice(0, 0, thisQuestion)
        refreshQuestions(qcm, qcms, name)
      }
      divDropDownContent2.appendChild(buttonMoveToTop)
      const buttonMoveUp = utils.DOM.createAnchor({ class: 'dropdown-item' })
      const iup = utils.DOM.create('i', { class: 'ri-arrow-up-s-line' })
      buttonMoveUp.appendChild(iup)
      buttonMoveUp.appendChild(document.createTextNode(t('qcm.edition.move.up')))
      buttonMoveUp.onclick = moveUp
      divDropDownContent2.appendChild(buttonMoveUp)
    }
    if (index < qcm.questionsList.length - 1) {
      const buttonMoveDown = utils.DOM.createAnchor({ class: 'dropdown-item' })
      const idown = utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })
      buttonMoveDown.appendChild(idown)
      buttonMoveDown.appendChild(document.createTextNode(t('qcm.edition.move.down')))
      buttonMoveDown.onclick = moveDown
      divDropDownContent2.appendChild(buttonMoveDown)
      const buttonMoveToBottom = utils.DOM.createAnchor({ class: 'dropdown-item' })
      const ibottom = utils.DOM.create('i', { class: 'ri-skip-down-line' })
      buttonMoveToBottom.appendChild(ibottom)
      buttonMoveToBottom.appendChild(document.createTextNode(t('qcm.edition.move.toBottom')))
      buttonMoveToBottom.onclick = () => {
        qcm.moveQuestionToBottom(questionId)
        qcm.save()
        if (index === 0 && qcmId !== undefined) {
          qcms.list[qcmId][2] = qcm.questionsList[0]
          // qcms.save()
        }
        const thisQuestion = $currentQuestions[index]
        $currentQuestions.splice(index, 1)
        $currentQuestions.push(thisQuestion)
        refreshQuestions(qcm, qcms, name)
      }
      divDropDownContent2.appendChild(buttonMoveToBottom)
    }
    questionCommands.appendChild(div)
    const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type })
    const $divHeader = utils.DOM.create('div')
    questionHeader.appendChild($divHeader)
    $divHeader.innerHTML = question.content
    let headerEditor: InlineEditor | undefined
    const ensureHeaderEditor = lazyEditor($divHeader, async () => await inlineEditor.create($divHeader, forkEditorConfig(inlineEditor)).then(
      (editor: InlineEditor) => {
        $inlineEditors.push(editor)
        headerEditor = editor
        onEditorLeave(editor, () => {
          if (question.content !== editor.getData()) {
            question.content = editor.getData()
            question.save()
          }
        })
        return editor
      }
    ).catch((error: unknown) => { console.error('Pb création éditeur', error); return undefined }))
    const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type + ' is-relative' }) as HTMLOListElement
    const addAnswerButton = utils.DOM.create('div', { class: 'has-text-centered pointer is-hidden btn-add-answer', title: t('qcm.edition.addAnswer') })
    addAnswerButton.innerHTML = '<i class="ri-play-list-add-line"></i>'
    addAnswerButton.onclick = () => {
      const answerDestroy = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-destroy' })
      answerDestroy.innerHTML = '<i class="ri-delete-bin-6-line"></i>'
      answerDestroy.onclick = () => {
        const list = [...Array.from(answersContainer.children)]
        const indexOfAnswer = question.answers.indexOf(newAnswer)
        if (indexOfAnswer === -1) return
        question.removeAnswer(indexOfAnswer)
        answersContainer.removeChild(answerContent)
        answersList.splice(indexOfAnswer, 1)
        question.save()
        if (list.length === 4) {
          addAnswerButton.classList.remove('is-hidden')
        }
      }
      const newAnswer = question.addAnwser('')
      answersList.push(newAnswer)
      const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
      const $divAnswerContent = utils.DOM.create('div')
      answerContent.appendChild($divAnswerContent)
      $divAnswerContent.innerHTML = newAnswer.content
      const answerIsGood = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-is-good' })
      answerIsGood.innerHTML = '<i class="ri-checkbox-line"></i>'
      answerIsGood.onclick = () => {
        if (!question.multipleAnswerMode) {
          for (const localanswer of question.answers) {
            if (localanswer !== newAnswer) {
              localanswer.isCorrect = false
            }
          }
          document.querySelectorAll('#questionInList' + String(index) + ' li.answer').forEach(el => { el.classList.remove('is-correct') })
        }
        newAnswer.isCorrect = !newAnswer.isCorrect
        if (newAnswer.isCorrect) answerContent.classList.add('is-correct')
        else answerContent.classList.remove('is-correct')
        question.save()
      }
      inlineEditor.create($divAnswerContent, forkEditorConfig(inlineEditor)).then(
        (editor: InlineEditor) => {
          $inlineEditors.push(editor)
          onEditorLeave(editor, () => {
            if (newAnswer.content !== editor.getData()) {
              newAnswer.content = editor.getData()
              question.save()
            }
          })
        })
        .catch((error: unknown) => { console.error('Problème initialisation éditeur.', error) })
      answersContainer.appendChild(answerContent)
      answerContent.appendChild(answerIsGood)
      answerContent.appendChild(answerDestroy)
      if (answersList.length < 4) {
        addAnswerButton.classList.remove('is-hidden')
      } else {
        addAnswerButton.classList.add('is-hidden')
      }
    }
    const answersList = [...question.answers]
    if (answersList.length < 4) {
      addAnswerButton.classList.remove('is-hidden')
    }
    for (const answer of answersList) {
      const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
      const $divAnswerContent = utils.DOM.create('div')
      answerContent.appendChild($divAnswerContent)
      $divAnswerContent.innerHTML = answer.content
      const answerDestroy = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-destroy' })
      answerDestroy.innerHTML = '<i class="ri-delete-bin-6-line"></i>'
      answerDestroy.onclick = () => {
        const list = [...Array.from(answersContainer.children)]
        // [fork] l'index DOM était divisé par 3 : supprimer B, C ou D n'était
        // jamais enregistré (index fractionnaire ignoré par removeAnswer).
        const indexOfAnswer = question.answers.indexOf(answer)
        if (indexOfAnswer === -1) return
        question.removeAnswer(indexOfAnswer)
        answersContainer.removeChild(answerContent)
        answersList.splice(indexOfAnswer, 1)
        question.save()
        if (list.length === 4) {
          addAnswerButton.classList.remove('is-hidden')
        }
      }
      const answerIsGood = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-is-good' })
      answerIsGood.innerHTML = '<i class="ri-checkbox-line"></i>'
      answerIsGood.onclick = () => {
        if (!question.multipleAnswerMode) {
          for (const localanswer of question.answers) {
            if (localanswer !== answer) {
              localanswer.isCorrect = false
            }
          }
          document.querySelectorAll('#questionInList' + String(index) + ' li.answer').forEach(el => { el.classList.remove('is-correct') })
        }
        answer.isCorrect = !answer.isCorrect
        if (answer.isCorrect) answerContent.classList.add('is-correct')
        else answerContent.classList.remove('is-correct')
        question.save()
      }
      if (answer.isCorrect) { answerContent.classList.add('is-correct') }
      lazyEditor($divAnswerContent, async () => await inlineEditor.create($divAnswerContent, forkEditorConfig(inlineEditor)).then(
        (editor: InlineEditor) => {
          $inlineEditors.push(editor)
          onEditorLeave(editor, () => {
            const textToSave = editor.getData()
            if (answer.content !== textToSave) {
              answer.content = textToSave
              question.save()
            }
          })
          return editor
        })
        .catch((error: unknown) => { console.error('Problème initialisation éditeur.', error); return undefined }))
      answersContainer.appendChild(answerContent)
      answerContent.appendChild(answerIsGood)
      answerContent.appendChild(answerDestroy)
    }
    questionContainer.appendChild(questionHeader)
    questionContainer.appendChild(answersContainer)
    questionContainer.appendChild(addAnswerButton)
    container.appendChild(questionCommands)
    container.appendChild(questionContainer)
    // [fork] avertissements et résumé recalculés après chaque modification
    // (les sauvegardes CKEditor ont lieu au blur, d'où le léger délai)
    const refreshIndicators = (): void => { setTimeout(() => { updateWarnings(); updateSummary(); syncPanel() }, 80) }
    container.addEventListener('click', refreshIndicators)
    container.addEventListener('focusout', refreshIndicators)
    questionActions[index] = {
      duplicate: async () => { await duplicateQuestion(question, index, qcm, qcms, name) },
      moveUp,
      moveDown,
      toggleCorrect: (answerIndex: number) => {
        const button = answersContainer.querySelectorAll('li.answer')[answerIndex]?.querySelector('.answer-is-good')
        if (button instanceof HTMLElement) button.click()
      },
      toggleCollapse,
      focus: () => {
        if (container.classList.contains('is-collapsed')) toggleCollapse()
        void ensureHeaderEditor().then(editor => {
          editor?.editing.view.focus()
          // sélectionne le texte provisoire pour pouvoir taper directement par-dessus
          try { editor?.execute('selectAll') } catch { /* commande absente du build */ }
        })
      }
    }
    return container
  }

  function questionLabel (question: Question): string {
    const text = utils.text.extractTextFromTags(question.content).replace(/\s+/g, ' ').trim()
    return text.length > 60 ? text.slice(0, 57) + '…' : text
  }

  function basketOptionText (item: BasketItem, rank: number): string {
    return String(rank + 1) + (item.label !== '' ? ' – ' + item.label : '')
  }

  function fillBasketSelect (select: HTMLSelectElement, items: BasketItem[]): void {
    const previous = select.value
    select.innerHTML = ''
    for (const [rank, item] of items.entries()) {
      select.appendChild(new Option(basketOptionText(item, rank), item.key))
    }
    if (items.some(item => item.key === previous)) select.value = previous
  }

  function updateBasketControls (items: BasketItem[]): void {
    if (typeof document === 'undefined') return
    document.querySelectorAll<HTMLSelectElement>('#questions-list .basket-paste select').forEach(select => { fillBasketSelect(select, items) })
  }

  /** Liste de choix + insérer avant/après : colle un élément du panier sous forme de nouvelle question en base. */
  function createBasketPaste (index: number, qcm: Qcm, qcms: QcmList, name: string): HTMLElement {
    const group = utils.DOM.create('span', { class: 'basket-paste ml-4 is-pulled-right' })
    const selectWrapper = utils.DOM.create('span', { class: 'select' })
    const select = document.createElement('select')
    select.title = t('qcm.edition.basket.chooseTitle')
    fillBasketSelect(select, $questionBasket)
    selectWrapper.appendChild(select)
    const buttonBefore = utils.DOM.createButton({ class: 'button', html: '<i class="ri-insert-row-top"></i>' })
    buttonBefore.title = t('qcm.edition.basket.insertBeforeTitle')
    buttonBefore.onclick = async () => { await pasteFromBasket(select.value, index, qcm, qcms, name) }
    const buttonAfter = utils.DOM.createButton({ class: 'button', html: '<i class="ri-insert-row-bottom"></i>' })
    buttonAfter.title = t('qcm.edition.basket.insertAfterTitle')
    buttonAfter.onclick = async () => { await pasteFromBasket(select.value, index + 1, qcm, qcms, name) }
    group.appendChild(selectWrapper)
    group.appendChild(buttonBefore)
    group.appendChild(buttonAfter)
    return group
  }

  /** Variante en fin de liste : seul point d'insertion d'un QCM sans question. */
  function createBasketPasteAtEnd (qcm: Qcm, qcms: QcmList, name: string): HTMLElement {
    const wrapper = utils.DOM.create('div', { class: 'basket-paste-end has-text-centered mt-3' })
    const group = utils.DOM.create('span', { class: 'basket-paste' })
    const selectWrapper = utils.DOM.create('span', { class: 'select' })
    const select = document.createElement('select')
    select.title = t('qcm.edition.basket.chooseTitle')
    fillBasketSelect(select, $questionBasket)
    selectWrapper.appendChild(select)
    const buttonInsert = utils.DOM.createButton({ class: 'button is-link is-light', html: '<i class="ri-shopping-basket-line mr-2"></i>' })
    buttonInsert.appendChild(document.createTextNode(t('qcm.edition.basket.insertAtEnd')))
    buttonInsert.onclick = async () => { await pasteFromBasket(select.value, qcm.questionsList.length, qcm, qcms, name) }
    group.appendChild(selectWrapper)
    group.appendChild(buttonInsert)
    wrapper.appendChild(group)
    return wrapper
  }

  async function pasteFromBasket (key: string, position: number, qcm: Qcm, qcms: QcmList, name: string): Promise<void> {
    const item = getBasketItem(key)
    if (item === undefined) return
    const newQuestion = await Question.createFromData(item.data)
    qcm.questionsList.splice(position, 0, newQuestion.id)
    $currentQuestions?.splice(position, 0, newQuestion)
    await qcm.save()
    qcms.updateQcm(qcm)
    refreshQuestions(qcm, qcms, name)
  }

  function updateQCMColors () {
    if ($currentQcm === undefined) return
    for (let i = 1; i < 5; i++) {
      const colorInput = utils.DOM.getById('defaultColorEditor' + String(i)) as HTMLInputElement
      if ($currentQcm?.colors[i - 1] !== undefined && $currentQcm?.colors[i - 1] !== '') colorInput.value = $currentQcm?.colors[i - 1] ?? ''
      else colorInput.value = $config.defaultColors[i - 1]
    }
    setStyleSheetColor()
  }

  function switchIsQCMColored (isColored: boolean) {
    if ($currentQcm === undefined) return
    isQCMColored = isColored
    if (isColored) {
      document.querySelectorAll('#questions-list').forEach(element => { element.classList.add('colored') })
      $currentQcm.coloredAnswers = true
      $currentQcm.save()
    } else {
      document.querySelectorAll('#questions-list').forEach(element => { element.classList.remove('colored') })
      $currentQcm.coloredAnswers = false
      $currentQcm.save()
    }
  }
</script>

{#key $currentLocale}
<div id="qm-qcm-editor" class="tab is-flex" class:fork-editor-dark={$config.forkEditorDark || $config.forkDark}>
  <div class="p-3 is-flex-grow-1">
    <div class="p-3" id="questions-list-container">
      <div id="qcm-name-commands">
        <button class="button is-danger" on:click={() => QCMDelete($qcms)}><i class="ri-delete-bin-line"></i></button>
      </div>
      <div class="qcm-title-row">
        <button class="button" on:click={(mouseEvent) => { saveQcmName(); goToView(mouseEvent, 'qcm') }}>
          <i class="ri-arrow-left-line mr-2"></i>{t('qcm.edition.backToList')}
        </button>
        <h4 id="question-list-name" class="title p-3 mb-0">{t('qcm.edition.selectQcmPlaceholder')}</h4>
      </div>
      {#if $questionBasket.length > 0}
        <div id="question-basket" class="box p-2 mb-3">
          <span class="icon" title={t('qcm.edition.basket.label')}><i class="ri-shopping-basket-line"></i></span>
          <span class="basket-label">{t('qcm.edition.basket.label')}</span>
          {#each $questionBasket as item, rank (item.key)}
            <span class="basket-tile" title={item.label}>
              {rank + 1}
              <button class="delete is-small" title={t('qcm.edition.basket.removeTitle')} on:click={() => { removeFromBasket(item.key) }}></button>
            </span>
          {/each}
          <button class="button is-small is-danger is-light ml-auto" on:click={emptyBasket}>
            <i class="ri-delete-bin-line mr-1"></i>{t('qcm.edition.basket.empty')}
          </button>
        </div>
      {/if}
      <div id="questions-list-general-commands">
        <input
          id="switchShowCorrectAnswers"
          type="checkbox"
          name="switchShowCorrectAnswers"
          class="switch is-rounded"
          on:click={() => utils.DOM.toggleClass('questions-list', 'showCorrectAnswers')}
        >
        <label for="switchShowCorrectAnswers">{t('qcm.edition.showCorrectAnswers')}</label>
        <input
          id="switchIsQCMColored"
          type="checkbox"
          name="switchIsQCMColored"
          class="switch is-rounded is-info"
          checked={isQCMColored}
          on:change={(e) => {
            if (e.target instanceof HTMLInputElement) {
              switchIsQCMColored(e.target.checked)
            }
          }}
        >
        <label for="switchIsQCMColored">{t('qcm.edition.coloredAnswers')}</label>
        <!-- [fork] plier/déplier toutes les questions, aide des raccourcis -->
        <span class="fork-editor-tools">
          <button class="button is-small" on:click={() => { setAllCollapsed(true) }}><i class="ri-contract-up-down-line mr-1"></i>{t('fork.editor.collapseAll')}</button>
          <button class="button is-small" on:click={() => { setAllCollapsed(false) }}><i class="ri-expand-up-down-line mr-1"></i>{t('fork.editor.expandAll')}</button>
          <button class="button is-small" class:is-info={showShortcutsHelp} on:click={() => { showShortcutsHelp = !showShortcutsHelp }}><i class="ri-keyboard-line mr-1"></i>{t('fork.editor.shortcuts.button')}</button>
          <!-- [fork] el editor muestra las preguntas con el mismo estilo que la presentación -->
          <span class="fork-slide-style" title={t('fork.editor.slideStyleHint')}>
            <i class="ri-palette-line"></i>
            <label for="forkSlideStyle">{t('fork.editor.slideStyle')}:</label>
            <span class="select is-small">
              <select id="forkSlideStyle" bind:value={$config.forkSlideTheme} on:change={() => { saveSettings() }}>
                <option value="primaria">{t('fork.editor.style.primaria')}</option>
                <option value="classic">{t('fork.editor.style.classic')}</option>
              </select>
            </span>
            <button class="button is-small" class:is-dark={$config.forkSlideDark} on:click={() => { $config.forkSlideDark = !$config.forkSlideDark; saveSettings() }}><i class="ri-slideshow-3-line mr-1"></i>{t('fork.editor.slideDark')}</button>
          </span>
          <button class="button is-small" class:is-dark={$config.forkEditorDark} on:click={() => { $config.forkEditorDark = !$config.forkEditorDark; saveSettings() }}><i class="{$config.forkEditorDark ? 'ri-sun-line' : 'ri-moon-line'} mr-1"></i>{t('fork.editor.darkMode')}</button>
          <button class="button is-small" class:is-warning={showBulk} on:click={() => { showBulk = !showBulk }}><i class="ri-check-double-line mr-1"></i>{t('fork.bulk.button')}</button>
          <button class="button is-small fork-ai-append-btn" on:click={openAiAppend}><i class="ri-sparkling-line mr-1"></i>{t('fork.editor.aiAppend')}</button>
        </span>
        {#if showBulk}
          <div class="fork-bulk box">
            <strong>{t('fork.bulk.title')}</strong>
            <span class="fork-bulk-hint">{t('fork.bulk.hint')}</span>
            <div class="fork-bulk-grid">
              <label for="fork-bulk-duration"><i class="ri-timer-line"></i> {t('fork.editor.duration')}</label>
              <span><input id="fork-bulk-duration" class="input is-small" type="number" min="0" max="360" bind:value={bulkDuration}> s <small>(0 = ∞)</small></span>
              <button class="button is-small is-warning" on:click={() => applyToAll('duration')}>{bulkDone === 'duration' ? '✓ ' + t('fork.bulk.done') : t('fork.bulk.apply')}</button>

              <label for="fork-bulk-size"><i class="ri-zoom-in-line"></i> {t('fork.bulk.textSize')}</label>
              <span><input id="fork-bulk-size" type="range" min="50" max="200" step="5" bind:value={bulkTextSize}> {bulkTextSize} %</span>
              <button class="button is-small is-warning" on:click={() => applyToAll('textSize')}>{bulkDone === 'textSize' ? '✓ ' + t('fork.bulk.done') : t('fork.bulk.apply')}</button>

              <label for="fork-bulk-layout"><i class="ri-layout-grid-line"></i> {t('fork.bulk.layout')}</label>
              <span class="select is-small"><select id="fork-bulk-layout" bind:value={bulkLayout}>
                <option value="classic">{t('qcm.edition.layout.classic')}</option>
                <option value="imageAbove">{t('qcm.edition.layout.imageAbove')}</option>
                <option value="imageAside">{t('qcm.edition.layout.imageAside')}</option>
                <option value="imagesInAnswers">{t('qcm.edition.layout.imagesInAnswers')}</option>
                <option value="answerWithoutContent">{t('qcm.edition.layout.answerWithoutContent')}</option>
              </select></span>
              <button class="button is-small is-warning" on:click={() => applyToAll('layout')}>{bulkDone === 'layout' ? '✓ ' + t('fork.bulk.done') : t('fork.bulk.apply')}</button>

              <label for="fork-bulk-shuffle"><i class="ri-shapes-line"></i> {t('fork.bulk.shuffle')}</label>
              <span class="select is-small"><select id="fork-bulk-shuffle" bind:value={bulkShuffle}>
                <option value="yes">{t('fork.bulk.yes')}</option>
                <option value="no">{t('fork.bulk.no')}</option>
              </select></span>
              <button class="button is-small is-warning" on:click={() => applyToAll('shuffle')}>{bulkDone === 'shuffle' ? '✓ ' + t('fork.bulk.done') : t('fork.bulk.apply')}</button>
            </div>
          </div>
        {/if}
        {#if showShortcutsHelp}
          <div class="box p-3 my-2 fork-shortcuts-help">
            <strong>{t('fork.editor.shortcuts.title')}</strong>
            <ul>
              <li><kbd>Ctrl</kbd>+<kbd>Enter</kbd> — {t('fork.editor.shortcuts.newQuestion')}</li>
              <li><kbd>Ctrl</kbd>+<kbd>D</kbd> — {t('fork.editor.shortcuts.duplicate')}</li>
              <li><kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>Alt</kbd>+<kbd>↓</kbd> — {t('fork.editor.shortcuts.move')}</li>
              <li><kbd>Alt</kbd>+<kbd>1</kbd>…<kbd>4</kbd> — {t('fork.editor.shortcuts.correct')}</li>
              <li><kbd>Alt</kbd>+<kbd>C</kbd> — {t('fork.editor.shortcuts.collapse')}</li>
              <li>{t('fork.editor.shortcuts.formula')}</li>
              <li><kbd>Alt</kbd>+<kbd>P</kbd> — {t('fork.editor.shortcuts.preview')} (<kbd>←</kbd> <kbd>→</kbd>, <kbd>Espacio</kbd>, <kbd>Esc</kbd>)</li>
            </ul>
          </div>
        {/if}
        <div class="{isQCMColored ? 'is-inline-block' : 'is-hidden'}">
          <div class="field is-horizontal" id="defaultColorsEditor">
            <button class="button" id="defaultColorEditor0">{t('qcm.edition.defaultColor')}
              <span id="editorConfigColor1">A</span>
              <span id="editorConfigColor2">B</span>
              <span id="editorConfigColor3">C</span>
              <span id="editorConfigColor4">D</span>
            </button>
            <label for="defaultColorEditor1" class="field-label">A</label>
            <input type="color" id="defaultColorEditor1" class="input is-link" value="#a8f9f9">
            <label for="defaultColorEditor2" class="field-label">B</label>
            <input type="color" id="defaultColorEditor2" class="input is-link" value="#f9b7d8">
            <label for="defaultColorEditor3" class="field-label">C</label>
            <input type="color" id="defaultColorEditor3" class="input is-link" value="#c5bcf8">
            <label for="defaultColorEditor4" class="field-label">D</label>
            <input type="color" id="defaultColorEditor4" class="input is-link" value="#f8f596">
          </div>
        </div>
      </div>
      <div
        id="questions-list"
        class:has-basket={$questionBasket.length > 0}
        class:fork-theme-primaria={$config.forkSlideTheme === 'primaria'}
        class:fork-shapes={$config.forkSlideTheme === 'primaria' && $config.forkSlideShapes}
        class:fork-slide-dark={$config.forkSlideDark}
      >
        <div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold is-flex">
          <div class="is-flex is-justify-content-center is-flex-direction-column mx-4"><i
              class="ri-arrow-left-s-line"></i></div>
          <!-- eslint-disable-next-line svelte/no-at-html-tags -->
          <div>{@html t('qcm.edition.selectPrompt')}</div>
        </div>
      </div>
    </div>
  </div>
  {#if panelQuestions.length > 0}
    <ForkSlidePanel
      questions={panelQuestions}
      active={panelActive}
      colored={isQCMColored}
      version={panelVersion}
      bind:selected={panelSelected}
      bind:open={panelOpen}
      on:goto={(e) => { scrollToQuestion(e.detail) }}
      on:move={(e) => { moveSelectedFromPanel(e.detail.indices, e.detail.to) }}
    />
  {/if}
</div>
{#if aiAppend !== null}
  <ForkAiCreator existing={aiAppend} on:close={() => { aiAppend = null }} on:create={(e) => { void appendFromAi(e.detail.parsed) }} />
{/if}
{#if imageTool !== null}
  <ForkImageTools mode={imageTool.mode} file={imageTool.file} targets={imageTool.targets} targetIndex={imageTool.targetIndex} replace={imageTool.replace ?? null} initial={imageTool.initial ?? null} on:close={() => { imageTool = null }} />
{/if}
{#if previewIndex !== null}
  <QuestionPreview questions={$currentQuestions} index={previewIndex} colored={isQCMColored} on:close={() => { previewIndex = null }} />
{/if}
{/key}

<style>
  /* Reprise de l'ancien public/css/qcmcam.css. :global() obligatoire : la liste
     de questions et ses boutons sont fabriqués en JS (utils.DOM.create) dans ce
     fichier et par services/qcm.ts, donc invisibles du compilateur Svelte. */
  :global(.is-vertical-aligned) {
    vertical-align: middle;
  }

  :global(#qcm-name-commands) {
    float: right;
    padding-top: 0.75rem;
  }

  :global(.qcm-title-row) {
    display: flex;
    align-items: center;
    gap: 0.5em;
  }

  :global(#defaultColorsEditor input) {
    width: 3em;
  }

  :global(#defaultColorsEditor label) {
    margin-left: 0.5em;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  :global(#defaultColorEditor0 span) {
    width: 1em;
    height: 100%;
  }

  /* boutons de suppression et coche bonne réponse */
  :global(.absolute-left) {
    position: absolute;
    left: -1em;
    z-index: 10;
  }

  :global(.answer-destroy) {
    color: rgb(167, 167, 167);
    transform: translateY(-70%);
  }

  :global(.answer-is-good) {
    color: rgb(167, 167, 167);
    transform: translateY(-130%);
  }

  :global(.classic .answer-destroy),
  :global(.imageAbove .answer-destroy) {
    transform: translateY(30%);
  }

  :global(.classic .answer-is-good),
  :global(.imageAbove .answer-is-good) {
    transform: translateY(-30%);
  }

  :global(.imageAbove .absolute-left),
  :global(.imagesInAnswers .absolute-left) {
    left: 0;
  }

  :global(#questions-list .is-correct .answer-is-good) {
    color: rgb(5, 192, 5);
  }

  :global(#questions-list.showCorrectAnswers .is-correct) {
    background-color: rgb(233, 253, 213) !important;
  }

  :global(#questions-list .question-commands) {
    font-size: 1rem;
  }

  /* panier de questions : barre collante en haut, mini tuiles numérotées */
  #question-basket {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4em;
  }

  .basket-tile {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2em;
    height: 2em;
    padding: 0 0.3em;
    border-radius: 4px;
    background-color: hsl(217, 71%, 53%);
    color: white;
    font-weight: bold;
    cursor: default;
  }

  .basket-tile .delete {
    position: absolute;
    top: -0.5em;
    right: -0.5em;
  }

  :global(#questions-list .basket-paste) {
    display: none;
    font-size: 1rem;
  }

  :global(#questions-list.has-basket .basket-paste) {
    display: inline-flex;
    gap: 0.25em;
  }

  :global(#questions-list .basket-paste select) {
    max-width: 14em;
  }

  :global(#questions-list.copy-mode .paste-btn) {
    display: initial !important;
  }

  :global(#questions-list.copy-mode .copy-btn) {
    display: none;
  }

  /* états copier/couper : posés sur .question, dont la mise en forme de base
     vit dans styles/question.css (partagée avec le diaporama), mais que seul
     l'éditeur sait produire */
  :global(.question.copied) {
    border: 3px rgb(168, 168, 168) dashed;
  }

  :global(.question.cutted) {
    border: 3px rgb(168, 168, 168) dashed;
    filter: opacity(0.5);
  }

  /* [fork Primaria] question repliée, question active, avertissements */
  :global(#questions-list article.is-collapsed .question-commands),
  :global(#questions-list article.is-collapsed .question),
  :global(#questions-list.fork-dragging article .question-commands),
  :global(#questions-list.fork-dragging article .question) {
    display: none;
  }

  :global(#questions-list.fork-dragging article .fork-question-summary) {
    display: inline-block;
  }

  :global(.fork-drag-handle) {
    cursor: grab;
    font-size: 1.1em;
    user-select: none;
    margin-right: 0.4em;
    padding: 0 0.15em;
    opacity: 0.6;
    vertical-align: middle;
  }

  :global(.fork-drag-handle:hover) {
    opacity: 1;
  }

  :global(#questions-list article.fork-drop-before > h2.title) {
    box-shadow: 0 -0.3rem 0 #ffa14a;
  }

  :global(#questions-list article.fork-drop-after > h2.title) {
    box-shadow: 0 0.3rem 0 #ffa14a;
  }

  :global(#questions-list article .fork-question-summary) {
    display: none;
    font-weight: normal;
    font-size: 0.75em;
    margin-left: 0.75em;
    opacity: 0.8;
    max-width: 40%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: middle;
  }

  :global(#questions-list article.is-collapsed .fork-question-summary) {
    display: inline-block;
  }

  :global(#questions-list article .fork-collapse-btn i) {
    display: inline-block;
    transition: transform 0.15s;
  }

  :global(#questions-list article.is-collapsed .fork-collapse-btn i) {
    transform: rotate(-90deg);
  }

  :global(#questions-list article.is-active-question > h2.title) {
    box-shadow: inset 0.4rem 0 0 #ff8a00;
  }

  :global(.fork-question-warnings .fork-warning) {
    display: inline-block;
    font-size: 0.5em;
    font-weight: 600;
    vertical-align: middle;
    margin-left: 0.6em;
    padding: 0.15em 0.6em;
    border-radius: 1em;
    background: #ffe08a;
    color: #4a3800;
  }

  :global(.fork-editor-tools) {
    margin-left: 1em;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3em;
    vertical-align: middle;
  }

  :global(.fork-slide-style) {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
    padding: 0.1em 0.5em;
    border: 1px solid #ffa14a;
    border-radius: 0.5em;
    font-size: 0.85rem;
  }

  :global(.fork-shortcuts-help ul) {
    margin: 0.4em 0 0 1em;
    list-style: disc;
  }

  :global(.fork-shortcuts-help kbd) {
    border: 1px solid #bbb;
    border-radius: 3px;
    padding: 0 0.3em;
    font-size: 0.85em;
    background: #f5f5f5;
  }
</style>
