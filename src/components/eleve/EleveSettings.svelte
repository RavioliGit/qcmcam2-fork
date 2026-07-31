<script lang="ts">
  import { createEventDispatcher } from 'svelte'
  import { t } from '../../lib/ts/services/i18n'
  import { clearAllAttempts } from '../../lib/ts/services/eleveStorage'

  const dispatch = createEventDispatcher<{ cleared: void }>()

  let cleared = false

  // Double confirmation, même convention que la zone de danger de
  // ModalSettings.svelte (app enseignant) — action irréversible.
  async function onClearAll (): Promise<void> {
    if (!confirm(t('eleve.settings.reset.confirm1'))) return
    if (!confirm(t('eleve.settings.reset.confirm2'))) return
    await clearAllAttempts()
    cleared = true
    dispatch('cleared')
  }
</script>

<div class="eleve-settings">
  <h1 class="title is-4">{t('eleve.settings.title')}</h1>
  <p>{t('eleve.settings.reset.text')}</p>
  <button class="button is-danger" on:click={onClearAll}>
    <i class="ri-delete-bin-line"></i>&nbsp;{t('eleve.settings.reset.button')}
  </button>
  {#if cleared}
    <p class="eleve-settings-cleared">{t('eleve.settings.reset.done')}</p>
  {/if}
</div>
