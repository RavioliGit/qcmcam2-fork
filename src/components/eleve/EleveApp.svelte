<script lang="ts">
  import { onMount } from 'svelte'
  import { parseEleveLinkFromUrl, eleveLinkKey, type EleveLink } from '../../lib/ts/models/eleveLink'
  import { getFile, isAllowedInstance } from '../../lib/ts/services/library/webdav'
  import { validateQcmContent, type QcmPreviewData } from '../../lib/ts/services/library/qcmContent'
  import { LibraryError } from '../../lib/ts/services/library/types'
  import { toEleveQuestions, type EleveQuestion } from '../../lib/ts/services/eleveQcm'
  import { saveAttempt, listAttempts, type EleveAttempt, type EleveQcmFormat } from '../../lib/ts/services/eleveStorage'
  import { t, currentLocale, detectLocale, setLocale, LOCALES, type Locale } from '../../lib/ts/services/i18n'
  import EleveLanding from './EleveLanding.svelte'
  import EleveQuiz from './EleveQuiz.svelte'
  import EleveResult from './EleveResult.svelte'
  import EleveHistory from './EleveHistory.svelte'
  import EleveSettings from './EleveSettings.svelte'

  type Tab = 'qcm' | 'history' | 'settings'
  type QcmPhase = 'landing' | 'loading' | 'quiz' | 'result' | 'error'

  let tab: Tab = 'qcm'
  let phase: QcmPhase = 'landing'
  let link: EleveLink | null = null
  let invalidLink = false
  let errorMessage = ''
  let offlineFallbackMessage = ''
  let qcmName = ''
  let questions: EleveQuestion[] = []
  let rawContent = ''
  let format: EleveQcmFormat = 'markdown'
  let score = 0
  let total = 0
  let attempts: EleveAttempt[] = []

  // Pas de config store côté élève (voir main-eleve.ts) : préférence de
  // langue persistée directement en localStorage, prioritaire sur la
  // détection navigateur.
  const LOCALE_STORAGE_KEY = 'qcmcam2-eleve-locale'

  function storedLocale (): Locale | null {
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY)
    return LOCALES.find((l) => l.code === raw)?.code ?? null
  }

  function handleLanguageChange (event: Event): void {
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    const locale = target.value as Locale
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    setLocale(locale)
  }

  onMount(() => {
    setLocale(storedLocale() ?? detectLocale())
    const parsed = parseEleveLinkFromUrl(window.location.href)
    if (parsed === null) {
      invalidLink = true
      return
    }
    if (!isAllowedInstance(parsed.instance)) {
      invalidLink = true
      errorMessage = t('library.error.instanceNotAllowed')
      return
    }
    link = parsed
    qcmName = parsed.name !== '' ? parsed.name : t('eleve.loading')
    void refreshAttempts()
  })

  async function refreshAttempts (): Promise<void> {
    attempts = await listAttempts()
  }

  function basename (path: string): string {
    const parts = path.split('/')
    return parts[parts.length - 1] ?? path
  }

  async function loadAndStart (currentLink: EleveLink, fallback?: { content: string, format: EleveQcmFormat }): Promise<void> {
    phase = 'loading'
    errorMessage = ''
    offlineFallbackMessage = ''
    try {
      const text = await getFile({ mode: 'share', instance: currentLink.instance, token: currentLink.token }, currentLink.path)
      startQuiz(currentLink, text, validateQcmContent(text, basename(currentLink.path)))
    } catch (e) {
      if (fallback !== undefined) {
        offlineFallbackMessage = t('eleve.history.offlineFallback')
        startQuiz(currentLink, fallback.content, validateQcmContent(fallback.content, basename(currentLink.path)))
        return
      }
      errorMessage = e instanceof LibraryError ? e.message : t('library.error.network')
      phase = 'error'
    }
  }

  function startQuiz (currentLink: EleveLink, text: string, parsed: QcmPreviewData): void {
    link = currentLink
    qcmName = parsed.name
    rawContent = text
    format = parsed.format
    questions = toEleveQuestions(parsed)
    phase = 'quiz'
  }

  function onStart (): void {
    if (link === null) return
    void loadAndStart(link)
  }

  async function onFinished (event: CustomEvent<{ score: number, total: number }>): Promise<void> {
    score = event.detail.score
    total = event.detail.total
    if (link !== null) {
      await saveAttempt({
        qcmKey: eleveLinkKey(link),
        qcmName,
        link,
        date: Date.now(),
        score,
        total,
        rawContent,
        format
      })
      await refreshAttempts()
    }
    phase = 'result'
  }

  function onRetry (): void {
    if (link === null) return
    void loadAndStart(link)
  }

  function onShowHistory (): void {
    tab = 'history'
  }

  function onHistoryRetry (event: CustomEvent<EleveAttempt>): void {
    const attempt = event.detail
    tab = 'qcm'
    void loadAndStart(attempt.link, { content: attempt.rawContent, format: attempt.format })
  }

  function onHistoryBack (): void {
    tab = 'qcm'
  }

  function onHistoryDeleted (): void {
    void refreshAttempts()
  }

  function onSettingsCleared (): void {
    void refreshAttempts()
  }
</script>

{#key $currentLocale}
<div class="eleve-app">
  {#if invalidLink}
    <div class="eleve-error">
      <p class="has-text-danger">{errorMessage !== '' ? errorMessage : t('eleve.error.invalidLink')}</p>
    </div>
  {:else}
    <nav class="eleve-tabs">
      <button class="eleve-tab {tab === 'qcm' ? 'is-active' : ''}" on:click={() => { tab = 'qcm' }}>{t('eleve.landing.startTab')}</button>
      <button class="eleve-tab {tab === 'history' ? 'is-active' : ''}" on:click={onShowHistory}>{t('eleve.landing.historyTab')}</button>
      <button class="eleve-tab eleve-tab-icon {tab === 'settings' ? 'is-active' : ''}" title={t('eleve.settings.tab')} aria-label={t('eleve.settings.tab')} on:click={() => { tab = 'settings' }}>
        <i class="ri-settings-3-line"></i>
      </button>
      <div class="eleve-lang select">
        <select value={$currentLocale} on:change={handleLanguageChange} aria-label={t('eleve.language.label')}>
          {#each LOCALES as locale (locale.code)}
            <option value={locale.code}>{locale.name}</option>
          {/each}
        </select>
      </div>
    </nav>
    {#if tab === 'history'}
      <EleveHistory {attempts} on:retry={onHistoryRetry} on:back={onHistoryBack} on:deleted={onHistoryDeleted} />
    {:else if tab === 'settings'}
      <EleveSettings on:cleared={onSettingsCleared} />
    {:else if phase === 'landing'}
      <EleveLanding {qcmName} on:start={onStart} />
    {:else if phase === 'loading'}
      <p class="eleve-loading">{t('eleve.loading')}</p>
    {:else if phase === 'error'}
      <div class="eleve-error">
        <p class="has-text-danger">{errorMessage}</p>
        <button class="button" on:click={onStart}>{t('eleve.landing.start')}</button>
      </div>
    {:else if phase === 'quiz'}
      {#if offlineFallbackMessage !== ''}
        <p class="eleve-offline-warning">{offlineFallbackMessage}</p>
      {/if}
      <EleveQuiz {questions} on:finished={onFinished} />
    {:else if phase === 'result'}
      <EleveResult {score} {total} on:retry={onRetry} on:history={onShowHistory} />
    {/if}
  {/if}
</div>
{/key}
