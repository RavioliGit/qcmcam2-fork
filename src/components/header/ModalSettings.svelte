<script lang="ts">
  import { afterUpdate } from 'svelte'
  import { CONFIG_DEFAULT_COLORS } from '../../lib/ts/models/config'
  import { updateColors } from '../../lib/ts/services/colors'
  import { hideModal } from '../../lib/ts/services/modal'
  import { saveSettings } from '../../lib/ts/services/settings'
  import { config } from '../../lib/ts/services/store'
  import storage from '../../lib/ts/services/storage'
  import { renderLatex } from '../../lib/ts/services/katex'
  import detection from '../../lib/ts/services/markerdetection'
  import { ARUCO_SETS, getArucoSet, setArucoSet, type ArucoSet } from '../../lib/ts/services/arucoSet'
  import { t, currentLocale, setLocale, LOCALES, type Locale } from '../../lib/ts/services/i18n'
  import { TIMER_MUSIC_STYLES, isTimerMusicStyle, previewTimerMusic, stopTimerMusic } from '../../lib/ts/services/forkTimer'

  let modal: HTMLElement

  // Exemples de rendu à côté des deux options — toujours l'un en défaut,
  // l'autre en sans serif, indépendamment du réglage courant (comparaison
  // visuelle) : chaque exemple a son propre conteneur id pour cibler
  // renderLatex() avec l'option qui lui est propre, pas celle de $config.
  // afterUpdate (comme EleveQuiz.svelte) plutôt que onMount seul : la racine
  // du gabarit est enveloppée dans {#key $currentLocale} (i18n.ts) qui
  // recrée le DOM à chaque changement de langue, sans refaire tourner
  // onMount — renderLatex() est idempotent, le rappeler à chaque mise à
  // jour est sans coût notable pour ces deux formules statiques.
  afterUpdate(() => {
    renderLatex('katex-example-default', { sansSerif: false })
    renderLatex('katex-example-sansserif', { sansSerif: true })
  })

  function handleColorChange (index: number, event: Event) {
    const target = event.target
    if (target === null) throw new Error('Unexpected target')
    if (!(target instanceof HTMLInputElement)) throw new Error('Unexpected target')
    const color = target.value
    setDefaultColor(index, color)
  }

  function handleDefaultTimeInput () {
    const input = document.getElementById('defaultTime') as HTMLInputElement
    setDefaultSlideTime(input.value)
  }
  function setDefaultColor (index: number, colorValue: string) {
    $config.defaultColors[index - 1] = colorValue
    updateColors()
    saveSettings()
  }
  function resetDefaultColors () {
    $config.defaultColors = [...CONFIG_DEFAULT_COLORS]
    saveSettings()
    updateColors()
  }
  function setDefaultSlideTime (time: string) {
    $config.defaultSlideTime = Number(time)
    saveSettings()
  }
  function changeOpinion (opinionOption: string) {
    $config.changeOpinion = opinionOption === 'yes'
    console.log($config.changeOpinion)
    saveSettings()
  }
  function changeAutoStopOption (autoStopOption: string) {
    $config.scanAutoStop = autoStopOption === 'yes'
    saveSettings()
  }
  function changeKatexStyle (styleOption: string) {
    $config.katexSansSerif = styleOption === 'sansSerif'
    saveSettings()
  }

  function handleLanguageChange (event: Event) {
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    const locale = target.value as Locale
    $config.language = locale
    setLocale(locale)
    saveSettings()
  }

  // Jeu de cartes ArUco : mémorisé en localStorage (pas dans $config/Dexie), cf. arucoSet.ts
  let arucoSet: ArucoSet = getArucoSet()
  function changeArucoSet (set: ArucoSet) {
    arucoSet = set
    setArucoSet(set)
    detection.setArucoSet(set)
  }

  async function clearDatabase (): Promise<void> {
    if (!confirm(t('settings.reset.confirm1'))) return
    if (!confirm(t('settings.reset.confirm2'))) return
    await storage.db.delete()
    window.location.reload()
  }
</script>

