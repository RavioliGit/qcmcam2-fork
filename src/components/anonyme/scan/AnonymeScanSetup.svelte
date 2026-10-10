<script lang="ts">
  // Écran d'accueil du téléphone : autorisation caméra (seulement si elle n'a
  // pas déjà été accordée), rejoindre un ordinateur par QR code, ou démarrer un
  // sondage autonome avec ses propres réglages.
  import { t, currentLocale, LOCALES, type Locale } from '../../../lib/ts/services/i18n'
  import { PARTICIPANTS_MIN, PARTICIPANTS_MAX, QUESTIONS_MIN, QUESTIONS_MAX } from '../../../lib/ts/services/anonymeSettings'
  import detection from '../../../lib/ts/services/markerdetection'
  import { ARUCO_SETS, ARUCO_SET_NAMES, getArucoSet, isArucoSet, setArucoSet } from '../../../lib/ts/services/arucoSet'
  import { shortcutInstructions } from '../../../lib/ts/services/homeScreenShortcut'

  export let permissionGranted: boolean
  export let participants: number
  export let questionCount: number
  export let errorText: string
  export let onRequestPermission: () => void
  export let onScanQr: () => void
  export let onStart: () => void
  export let onParticipantsChange: (value: number) => void
  export let onQuestionCountChange: (value: number) => void
  export let onLocaleChange: (locale: Locale) => void
  // Astuce « ajouter à l'écran d'accueil » (cf. homeScreenShortcut.ts) : montrée
  // ici, sur l'écran d'accueil, et nulle part ailleurs — c'est la seule phase où
  // l'URL de la page est vierge. Un raccourci créé pendant une session appairée
  // figerait le code de pairage du hash et rouvrirait une session morte.
  export let showShortcutHint: boolean
  export let onDismissShortcutHint: () => void

  function numberValue (event: Event): number | undefined {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) return undefined
    const value = Number(target.value)
    return Number.isFinite(value) ? Math.round(value) : undefined
  }

  // Jeu de cartes du sondage autonome. Appairé à un poste, le jeu du poste prend le
  // dessus à chaque question (message `session`).
  let arucoSet = getArucoSet()
  function handleArucoSet (event: Event): void {
    const target = event.target
    if (!(target instanceof HTMLSelectElement) || !isArucoSet(target.value)) return
    arucoSet = target.value
    setArucoSet(arucoSet)
    detection.setArucoSet(arucoSet)
  }

  function handleLocale (event: Event): void {
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    const locale = LOCALES.find((l) => l.code === target.value)
    if (locale !== undefined) onLocaleChange(locale.code)
  }
</script>

