<script lang="ts">
  import { createEventDispatcher } from 'svelte'
  import { t } from '../../lib/ts/services/i18n'
  import EleveStars from './EleveStars.svelte'

  export let score: number
  export let total: number

  const dispatch = createEventDispatcher<{ retry: void, history: void }>()
</script>

<div class="eleve-result">
  <h1 class="title is-3">{t('eleve.result.title')}</h1>
  <p class="eleve-result-score">{t('eleve.result.score', { score, total })}</p>
  <div class="eleve-result-stars"><EleveStars {score} {total} /></div>
  <div class="eleve-result-actions">
    <button class="button is-link" on:click={() => dispatch('retry')}>{t('eleve.result.retry')}</button>
    <button class="button" on:click={() => dispatch('history')}>{t('eleve.result.history')}</button>
  </div>
</div>