{#key $currentLocale}
<!-- svelte-ignore a11y-no-static-element-interactions -->
<!-- svelte-ignore a11y-click-events-have-key-events -->
<div class="modal" id="qm-settings" bind:this={modal}>
  <div class="modal-background" on:click|self={() => hideModal(modal)}></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">{t('settings.title')}</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-settings" on:click={() => hideModal(modal)}></button>
    </header>
    <div class="modal-card-body">
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <div>{@html t('settings.storageUsage', { percent: '<span id=\'storagesize\'></span>' })}</div>
      <div class="is-title">{t('settings.language.title')}</div>
      <div class="field">
        <div class="control">
          <div class="select">
            <select value={$currentLocale} on:change={handleLanguageChange}>
              {#each LOCALES as locale (locale.code)}
                <option value={locale.code}>{locale.name}</option>
              {/each}
            </select>
          </div>
        </div>
      </div>
      <div class="is-title">{t('settings.arucoSet.title')}</div>
      {#each ARUCO_SETS as set (set)}
        <div>
          <input type="radio" name="arucoset" id={'arucoset-' + set} class="is-checkradio" value={set} checked={arucoSet === set} on:click={() => { changeArucoSet(set) }}>
          <label for={'arucoset-' + set}>{t('settings.arucoSet.' + set)}</label>
        </div>
      {/each}
      <p class="help">{t('settings.arucoSet.help')}</p>
      <div class="is-title">{t('settings.changeOpinion.title')}</div>
      <div>
        <input type="radio" name="changevote" id="changeopinionyes" class="is-checkradio" value="yes" checked on:click={() => { changeOpinion('yes') }}>
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        <label for="changeopinionyes">{@html t('settings.changeOpinion.yes')}</label>
      </div>
      <div>
        <input type="radio" name="changevote" id="changeopinionno" class="is-checkradio" value="no" on:click={() => { changeOpinion('no') }}>
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        <label for="changeopinionno">{@html t('settings.changeOpinion.no')}</label>
      </div>
      <div class="is-title">{t('settings.scanStop.title')}</div>
      <div>
        <input type="radio" name="stopscan" id="stopscanyes" value="yes" class="is-checkradio is-info" checked on:click={() => { changeAutoStopOption('yes') }}>
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        <label for="stopscanyes">{@html t('settings.scanStop.yes')}</label>
      </div>
      <div>
        <input type="radio" name="stopscan" id="stopscanno" class="is-checkradio is-info" value="no" on:click={() => { changeAutoStopOption('no') }}>
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        <label for="stopscanno">{@html t('settings.scanStop.no')}</label>
      </div>
      <!-- [fork Primaria] calibrado de tarjetas al empezar -->
      <div class="is-title">{t('fork.calibration.title')}</div>
      <div>
        <input type="checkbox" id="forkcalibration" class="is-checkradio is-info" checked={$config.forkCalibration} on:change={(e) => { $config.forkCalibration = e.currentTarget.checked; saveSettings() }}>
        <label for="forkcalibration">{t('fork.calibration.setting')}</label>
      </div>
      <!-- [fork Primaria] apariencia de las diapositivas -->
      <div class="is-title">{t('fork.slides.title')}</div>
      <div class="fork-settings">
        <div>
          <input type="radio" name="forkslidetheme" id="forkslidetheme-primaria" class="is-checkradio" checked={$config.forkSlideTheme === 'primaria'} on:click={() => { $config.forkSlideTheme = 'primaria'; saveSettings() }}>
          <label for="forkslidetheme-primaria">{t('fork.slides.theme.primaria')}</label>
        </div>
        <div>
          <input type="radio" name="forkslidetheme" id="forkslidetheme-classic" class="is-checkradio" checked={$config.forkSlideTheme === 'classic'} on:click={() => { $config.forkSlideTheme = 'classic'; saveSettings() }}>
          <label for="forkslidetheme-classic">{t('fork.slides.theme.classic')}</label>
        </div>
        <div class="ml-5" class:fork-disabled={$config.forkSlideTheme !== 'primaria'}>
          <input type="checkbox" id="forkslideshapes" class="is-checkradio" checked={$config.forkSlideShapes} disabled={$config.forkSlideTheme !== 'primaria'} on:change={(e) => { $config.forkSlideShapes = e.currentTarget.checked; saveSettings() }}>
          <label for="forkslideshapes">{t('fork.slides.shapes')}</label>
        </div>
        <div>
          <input type="checkbox" id="forkslidedark" class="is-checkradio" checked={$config.forkSlideDark} on:change={(e) => { $config.forkSlideDark = e.currentTarget.checked; saveSettings() }}>
          <label for="forkslidedark">{t('fork.slides.dark')}</label>
        </div>
        <div>
          <input type="checkbox" id="forkresults" class="is-checkradio" checked={$config.forkResults} on:change={(e) => { $config.forkResults = e.currentTarget.checked; saveSettings() }}>
          <label for="forkresults">{t('fork.slides.results')}</label>
        </div>
        <div>
          <input type="checkbox" id="forktimeupreveal" class="is-checkradio" checked={$config.forkTimeUpReveal} on:change={(e) => { $config.forkTimeUpReveal = e.currentTarget.checked; saveSettings() }}>
          <label for="forktimeupreveal">{t('fork.slides.timeUpReveal')}</label>
        </div>
        <div>
          <input type="checkbox" id="forktimermusic" class="is-checkradio" checked={$config.forkTimerMusic} on:change={(e) => { $config.forkTimerMusic = e.currentTarget.checked; saveSettings() }}>
          <label for="forktimermusic">{t('fork.slides.timerMusic')}</label>
        </div>
        <div class="fork-music-style">
          <label for="forkmusicstyle">{t('fork.music.style')}</label>
          <div class="select is-small">
            <select id="forkmusicstyle" disabled={!$config.forkTimerMusic} value={$config.forkTimerMusicStyle} on:change={(e) => { const v = e.currentTarget.value; if (isTimerMusicStyle(v)) { $config.forkTimerMusicStyle = v; saveSettings(); previewTimerMusic(v) } }}>
              {#each TIMER_MUSIC_STYLES as musicStyle}<option value={musicStyle}>{t('fork.music.' + musicStyle)}</option>{/each}
            </select>
          </div>
          <button type="button" class="button is-small" disabled={!$config.forkTimerMusic} on:click={() => { previewTimerMusic($config.forkTimerMusicStyle) }}>▶ {t('fork.music.try')}</button>
          <button type="button" class="button is-small" title={t('fork.music.stop')} aria-label={t('fork.music.stop')} on:click={() => { stopTimerMusic() }}>■</button>
        </div>
        <div>
          <input type="checkbox" id="forkvotesound" class="is-checkradio" checked={$config.forkVoteSound} on:change={(e) => { $config.forkVoteSound = e.currentTarget.checked; saveSettings() }}>
          <label for="forkvotesound">{t('fork.slides.voteSound')}</label>
        </div>
        <div>
          <input type="checkbox" id="forkautofraction" class="is-checkradio" checked={$config.forkAutoFraction} on:change={(e) => { $config.forkAutoFraction = e.currentTarget.checked; saveSettings() }}>
          <label for="forkautofraction">{t('fork.editor.autoFraction')}</label>
        </div>
        <div class="fork-text-scale">
          <label for="forkslidetextscale">{t('fork.slides.textScale')}</label>
          <input type="range" id="forkslidetextscale" min="0.7" max="1.6" step="0.05" value={$config.forkSlideTextScale} on:change={(e) => { $config.forkSlideTextScale = Number(e.currentTarget.value); saveSettings() }} on:input={(e) => { $config.forkSlideTextScale = Number(e.currentTarget.value) }}>
          <span>{Math.round($config.forkSlideTextScale * 100)} %</span>
        </div>
      </div>
      <div class="is-title">{t('settings.katexStyle.title')}</div>
      <div class="katex-style-option">
        <input type="radio" name="katexstyle" id="katexstyledefault" class="is-checkradio" value="default" checked={!$config.katexSansSerif} on:click={() => { changeKatexStyle('default') }}>
        <label for="katexstyledefault">{t('settings.katexStyle.default')}</label>
        <span id="katex-example-default" class="katex-example"><span class="math-tex">f(x)=x^2+5x-2</span></span>
      </div>
      <div class="katex-style-option">
        <input type="radio" name="katexstyle" id="katexstylesansserif" class="is-checkradio" value="sansSerif" checked={$config.katexSansSerif} on:click={() => { changeKatexStyle('sansSerif') }}>
        <label for="katexstylesansserif">{t('settings.katexStyle.sansSerif')}</label>
        <span id="katex-example-sansserif" class="katex-example"><span class="math-tex">f(x)=x^2+5x-2</span></span>
      </div>
      <br>
      <div class="field is-horizontal">
        <div class="is-normal">
          <!-- eslint-disable-next-line svelte/no-at-html-tags -->
          {@html t('settings.defaultTime.label')}
        </div>
        <div class="field mx-2 valign-middle">
          <p class="control has-icons-left has-icons-right">
            <input type="number" class="input has-text-right" min="0" max="200" title={t('settings.defaultTime.unlimited')} value={$config.defaultSlideTime} on:input={handleDefaultTimeInput}>
            <span class="icon is-left"><i class="ri-timer-line"></i></span>
            <span class="icon is-right">s.</span>
          </p>
        </div>
      </div>
      <div class="is-title">{t('settings.startMessage.title')}</div>
      <input type="text" class="input is-link" id="messageFisrtSlide" placeholder={t('settings.startMessage.placeholder')}>
      <div class="is-title">{t('settings.defaultColors.title')}</div>
      <div class="field is-horizontal" id="defaultColors">
        <label for="defaultColor0" class="field-label">{t('settings.defaultColors.reset')}</label>
        <button class="button" id="defaultColor0" on:click={resetDefaultColors}>{t('settings.defaultColors.default')}</button>
        <label for="defaultColor1" class="field-label">A</label>
        <input type="color" id="defaultColor1" class="input is-link" value="#a8f9f9" on:change={(event) => handleColorChange(1, event)}>
        <label for="defaultColor2" class="field-label">B</label>
        <input type="color" id="defaultColor2" class="input is-link" value="#f9b7d8" on:change={(event) => handleColorChange(2, event)}>
        <label for="defaultColor3" class="field-label">C</label>
        <input type="color" id="defaultColor3" class="input is-link" value="#c5bcf8" on:change={(event) => handleColorChange(3, event)}>
        <label for="defaultColor4" class="field-label">D</label>
        <input type="color" id="defaultColor4" class="input is-link" value="#f8f596" on:change={(event) => handleColorChange(4, event)}>
      </div>
      <div class="is-title has-text-danger">{t('settings.reset.title')}</div>
      <div class="mb-2">{t('settings.reset.text')}</div>
      <button class="button is-danger" on:click={clearDatabase}>
        <i class="ri-delete-bin-line"></i>&nbsp;{t('settings.reset.button')}
      </button>
    </div>
  </div>
</div>
{/key}

<style>
  /* [fork Primaria] */
  .fork-disabled {
    opacity: 0.5;
  }

  .fork-text-scale {
    display: flex;
    align-items: center;
    gap: 0.6em;
    margin-top: 0.3em;
  }

  .fork-music-style {
    display: flex;
    align-items: center;
    gap: 0.5em;
    margin: 0.1em 0 0.3em 2.2em;
    flex-wrap: wrap;
  }

  .fork-text-scale input {
    flex: 1;
    max-width: 16em;
  }

  .is-title {
    font-weight: bold;
    margin-top: 0.6em;
    margin-bottom: 0.2em;
  }
  .is-horizontal {
    display: flex;
    flex-direction: row;
    align-items: center;
  }

  .katex-style-option {
    display: flex;
    align-items: center;
    gap: 0.6em;
  }

  .katex-example {
    color: #555;
  }

  /* Reprise de l'ancien public/css/qcmcam.css : palette de couleurs par défaut.
     :global() car la règle d'origine visait aussi #defaultColorsEditor, la même
     palette rendue par QCMEdition, où elle vit désormais en double. */
  :global(#defaultColors input) {
    width: 3em;
  }

  :global(#defaultColors label) {
    margin-left: 0.5em;
    display: flex;
    align-items: center;
    justify-content: center;
  }
</style>
