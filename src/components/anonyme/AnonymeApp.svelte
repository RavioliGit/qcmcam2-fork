<script lang="ts">
  // Sondage anonyme, poste enseignant (anonyme.html) — voir CLAUDE.md.
  //
  // Version dépouillée du diaporama : aucun QCM, aucune classe, aucun élève,
  // rien d'enregistré. Seulement des numéros de cartes (éventuellement masqués),
  // une question courante et la répartition des lettres. D'où l'absence totale
  // de store.ts/storage.ts dans ce bundle : les réglages vivent en localStorage
  // (anonymeSettings.ts) et les résultats en mémoire volatile
  // (anonymeResults.ts).
  //
  // La détection ArUco, la caméra et le lien WebRTC sont en revanche ceux de
  // l'appli enseignant, réutilisés tels quels.
  import { onDestroy, onMount } from 'svelte'
  import QRCode from 'qrcode'
  import camera from '../../lib/ts/services/camera'
  import detection from '../../lib/ts/services/markerdetection'
  import { t, currentLocale, setLocale, type Locale } from '../../lib/ts/services/i18n'
  import {
    loadAnonymeSettings, saveAnonymeSetting, type AnonymeSettings
  } from '../../lib/ts/services/anonymeSettings'
  import {
    AnonymeResults, emptyCounts, expectedIdsFor,
    ANONYME_AUTO_STOP_DELAY_MS, ANONYME_DETECT_THROTTLE_MS, ANONYME_TICK_MS,
    type Letter, type LetterCounts
  } from '../../lib/ts/services/anonymeResults'
  import {
    initAnonymeCamera, selectCamera, selectResolution, currentDeviceId,
    resolutionChoices, type ResolutionChoice
  } from '../../lib/ts/services/anonymeCamera'
  import { hostSession, type HostSession, type ScanLink } from '../../lib/ts/services/scanConnection'
  import { generateSessionCode, type ScanMessage } from '../../lib/ts/services/scanProtocol'
  import AnonymeHeader from './AnonymeHeader.svelte'
  import AnonymeSettingsBar from './AnonymeSettings.svelte'
  import AnonymeCamera from './AnonymeCamera.svelte'
  import AnonymeVoters from './AnonymeVoters.svelte'
  import AnonymeStats from './AnonymeStats.svelte'
  import AnonymeQuestionBar from './AnonymeQuestionBar.svelte'
  import ScanPairingStatus from '../show/ScanPairingStatus.svelte'

  let settings: AnonymeSettings = loadAnonymeSettings()
  let cameras: Array<[string, string, number]> = []
  let resolutions: ResolutionChoice[] = []

  let videoElement: HTMLVideoElement | undefined
  let scanning = false
  let errorKey = ''

  const results = new AnonymeResults()
  let questionIndex = 0
  let statsVisible = false
  // Dérivés de `results`, rafraîchis explicitement : AnonymeResults est une
  // classe mutable, un bloc $: ne se recalculerait pas tout seul à chaque
  // fusion (cf. la règle « mutate array => $store = $store » de CLAUDE.md).
  let voted = new Set<number>()
  let votedCount = 0
  let counts: LetterCounts = emptyCounts()

  let tickTimer: number | null = null
  let autoStopTimer: number | null = null
  let lastDetectAt = 0

  let host: HostSession | undefined
  let link: ScanLink | undefined
  let pairingStarting = false
  let sessionCode = ''
  let qrDataUrl = ''
  let linkStatus: 'idle' | 'connecting' | 'connected' | 'disconnected' = 'idle'

  // Un téléphone appairé prend le relais de la webcam : c'est lui qui lit les
  // cartes et envoie les lettres déjà validées.
  $: usePhone = linkStatus === 'connected'
  $: canScan = usePhone || cameras.length > 0
  // Le premier paramètre n'est là que pour déclarer la dépendance à la langue
  // courante : t() n'est pas réactif (cf. i18n.ts).
  $: statusText = buildStatus($currentLocale, usePhone, scanning, votedCount, settings.participants)
  $: errorText = errorKey === '' ? '' : tr($currentLocale, errorKey)

  function tr (_locale: Locale, key: string, params?: Record<string, string | number>): string {
    return t(key, params)
  }

  function buildStatus (locale: Locale, phone: boolean, isScanning: boolean, count: number, total: number): string {
    if (phone) return tr(locale, 'anonyme.status.phoneMode')
    if (!isScanning) return tr(locale, 'anonyme.status.waiting')
    if (count >= total) return tr(locale, 'anonyme.status.complete')
    return tr(locale, 'anonyme.status.scanning')
  }

  function refreshDerived (): void {
    const answers: Map<number, Letter> = results.answersOf(questionIndex)
    voted = new Set(answers.keys())
    votedCount = answers.size
    counts = results.countsOf(questionIndex)
  }

  onMount(() => {
    setLocale(settings.locale)
    detection.showMarkerIds = !settings.anonymous
    // Avant tout camera.start() : passé ce point, c'est maximizeResolution()
    // qui impose la résolution native maximale (camera.ts).
    selectResolution(settings.cameraResolution)
    resolutions = resolutionChoices(t('anonyme.settings.resolution.max'))
    void refreshCameras()
  })

  async function refreshCameras (): Promise<void> {
    cameras = await initAnonymeCamera(settings.cameraDeviceId)
    if (cameras.length === 0) {
      errorKey = 'anonyme.error.noCamera'
      return
    }
    // Aucun choix mémorisé (ou caméra disparue) : refléter celui que camera.ts
    // a retenu de son côté, pour que le select ne reste pas vide.
    if (cameras.find(([id]) => id === settings.cameraDeviceId) === undefined) {
      settings.cameraDeviceId = currentDeviceId()
      saveAnonymeSetting('cameraDeviceId', settings.cameraDeviceId)
    }
  }

  function streamIsLive (): boolean {
    const source = videoElement?.srcObject
    if (!(source instanceof MediaStream)) return false
    return source.getVideoTracks().some((track) => track.readyState === 'live')
  }

  /**
   * Garantit un flux ouvert et une détection armée, sans rouvrir la caméra si
   * elle tourne déjà : camera.start() coupe les pistes puis renégocie tout
   * (maximizeResolution + lockFocus), ce qui coûterait une seconde à chaque
   * question.
   */
  async function ensureCameraOpen (): Promise<boolean> {
    if (videoElement === undefined) return false
    if (!streamIsLive() || !camera.isReady) {
      await camera.start(videoElement)
      if (!camera.isReady) {
        errorKey = 'anonyme.error.camera'
        return false
      }
    }
    errorKey = ''
    // detect() déréférence la source vidéo sans garde (markerdetection.ts) :
    // rien ne doit tourner tant que start() n'a pas renvoyé true.
    return detection.start(videoElement)
  }

  /**
   * (Ré)ouvre la caméra après un changement de réglage, et en profite pour
   * relever les résolutions réellement supportées et les libellés de caméras
   * (vides tant qu'aucune autorisation n'a été accordée). Volontairement
   * séparé de ensureCameraOpen : testResolutions() enchaîne quatre
   * applyConstraints, hors de question à chaque démarrage de scan.
   */
  async function configureCamera (): Promise<void> {
    if (videoElement === undefined) return
    await camera.start(videoElement)
    if (!camera.isReady) {
      errorKey = 'anonyme.error.camera'
      return
    }
    errorKey = ''
    detection.start(videoElement)
    await camera.testResolutions(videoElement)
    resolutions = resolutionChoices(t('anonyme.settings.resolution.max'))
    cameras = await initAnonymeCamera(settings.cameraDeviceId)
  }

  async function startScan (): Promise<void> {
    if (scanning) return
    results.ensure(questionIndex)
    detection.showMarkerIds = !settings.anonymous
    if (usePhone) {
      scanning = true
      sendSession()
      return
    }
    if (!(await ensureCameraOpen())) return
    detection.startSession(expectedIdsFor(settings.participants))
    lastDetectAt = 0
    scanning = true
    tickTimer = window.setInterval(tick, ANONYME_TICK_MS)
  }

  function tick (): void {
    const now = Date.now()
    // detect() recopie la frame et fait tourner ArUco dessus : coûteux en 4K,
    // donc au plus un appel par tranche de ANONYME_DETECT_THROTTLE_MS (même
    // garde-fou que le diaporama).
    if (now - lastDetectAt >= ANONYME_DETECT_THROTTLE_MS) {
      lastDetectAt = now
      const answers = detection.detect()
      if (answers !== undefined && results.merge(questionIndex, answers)) refreshDerived()
    }
    checkAutoStop()
  }

  /**
   * « Toutes les données reçues + 5 secondes ». Le critère porte sur les
   * résultats fusionnés, et non sur detection.allExpectedDetected() : en mode
   * téléphone, la détection du poste n'a aucune session en cours. Le scan
   * continue pendant le délai de grâce (un participant peut encore changer
   * d'avis), et le minuteur se désarme si une carte disparaît entre-temps.
   */
  function checkAutoStop (): void {
    if (!scanning) return
    if (votedCount >= settings.participants) {
      if (autoStopTimer === null) {
        autoStopTimer = window.setTimeout(() => {
          autoStopTimer = null
          stopScan()
        }, ANONYME_AUTO_STOP_DELAY_MS)
      }
    } else if (autoStopTimer !== null) {
      window.clearTimeout(autoStopTimer)
      autoStopTimer = null
    }
  }

  function stopLocalLoop (): void {
    if (tickTimer !== null) {
      window.clearInterval(tickTimer)
      tickTimer = null
    }
    if (autoStopTimer !== null) {
      window.clearTimeout(autoStopTimer)
      autoStopTimer = null
    }
    detection.stopSession()
    detection.stop()
  }

  function stopScan (): void {
    stopLocalLoop()
    if (usePhone) link?.send({ v: 1, type: 'sessionEnd', question: questionIndex })
    scanning = false
    // Le flux caméra reste ouvert volontairement : le rouvrir à chaque question
    // coûte une renégociation getUserMedia complète (maximizeResolution +
    // lockFocus), et la dernière image reste affichée. camera.stop() n'est
    // appelé qu'à la destruction de la page.
  }

  function toggleScan (): void {
    if (scanning) stopScan()
    else void startScan()
  }

  function onNextOrReset (): void {
    stopScan()
    if (settings.questionCount === 0) {
      // « 0 question » : rien à conserver, on repart d'une ardoise vierge.
      results.clear()
      questionIndex = 0
    } else {
      // Reste disponible au-delà du nombre annoncé : rien n'empêche de poser
      // une question de plus.
      questionIndex += 1
      results.ensure(questionIndex)
    }
    statsVisible = false
    refreshDerived()
    void startScan()
  }

  function onPrev (): void {
    if (questionIndex === 0) return
    stopScan()
    questionIndex -= 1
    refreshDerived()
  }

  // --- Réglages -------------------------------------------------------------

  function onLocaleChange (locale: Locale): void {
    settings.locale = locale
    setLocale(locale)
    saveAnonymeSetting('locale', locale)
    resolutions = resolutionChoices(t('anonyme.settings.resolution.max'))
  }

  function onAnonymousChange (value: boolean): void {
    settings.anonymous = value
    // Effet immédiat, y compris en plein scan : les numéros cessent d'être
    // dessinés sur l'image dès la frame suivante.
    detection.showMarkerIds = !value
    saveAnonymeSetting('anonymous', value)
  }

  function onParticipantsChange (value: number): void {
    settings.participants = value
    saveAnonymeSetting('participants', value)
  }

  function onQuestionCountChange (value: number): void {
    settings.questionCount = value
    saveAnonymeSetting('questionCount', value)
  }

  function onCameraChange (deviceId: string): void {
    settings.cameraDeviceId = deviceId
    selectCamera(deviceId)
    void configureCamera()
  }

  function onResolutionChange (value: string): void {
    settings.cameraResolution = value
    selectResolution(value)
    void configureCamera()
  }

  // --- Appairage smartphone -------------------------------------------------

  function sendSession (): void {
    link?.send({
      v: 1,
      type: 'session',
      expectedIds: expectedIdsFor(settings.participants),
      question: questionIndex,
      // Sans QCM ni bonne réponse : une seule lettre par carte, et un
      // changement d'avis est toujours accepté.
      multipleAnswerMode: false,
      changeOpinion: true,
      arucoSet: detection.getArucoSet()
    })
  }

  function handleScanMessage (msg: ScanMessage): void {
    if (msg.type === 'votes') {
      // Lot en retard (question déjà changée côté poste) : ignoré.
      if (msg.question !== questionIndex) return
      if (results.merge(questionIndex, msg.votes)) refreshDerived()
      checkAutoStop()
    } else if (msg.type === 'command') {
      if (msg.command === 'start') {
        if (!scanning) void startScan()
      } else if (msg.command === 'next') {
        onNextOrReset()
      } else if (msg.command === 'prev') {
        onPrev()
      } else if (msg.command === 'stats') {
        statsVisible = !statsVisible
      }
    }
  }

  async function togglePairing (): Promise<void> {
    if (host !== undefined) {
      closePairing()
      return
    }
    if (pairingStarting) return
    pairingStarting = true
    try {
      sessionCode = generateSessionCode()
      host = await hostSession(sessionCode)
      // URL construite relativement à la page courante (et non origin +
      // pathname comme dans Show.svelte) : le build utilise base: './', donc
      // l'appli peut vivre dans un sous-répertoire, et il faut ici changer de
      // fichier — pas rester sur la même page.
      qrDataUrl = await QRCode.toDataURL(new URL('anonyme-scan.html#' + sessionCode, window.location.href).href)
      linkStatus = 'connecting'
      host.onScannerConnected((newLink) => {
        link = newLink
        linkStatus = 'connected'
        newLink.onStatus((status) => {
          if (status !== 'disconnected') return
          linkStatus = 'disconnected'
          link = undefined
          if (scanning) stopScan()
        })
        newLink.onMessage(handleScanMessage)
        if (scanning) {
          // Un scan local était en cours : le téléphone prend le relais.
          stopLocalLoop()
          sendSession()
        }
      })
    } catch (e) {
      errorKey = 'anonyme.scan.connectError'
      closePairing()
    } finally {
      pairingStarting = false
    }
  }

  function closePairing (): void {
    host?.destroy()
    host = undefined
    link = undefined
    qrDataUrl = ''
    sessionCode = ''
    linkStatus = 'idle'
  }

  function cleanup (): void {
    stopLocalLoop()
    if (videoElement !== undefined) camera.stop(videoElement)
    closePairing()
  }

  onDestroy(cleanup)