{#key $currentLocale}
<div class="anon-setup">
  <!-- Le logo est dessiné en noir : sur le fond sombre de cet écran il faut le
       poser sur une pastille claire, sinon seule la coche orange se voit. Et le
       titre ne redit pas « QCMCam », déjà écrit dans le logo juste à côté. -->
  <header class="anon-setup-header">
    <img class="anon-setup-logo" src="images/QCMCam-logo.png" alt="QCMCam" height="34">
    <h1>{t('anonyme.title')}</h1>
  </header>

  {#if errorText !== ''}
    <p class="anon-setup-error">{errorText}</p>
  {/if}

  {#if !permissionGranted}
    <button class="anon-setup-btn" on:click={onRequestPermission}>
      <i class="ri-camera-line"></i>
      <span>{t('anonyme.scan.permission')}</span>
    </button>
    <p class="anon-setup-help">{t('anonyme.scan.permission.help')}</p>
  {/if}

  <button class="anon-setup-btn" on:click={onScanQr}>
    <i class="ri-qr-scan-2-line"></i>
    <span>{t('anonyme.scan.scanQr')}</span>
  </button>

  <div class="anon-setup-fields">
    <label>
      <span>{t('anonyme.scan.participants')}</span>
      <input
        type="number"
        min={PARTICIPANTS_MIN}
        max={PARTICIPANTS_MAX}
        value={participants}
        on:change={(e) => { const v = numberValue(e); if (v !== undefined) onParticipantsChange(v) }}
      >
    </label>
    <label>
      <span>{t('anonyme.scan.questions')}</span>
      <input
        type="number"
        min={QUESTIONS_MIN}
        max={QUESTIONS_MAX}
        value={questionCount}
        on:change={(e) => { const v = numberValue(e); if (v !== undefined) onQuestionCountChange(v) }}
      >
    </label>
    <label>
      <span>{t('anonyme.scan.arucoSet')}</span>
      <select value={arucoSet} on:change={handleArucoSet}>
        {#each ARUCO_SETS as set (set)}
          <option value={set}>{ARUCO_SET_NAMES[set]}</option>
        {/each}
      </select>
    </label>
  </div>

  <button class="anon-setup-btn anon-setup-start" on:click={onStart}>
    <i class="ri-play-circle-line"></i>
    <span>{t('anonyme.scan.start')}</span>
  </button>

  <!-- Même lien que l'entête du poste (cf. AnonymeHeader.svelte) : « ./?view=marker »
       et non « ?view=marker », qui viserait /anonyme-scan.html?view=marker. Nouvel
       onglet : depuis un raccourci d'écran d'accueil, la page de scan reste ainsi
       ouverte derrière. -->
  <a class="anon-setup-cards" href="./?view=marker" target="_blank" rel="noopener">
    <i class="ri-external-link-line"></i>&nbsp;{t('anonyme.cards')}
  </a>

  {#if showShortcutHint}
    <div class="anon-setup-hint">
      <span><i class="ri-add-box-line"></i> {t('scan.hintPrefix', { instructions: shortcutInstructions() })}</span>
      <button class="anon-setup-hint-close" on:click={onDismissShortcutHint} aria-label={t('scan.closeHint')}>
        <i class="ri-close-line"></i>
      </button>
    </div>
  {/if}

  <div class="anon-setup-lang">
    <select value={$currentLocale} on:change={handleLocale} aria-label={t('anonyme.scan.language')}>
      {#each LOCALES as locale (locale.code)}
        <option value={locale.code}>{locale.name}</option>
      {/each}
    </select>
  </div>
</div>
{/key}

<style>
  .anon-setup {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1em;
    padding: 1.5em 1.25em calc(1.5em + env(safe-area-inset-bottom));
    background: #101418;
    overflow-y: auto;
  }
  .anon-setup-header {
    display: flex;
    align-items: center;
    gap: 0.6em;
  }
  .anon-setup-logo {
    padding: 0.35em 0.5em;
    border-radius: 8px;
    background: white;
  }
  .anon-setup-header h1 {
    font-size: 1.3em;
    font-weight: bold;
    color: #8BD7D2;
  }
  .anon-setup-error {
    color: #ff8a80;
    text-align: center;
    font-size: 0.9em;
  }
  /* Même famille visuelle que les boutons de Scan.svelte : fond translucide,
     bordure de l'accent teal de l'appli, icône explicite. */
  .anon-setup-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6em;
    width: min(20em, 100%);
    padding: 0.9em 1.2em;
    border: 2px solid #8BD7D2;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.12);
    color: white;
    font-size: 1.05em;
  }
  .anon-setup-btn i {
    font-size: 1.6em;
    color: #8BD7D2;
  }
  .anon-setup-btn:active {
    background: rgba(255, 255, 255, 0.24);
  }
  .anon-setup-start {
    font-weight: bold;
  }
  .anon-setup-help {
    color: #9aa5a9;
    font-size: 0.8em;
    text-align: center;
    max-width: 22em;
  }
  .anon-setup-fields {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1em;
  }
  .anon-setup-fields label {
    display: flex;
    flex-direction: column;
    gap: 0.25em;
    color: #cfd8dc;
    font-size: 0.85em;
  }
  .anon-setup-fields input,
  .anon-setup-fields select {
    width: 6em;
    padding: 0.4em 0.5em;
    border: 1px solid #3c474d;
    border-radius: 6px;
    background: #1b2126;
    color: white;
    font-size: 1em;
  }
  .anon-setup-cards {
    color: #8BD7D2;
    font-size: 0.85em;
    text-decoration: underline;
  }
  /* Même bandeau discret que .scan-shortcut-hint (Scan.svelte) : un liseré, pas
     un encadré, pour ne pas concurrencer les boutons d'action. */
  .anon-setup-hint {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5em;
    width: min(20em, 100%);
    padding-top: 0.5em;
    border-top: 1px solid rgba(255, 255, 255, 0.2);
    font-size: 0.8em;
    color: #cfcfcf;
    text-align: left;
  }
  .anon-setup-hint-close {
    flex-shrink: 0;
    border: none;
    background: transparent;
    color: #cfcfcf;
    font-size: 1.2em;
    line-height: 1;
    padding: 0.2em;
  }
  .anon-setup-lang select {
    border: none;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.12);
    color: white;
    font-size: 0.85em;
    padding: 0.3em 0.4em;
  }
</style>
