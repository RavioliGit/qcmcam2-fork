<script lang="ts">
  import { afterUpdate, createEventDispatcher } from 'svelte'
  import { sanitizePreviewHtml } from '../../lib/ts/services/qcmPreview'
  import { renderLatex } from '../../lib/ts/services/katex'
  import { shuffledAnswers, scoreAnswer, isScorable, type EleveQuestion } from '../../lib/ts/services/eleveQcm'
  import { t } from '../../lib/ts/services/i18n'

  export let questions: EleveQuestion[]

  const dispatch = createEventDispatcher<{ finished: { score: number, total: number } }>()
  const QUIZ_ID = 'eleve-quiz-question'
  const scoreTotal = questions.filter(isScorable).length

  let currentIndex = 0
  let answered = false
  let selected = new Set<number>()
  let scoreCount = 0
  let answeredCount = 0

  $: currentQuestion = questions[currentIndex]
  $: isInfoSlide = currentQuestion.answers.length === 0
  // Mélangé une seule fois par question (ne dépend que de currentQuestion,
  // pas de la sélection en cours) — voir eleveQcm.ts#shuffledAnswers.
  $: currentAnswers = shuffledAnswers(currentQuestion)

  // renderLatex() est idempotent (katex.ts saute les .math-tex déjà rendus),
  // donc l'appeler après chaque mise à jour du DOM (sélection incluse) est
  // sans coût notable et évite de traquer précisément quand l'énoncé change.
  afterUpdate(() => { renderLatex(QUIZ_ID) })

  function toggleAnswer (originalIndex: number): void {
    if (answered) return
    if (currentQuestion.multipleAnswerMode) {
      const next = new Set(selected)
      if (next.has(originalIndex)) next.delete(originalIndex)
      else next.add(originalIndex)
      selected = next
    } else {
      selected = new Set([originalIndex])
    }
  }

  function validate (): void {
    answered = true
    answeredCount++
    if (scoreAnswer(currentQuestion, selected)) scoreCount++
  }

  function goToNext (): void {
    if (currentIndex + 1 >= questions.length) {
      dispatch('finished', { score: scoreCount, total: scoreTotal })
      return
    }
    currentIndex++
    answered = false
    selected = new Set()
  }
</script>

<div id={QUIZ_ID} class="eleve-quiz">
  <div class="eleve-quiz-header">
    <p class="eleve-quiz-counter">{t('eleve.quiz.questionCounter', { current: currentIndex + 1, total: questions.length })}</p>
    {#if answeredCount > 0}
      <p class="eleve-quiz-score-so-far">{t('eleve.quiz.scoreSoFar', { score: scoreCount, answered: answeredCount })}</p>
    {/if}
  </div>
  <div class="question {currentQuestion.displayMode} {answered ? 'showCorrectAnswers' : ''} {isInfoSlide ? 'info-slide' : ''}">
    <header class="question-content text"><div>{@html sanitizePreviewHtml(currentQuestion.content)}</div></header>
    {#if !isInfoSlide}
      <ol class="answers text" role="listbox" aria-multiselectable={currentQuestion.multipleAnswerMode}>
        {#each currentAnswers as answer (answer.originalIndex)}
          <li
            class="answer text eleve-answer {answered && answer.isCorrect ? 'is-correct' : ''} {selected.has(answer.originalIndex) ? 'is-selected' : ''} {answered ? 'is-locked' : ''}"
            role="option"
            aria-selected={selected.has(answer.originalIndex)}
            tabindex="0"
            on:click={() => toggleAnswer(answer.originalIndex)}
            on:keydown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleAnswer(answer.originalIndex) } }}
          >{@html sanitizePreviewHtml(answer.content)}</li>
        {/each}
      </ol>
    {/if}
  </div>
  <div class="eleve-quiz-actions">
    {#if isInfoSlide}
      <button class="button is-link" on:click={goToNext}>{t('eleve.quiz.continue')}</button>
    {:else if !answered}
      <button class="button is-link" disabled={selected.size === 0} on:click={validate}>{t('eleve.quiz.validate')}</button>
    {:else}
      <button class="button is-link" on:click={goToNext}>
        {currentIndex + 1 >= questions.length ? t('eleve.quiz.finish') : t('eleve.quiz.next')}
      </button>
    {/if}
  </div>
</div>