</script>

<svelte:window on:beforeunload={cleanup} />

<div class="anon-page">
  <AnonymeHeader {onLocaleChange} />

  <AnonymeSettingsBar
    anonymous={settings.anonymous}
    participants={settings.participants}
    questionCount={settings.questionCount}
    {cameras}
    cameraDeviceId={settings.cameraDeviceId}
    {resolutions}
    cameraResolution={settings.cameraResolution}
    pairingActive={host !== undefined}
    disabled={scanning}
    {onAnonymousChange}
    {onParticipantsChange}
    {onQuestionCountChange}
    {onCameraChange}
    {onResolutionChange}
    onTogglePairing={() => { void togglePairing() }}
  />

  {#if host !== undefined}
    <div class="anon-pairing">
      <ScanPairingStatus status={linkStatus === 'idle' ? 'connecting' : linkStatus} {qrDataUrl} code={sessionCode} />
    </div>
  {/if}

  <div class="anon-zones">
    <AnonymeCamera
      bind:videoElement
      {scanning}
      {usePhone}
      {statusText}
      {errorText}
    />
    <div class="anon-side">
      <AnonymeVoters
        participants={settings.participants}
        anonymous={settings.anonymous}
        {voted}
        {votedCount}
      />
      <AnonymeStats {counts} visible={statsVisible} />
    </div>
  </div>

  <AnonymeQuestionBar
    {questionIndex}
    questionCount={settings.questionCount}
    {statsVisible}
    {scanning}
    {canScan}
    {onPrev}
    onNext={onNextOrReset}
    onToggleStats={() => { statsVisible = !statsVisible }}
    onToggleScan={toggleScan}
  />
</div>

<style>
  /* Colonne de droite de .anon-zones (anonyme.css) : votes reçus en haut,
     réponses dessous.
     Les votes prennent la hauteur de leur grille de cases (`auto`), les réponses
     tout le reste : c'est l'histogramme qu'on projette, il ne doit pas rester
     tassé en bas alors que la zone des votes garde du vide. Le `minmax(0, auto)`
     laisse malgré tout la première ligne se réduire quand les participants sont
     nombreux — sa grille de cases défile alors d'elle-même. */
  .anon-side {
    display: grid;
    grid-template-rows: minmax(0, auto) minmax(10em, 1fr);
    gap: 0.75em;
    min-height: 0;
  }
  .anon-pairing {
    display: flex;
    justify-content: flex-end;
    padding: 0.5em 0.75em 0;
  }
</style>
