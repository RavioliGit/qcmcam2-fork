<script lang="ts">
  // Barre de réglages, toujours visible (jamais dans une modale : ce sont les
  // quatre boutons que l'enseignant touche le plus). Composant purement
  // présentatif — il ne lit ni n'écrit localStorage et n'appelle jamais
  // camera.ts lui-même, tout remonte au parent par callbacks.
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  import { PARTICIPANTS_MIN, PARTICIPANTS_MAX, QUESTIONS_MIN, QUESTIONS_MAX } from '../../lib/ts/services/anonymeSettings'
  import type { ResolutionChoice } from '../../lib/ts/services/anonymeCamera'

  export let anonymous: boolean
  export let participants: number
  export let questionCount: number
  export let cameras: Array<[string, string, number]>
  export let cameraDeviceId: string
  export let resolutions: ResolutionChoice[]
  export let cameraResolution: string
  export let pairingActive: boolean
  /** true pendant un scan : les réglages qui changeraient la session sont gelés */
  export let disabled: boolean

  export let onAnonymousChange: (value: boolean) => void
  export let onParticipantsChange: (value: number) => void
  export let onQuestionCountChange: (value: number) => void
  export let onCameraChange: (deviceId: string) => void
  export let onResolutionChange: (value: string) => void
  export let onTogglePairing: () => void

  function numberValue (event: Event): number | undefined {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) return undefined
    const value = Number(target.value)
    return Number.isFinite(value) ? Math.round(value) : undefined
  }

  function selectValue (event: Event): string | undefined {
    const target = event.target
    return target instanceof HTMLSelectElement ? target.value : undefined
  }

  function checkedValue (event: Event): boolean | undefined {
    const target = event.target
    return target instanceof HTMLInputElement ? target.checked : undefined
  }
</script>

{#key $currentLocale}
<section class="anon-settings">
  <label class="anon-field anon-field-check">
    <input
      type="checkbox"
      checked={anonymous}
      on:change={(e) => { const v = checkedValue(e); if (v !== undefined) onAnonymousChange(v) }}
    >
    <span>
      {t('anonyme.settings.anonymous')}
      <span class="anon-help">{t('anonyme.settings.anonymous.help')}</span>
    </span>
  </label>

  <label class="anon-field">
    <span class="anon-field-label">{t('anonyme.settings.participants')}</span>
    <input
      class="input is-small anon-number"
      type="number"
      min={PARTICIPANTS_MIN}
      max={PARTICIPANTS_MAX}
      value={participants}
      {disabled}
      on:change={(e) => { const v = numberValue(e); if (v !== undefined) onParticipantsChange(v) }}
    >
  </label>

  <label class="anon-field">
    <span class="anon-field-label">{t('anonyme.settings.questions')}</span>
    <!-- Explication À CÔTÉ du champ, pas en dessous : sous le champ, elle
         allongeait ce seul réglage, et comme la barre aligne ses champs par le
         bas (align-items: flex-end), son <input> remontait au-dessus de tous
         les autres. -->
    <span class="anon-field-inline">
      <input
        class="input is-small anon-number"
        type="number"
        min={QUESTIONS_MIN}
        max={QUESTIONS_MAX}
        value={questionCount}
        on:change={(e) => { const v = numberValue(e); if (v !== undefined) onQuestionCountChange(v) }}
      >
      <span class="anon-help anon-help-inline">{t('anonyme.settings.questions.zeroHelp')}</span>
    </span>
  </label>

  <label class="anon-field">
    <span class="anon-field-label">{t('anonyme.settings.camera')}</span>
    <div class="select is-small">
      <select
        value={cameraDeviceId}
        {disabled}
        on:change={(e) => { const v = selectValue(e); if (v !== undefined) onCameraChange(v) }}
      >
        {#if cameras.length === 0}
          <option value="">{t('anonyme.settings.camera.none')}</option>
        {/if}
        {#each cameras as [deviceId, label] (deviceId)}
          <option value={deviceId}>{label}</option>
        {/each}
      </select>
    </div>
  </label>

  <label class="anon-field">
    <span class="anon-field-label">{t('anonyme.settings.resolution')}</span>
    <div class="select is-small">
      <select
        value={cameraResolution}
        {disabled}
        on:change={(e) => { const v = selectValue(e); if (v !== undefined) onResolutionChange(v) }}
      >
        {#each resolutions as choice (choice.value)}
          <option value={choice.value}>{choice.label}</option>
        {/each}
      </select>
    </div>
  </label>

  <button
    class="button is-small"
    class:is-toggled-on={pairingActive}
    on:click={onTogglePairing}
    title={pairingActive ? t('anonyme.settings.remoteScan.stop') : t('anonyme.settings.remoteScan.help')}
  >
    <i class="ri-qr-code-line qm-rel-top1"></i>&nbsp;{t('anonyme.settings.remoteScan')}
  </button>
</section>
{/key}

<style>
  .anon-settings {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.75em 1.25em;
    padding: 0.6em 0.75em;
    background: white;
    border-bottom: 1px solid #e2e6e8;
  }
  .anon-field {
    display: flex;
    flex-direction: column;
    gap: 0.15em;
    font-size: 0.9em;
  }
  .anon-field-check {
    flex-direction: row;
    align-items: center;
    gap: 0.4em;
  }
  .anon-field-label {
    font-weight: bold;
    color: #4a5a60;
  }
  .anon-help {
    display: block;
    font-size: 0.78em;
    font-weight: normal;
    color: #8a9599;
  }
  .anon-field-inline {
    display: flex;
    align-items: center;
    gap: 0.5em;
  }
  .anon-help-inline {
    display: inline;
    max-width: 16em;
  }
  .anon-number {
    width: 6em;
  }
</style>
