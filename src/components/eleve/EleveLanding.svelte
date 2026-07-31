<script lang="ts">
  import { createEventDispatcher } from 'svelte'
  import { t } from '../../lib/ts/services/i18n'

  export let qcmName: string
  export let loading = false

  const dispatch = createEventDispatcher<{ start: void }>()
</script>

<div class="eleve-landing">
  <h1 class="title is-3">{qcmName}</h1>
  <p class="eleve-landing-subtitle">{t('eleve.landing.subtitle')}</p>
  <button class="button is-link is-large" disabled={loading} on:click={() => dispatch('start')}>
    {t('eleve.landing.start')}
  </button>
</div>
