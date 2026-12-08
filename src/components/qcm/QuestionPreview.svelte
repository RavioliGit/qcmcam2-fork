<script lang="ts">
  // [fork Primaria] Vista previa a pantalla completa de una pregunta tal como se
  // verá en la presentación (mismo marcado que Show.svelte/slidePopulate y mismo
  // tema de diapositivas), abierta desde el editor clásico.
  import { onMount, onDestroy, tick, createEventDispatcher } from 'svelte'
  import type Question from '../../lib/ts/models/question'
  import { config } from '../../lib/ts/services/store'
  import { renderLatex } from '../../lib/ts/services/katex'
  import { slideThemeClasses, slideFontSize } from '../../lib/ts/services/forkSlides'
  import { t } from '../../lib/ts/services/i18n'
  import utils from '../../lib/ts/services/utils'

  export let questions: Question[]
  export let index = 0
  export let colored = false

  const dispatch = createEventDispatcher<{ close: undefined }>()
  const SLIDE_ID = 'fork-preview-slide'
  let stage: HTMLDivElement
  let slideHost: HTMLDivElement
  let showCorrect = false

  $: themeClasses = slideThemeClasses($config).join(' ')
  $: if (slideHost !== undefined) render(index, showCorrect, $config.forkSlideTextScale, themeClasses)

  function render (_index: number, _showCorrect: boolean, _scale: number, _theme: string): void {
    const question = questions[index]
    if (question === undefined || slideHost === undefined) return
    slideHost.innerHTML = ''
    const questionContainer = utils.DOM.create('div', { class: 'question ' + question.displayMode })
    if (!isNaN(question.textSize)) questionContainer.style.fontSize = String(question.textSize) + 'em'
    if (question.answers.length === 0) questionContainer.classList.add('info-slide')
    if (showCorrect) questionContainer.classList.add('showCorrectAnswers')
    const header = utils.DOM.create('header', { class: 'question-content ' + question.type })
    const headerDiv = utils.DOM.create('div')
    headerDiv.innerHTML = question.content
    header.appendChild(headerDiv)
    const answers = utils.DOM.create('ol', { class: 'answers ' + question.type })
    for (const answer of question.answers) {
      const li = utils.DOM.create('li', { class: 'answer ' + question.type })
      li.innerHTML = answer.content === '' ? '<p>&nbsp;</p>' : answer.content
      if (answer.isCorrect) li.classList.add('is-correct')
      answers.appendChild(li)
    }
    questionContainer.appendChild(header)
    questionContainer.appendChild(answers)
    slideHost.appendChild(questionContainer)
    resize()
    renderLatex(SLIDE_ID, { sansSerif: $config.katexSansSerif })
  }

  function resize (): void {
    if (stage === undefined || slideHost === undefined) return
    const box = stage.getBoundingClientRect()
    slideHost.style.fontSize = String(slideFontSize({ width: box.width, height: box.height - 70 }, $config.forkSlideTextScale)) + 'px'
  }

  function go (delta: number): void {
    const next = index + delta
    if (next >= 0 && next < questions.length) {
      index = next
      showCorrect = false
    }
  }

  function onKeydown (event: KeyboardEvent): void {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); dispatch('close') } else if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); go(1) } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); go(-1) } else if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); showCorrect = !showCorrect }
  }

  onMount(async () => {
    window.addEventListener('keydown', onKeydown, true)
    window.addEventListener('resize', resize)
    await tick()
    render(index, showCorrect, $config.forkSlideTextScale, themeClasses)
  })

  onDestroy(() => {
    window.removeEventListener('keydown', onKeydown, true)
    window.removeEventListener('resize', resize)
  })
</script>

<div class="fork-preview-overlay" role="dialog" aria-modal="true" aria-label={t('fork.editor.previewTitle')}>
  <div class="fork-preview-stage qcm-container {themeClasses}" class:colored bind:this={stage}>
    <div class="fork-preview-toolbar">
      <button class="button is-small" disabled={index === 0} on:click={() => { go(-1) }} title={t('fork.preview.prev') + ' (←)'}><i class="ri-arrow-left-s-line"></i></button>
      <span class="fork-preview-counter">{index + 1} / {questions.length}</span>
      <button class="button is-small" disabled={index >= questions.length - 1} on:click={() => { go(1) }} title={t('fork.preview.next') + ' (→)'}><i class="ri-arrow-right-s-line"></i></button>
      <button class="button is-small" class:is-success={showCorrect} on:click={() => { showCorrect = !showCorrect }} title={t('fork.preview.showCorrect') + ' (Espacio)'}><i class="ri-check-line mr-1"></i>{t('fork.preview.showCorrect')}</button>
      <button class="button is-small ml-auto" on:click={() => { dispatch('close') }} title={t('fork.preview.close') + ' (Esc)'}><i class="ri-close-line mr-1"></i>{t('fork.preview.close')}</button>
    </div>
    <div id={SLIDE_ID} class="fork-preview-slide" bind:this={slideHost}></div>
  </div>
</div>

<style>
  .fork-preview-overlay {
    position: fixed;
    inset: 0;
    z-index: 200;
    background-color: rgba(0, 0, 0, 0.6);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2vh 2vw;
  }

  .fork-preview-stage:not(.fork-slide-dark) {
    background-color: #fff;
  }

  .fork-preview-stage {
    width: 100%;
    height: 100%;
    border-radius: 0.5rem;
    display: flex;
    flex-direction: column;
    padding: 0.75rem;
  }

  .fork-preview-toolbar {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-bottom: 0.5rem;
  }

  .fork-preview-counter {
    font-weight: 600;
    min-width: 4em;
    text-align: center;
  }

  .fork-preview-slide {
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: flex-start;
    justify-content: center;
  }

  .fork-preview-slide :global(.question) {
    height: 100%;
    max-height: 100%;
    margin: 0 auto;
    overflow: clip;
  }
</style>
