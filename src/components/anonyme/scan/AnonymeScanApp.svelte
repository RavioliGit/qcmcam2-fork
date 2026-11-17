<script lang="ts">
  // Sondage anonyme, page smartphone (anonyme-scan.html) — voir CLAUDE.md.
  //
  // Deux modes :
  //   - connecté : appairé à un ordinateur par QR code, le téléphone lit les
  //     cartes et lui envoie les lettres validées (protocole inchangé, cf.
  //     scanProtocol.ts) ; il télécommande aussi ses boutons.
  //   - autonome : aucun ordinateur, le téléphone affiche lui-même les
  //     statistiques en surimpression de l'image.
  //
  // Comme Scan.svelte (page téléphone du diaporama), camera.ts n'est pas
  // réutilisé — il est câblé sur un modèle desktop par deviceId, sans notion de
  // facingMode — mais markerdetection.ts l'est tel quel. À la différence de
  // Scan.svelte en revanche, aucun models/votes.ts ni models/question.ts ici :
  // detection.getResults() rend déjà des lettres validées, ce qui évite de
  // faire entrer Dexie dans ce bundle (cf. anonymeResults.ts).
  import { onDestroy, onMount } from 'svelte'
  import jsQR from 'jsqr'
  import detection from '../../../lib/ts/services/markerdetection'
  import { connectAsScanner, type ScanLink } from '../../../lib/ts/services/scanConnection'
  import type { AnswerLetter, ScanMessage } from '../../../lib/ts/services/scanProtocol'
  import { t, currentLocale, setLocale, type Locale } from '../../../lib/ts/services/i18n'
  import {
    loadAnonymeSettings, saveAnonymeSetting, readFlag, writeFlag,
    CAMERA_GRANTED_KEY, SHORTCUT_HINT_DISMISSED_KEY, type AnonymeSettings
  } from '../../../lib/ts/services/anonymeSettings'
  import { isLaunchedFromHomeScreen } from '../../../lib/ts/services/homeScreenShortcut'
  import { phoneCameraConstraints, resolutionLabel, startDetectLoop } from '../../../lib/ts/services/phoneCamera'
  import {
    AnonymeResults, emptyCounts, expectedIdsFor,
    ANONYME_SCAN_INTERVAL_MS, type LetterCounts
  } from '../../../lib/ts/services/anonymeResults'
  import AnonymeScanSetup from './AnonymeScanSetup.svelte'
  import AnonymeScanOverlay from './AnonymeScanOverlay.svelte'
  import AnonymeScanControls from './AnonymeScanControls.svelte'

  type Phase = 'setup' | 'scanning-qr' | 'connecting' | 'connected' | 'running' | 'rejected' | 'error' | 'disconnected'

  let settings: AnonymeSettings = loadAnonymeSettings()
  let phase: Phase = 'setup'
  let mode: 'standalone' | 'connected' = 'standalone'
  let permissionGranted = false
  let errorKey = ''
  // Bandeau « ajoutez cette page à votre écran d'accueil » de l'écran d'accueil :
  // cette page est faite pour être rouverte à chaque cours, autant qu'elle vive
  // sur l'écran d'accueil du téléphone comme ?view=scan (cf.
  // homeScreenShortcut.ts). Refus mémorisé en localStorage — définitif, pas par
  // session, sinon il reviendrait à chaque sondage.
  let showShortcutHint = false

  let videoElement: HTMLVideoElement
  let stream: MediaStream | undefined
  let wakeLock: WakeLockSentinel | undefined

  const results = new AnonymeResults()
  let questionIndex = 0
  let missingCount = 0
  /** Numéros imprimés (1-based) des cartes pas encore lues, triés */
  let missingIds: number[] = []
  let counts: LetterCounts = emptyCounts()
  /** true dès qu'une session de détection tourne (locale ou pilotée par le poste) */
  let started = false
  // Relecture d'une question déjà posée (bouton « question précédente », mode
  // autonome seulement, et seulement si un nombre de questions est annoncé —
  // à 0 question rien n'est conservé, il n'y a rien à revoir). Le scan est en
  // pause pendant ce temps et l'overlay montre les statistiques de la question
  // affichée ; repartir en avant relance le scan sur la suivante. Mêmes
  // sémantiques que le bouton « question précédente » du poste (AnonymeApp).
  let reviewing = false

  let link: ScanLink | undefined
  let sessionCode = ''
  // Dernière lettre effectivement transmise par marqueur : permet de renvoyer
  // un changement d'avis, pas seulement la première validation (même logique
  // que Scan.svelte).
  let sentValues = new Map<number, AnswerLetter>()

  /** Arrêt de la boucle d'analyse (cf. startDetectLoop), null tant qu'elle ne tourne pas */
  let stopDetectLoop: (() => void) | null = null
  /** Résolution réelle du flux caméra, affichée pour diagnostiquer une lecture de loin ratée */
  let resolution = ''
  let qrScanInterval: number | null = null
  let reconnectTimer: number | null = null
  let reconnectAttempt = 0
  const RECONNECT_BASE_DELAY_MS = 3000
  const RECONNECT_MAX_DELAY_MS = 15000
  const QR_SCAN_INTERVAL_MS = 250
  // Un QR se décode très bien en basse résolution, alors que getUserMedia sans
  // contrainte de taille peut négocier du 4K : relire une image pleine
  // résolution 4 fois par seconde suffit à figer la caméra sur un téléphone
  // modeste (cf. Scan.svelte, même plafond).
  const QR_SCAN_MAX_DIMENSION = 480

  $: isReset = settings.questionCount === 0
  // Le premier paramètre déclare la dépendance à la langue : t() n'est pas
  // réactif (cf. i18n.ts).
  $: statusText = buildStatus($currentLocale, phase, mode, questionIndex, reviewing)
  // En relecture, le scan est en pause : le bandeau ne doit pas rester vert,
  // sinon on croirait que les cartes sont encore lues.
  $: statusOk = (phase === 'running' && !reviewing) || phase === 'connected'
  // Bouton « question précédente » : en mode connecté il télécommande celui du
  // poste, en autonome il pilote la relecture locale. Jamais sur la première
  // question, et jamais avec le réglage « 0 question » du mode autonome, qui ne
  // conserve rien (côté poste, ce réglage laisse questionIndex à 0, la
  // condition suffit donc là aussi).
  $: canGoPrev = questionIndex > 0 && (mode === 'connected' || settings.questionCount > 0)
  $: errorText = errorKey === '' ? '' : tr($currentLocale, errorKey)

  function tr (_locale: Locale, key: string, params?: Record<string, string | number>): string {
    return t(key, params)
  }

  function buildStatus (locale: Locale, current: Phase, currentMode: string, question: number, review: boolean): string {
    switch (current) {
      case 'scanning-qr': return tr(locale, 'anonyme.scan.aimQrCode')
      case 'connecting': return tr(locale, 'anonyme.scan.connecting')
      // Rien à dire : appairé mais scan à l'arrêt côté poste. Un message
      // « en attente du démarrage sur l'ordinateur » serait faux — le gros
      // bouton au centre de l'écran suffit, et il démarre le scan d'ici.
      case 'connected': return ''
      case 'disconnected': return tr(locale, 'anonyme.scan.disconnectedReconnecting')
      case 'rejected': return tr(locale, 'anonyme.scan.rejected')
      case 'error': return tr(locale, 'anonyme.scan.connectError')
      case 'running':
        if (review) return tr(locale, 'anonyme.scan.review', { n: question + 1 })
        return currentMode === 'connected'
          ? tr(locale, 'anonyme.scan.connected')
          : tr(locale, 'anonyme.scan.standalone') + ' — ' + tr(locale, 'anonyme.scan.question', { n: question + 1 })
      default: return ''
    }
  }

  onMount(() => {
    setLocale(settings.locale)
    // Les numéros dessinés sur l'image trahiraient qui a répondu quoi : cette
    // page est toujours anonyme, l'écran du téléphone étant souvent visible de
    // tous quand il circule dans la salle.
    detection.showMarkerIds = false
    showShortcutHint = !isLaunchedFromHomeScreen() && !readFlag(SHORTCUT_HINT_DISMISSED_KEY)
    void bootstrap()
  })

  function dismissShortcutHint (): void {
    showShortcutHint = false
    writeFlag(SHORTCUT_HINT_DISMISSED_KEY, true)
  }

  async function bootstrap (): Promise<void> {
    permissionGranted = await probeCameraPermission()
    const hash = window.location.hash.replace('#', '').trim().toUpperCase()
    if (/^[A-Z0-9]{6}$/.test(hash)) {
      sessionCode = hash
      mode = 'connected'
      if (await openCamera()) await connectToHost()
      return
    }
    phase = 'setup'
  }

  /**
   * L'invite native n'est déclenchée que par getUserMedia : ce test sert
   * uniquement à décider s'il faut proposer le bouton « autoriser la caméra ».
   * navigator.permissions ne connaît 'camera' que sur Chromium, d'où le repli
   * sur un drapeau posé après le premier accès réussi.
   */
  async function probeCameraPermission (): Promise<boolean> {
    try {
      const status = await navigator.permissions?.query({ name: 'camera' as PermissionName })
      if (status !== undefined) return status.state === 'granted'
    } catch (e) { /* 'camera' non supporté : repli ci-dessous */ }
    return readFlag(CAMERA_GRANTED_KEY)
  }

  // Relance la lecture si le navigateur l'a mise en pause de lui-même (écran
  // verrouillé, appli passée en arrière-plan) — écouté sur visibilitychange et
  // rappelé à chaque tick en garde-fou, comme dans Scan.svelte.
  function resumeVideoIfPaused (): void {
    if (videoElement?.paused === true) {
      videoElement.play().catch(() => {})
    }
  }

  async function openCamera (): Promise<boolean> {
    if (stream !== undefined) return true
    try {
      stream = await navigator.mediaDevices.getUserMedia(phoneCameraConstraints())
    } catch (e) {
      errorKey = 'anonyme.scan.cameraError'
      phase = 'setup'
      return false
    }
    errorKey = ''
    permissionGranted = true
    writeFlag(CAMERA_GRANTED_KEY, true)
    videoElement.srcObject = stream
    // Explicite plutôt que le seul attribut autoplay : Firefox Android ne
    // démarre pas toujours la lecture quand srcObject est assigné par JS après
    // le montage (cf. Scan.svelte).
    try {
      await videoElement.play()
    } catch (e) { /* best-effort */ }
    document.addEventListener('visibilitychange', resumeVideoIfPaused)
    detection.start(videoElement)
    try {
      wakeLock = await navigator.wakeLock?.request('screen')
    } catch (e) { /* best-effort : API absente ou refusée */ }
    return true
  }

  // --- Appairage ------------------------------------------------------------

  async function startQrScan (): Promise<void> {
    if (!(await openCamera())) return
    mode = 'connected'
    phase = 'scanning-qr'
    scanQrCodeLoop()
  }

  /**
   * Extrait le code d'appairage d'un QR décodé : le poste encode l'URL
   * complète (…/anonyme-scan.html#CODE), donc tout ce qui suit le dernier '#'.
   * Un QR sans rapport est simplement ignoré, le scan continue.
   */
  function extractSessionCode (text: string): string | undefined {
    const trimmed = text.trim()
    const afterHash = trimmed.includes('#') ? trimmed.slice(trimmed.lastIndexOf('#') + 1) : trimmed
    const code = afterHash.toUpperCase()
    return /^[A-Z0-9]{6}$/.test(code) ? code : undefined
  }

  function scanQrCodeLoop (): void {
    // Canvas dédié, créé en JS : surtout pas #cameraCopy, qui appartient à
    // markerdetection.ts.
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context === null) return
    qrScanInterval = window.setInterval(() => {
      resumeVideoIfPaused()
      if (videoElement.readyState !== videoElement.HAVE_ENOUGH_DATA) return
      const videoWidth = videoElement.videoWidth
      const videoHeight = videoElement.videoHeight
      if (videoWidth === 0 || videoHeight === 0) return
      const scale = Math.min(1, QR_SCAN_MAX_DIMENSION / Math.max(videoWidth, videoHeight))
      canvas.width = Math.round(videoWidth * scale)
      canvas.height = Math.round(videoHeight * scale)
      context.drawImage(videoElement, 0, 0, canvas.width, canvas.height)
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
      const result = jsQR(imageData.data, imageData.width, imageData.height)
      if (result === null) return
      const code = extractSessionCode(result.data)
      if (code === undefined) return
      stopQrScan()
      sessionCode = code
      void connectToHost()
    }, QR_SCAN_INTERVAL_MS)
  }

  function stopQrScan (): void {
    if (qrScanInterval === null) return
    window.clearInterval(qrScanInterval)
    qrScanInterval = null
  }

  function scheduleReconnect (): void {
    if (reconnectTimer !== null) return
    const delay = Math.min(RECONNECT_BASE_DELAY_MS * (2 ** reconnectAttempt), RECONNECT_MAX_DELAY_MS)
    reconnectAttempt += 1
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null
      void connectToHost()
    }, delay)
  }

  async function connectToHost (): Promise<void> {
    phase = 'connecting'
    try {
      const result = await connectAsScanner(sessionCode)
      link = result.link
      phase = 'connected'
      reconnectAttempt = 0
      link.onStatus((status) => {
        if (status !== 'disconnected') return
        phase = 'disconnected'
        scheduleReconnect()
      })
      link.onMessage(handleHostMessage)
      startTicking()
    } catch (e) {
      // Une fermeture avant ouverture = poste déjà occupé par un autre
      // téléphone (cf. hostSession) — souvent une simple question de timing,
      // d'où la nouvelle tentative dans les deux cas.
      phase = e instanceof Error && e.message === 'closed-before-open' ? 'rejected' : 'error'
      scheduleReconnect()
    }
  }

  function handleHostMessage (msg: ScanMessage): void {
    if (msg.type === 'session') {
      questionIndex = msg.question
      if (msg.arucoSet !== undefined) detection.setArucoSet(msg.arucoSet)
      // expectedIds.length porte déjà le nombre de participants : rien à
      // ajouter au protocole pour l'afficher côté téléphone.
      settings.participants = msg.expectedIds.length
      sentValues = new Map()
      detection.startSession(msg.expectedIds)
      started = true
      phase = 'running'
    } else if (msg.type === 'sessionEnd') {
      detection.stopSession()
      started = false
      phase = 'connected'
    }
  }

  // --- Mode autonome --------------------------------------------------------

  async function startStandalone (): Promise<void> {
    if (!(await openCamera())) return
    mode = 'standalone'
    questionIndex = 0
    results.clear()
    startQuestion()
    phase = 'running'
    startTicking()
  }

  function startQuestion (): void {
    results.ensure(questionIndex)
    detection.startSession(expectedIdsFor(settings.participants))
    started = true
    refreshDerived()
  }

  function onNext (): void {
    if (mode === 'connected') {
      link?.send({ v: 1, type: 'command', command: 'next' })
      return
    }
    if (settings.questionCount === 0) {
      // « 0 question » : rien n'est conservé, on repart d'une ardoise vierge.
      results.clear()
      questionIndex = 0
    } else {
      questionIndex += 1
      // Question déjà scannée (on remonte le fil d'une relecture) : on se
      // contente d'afficher ses résultats. Relancer un scan ici effacerait
      // l'accumulateur de marqueurs et redemanderait à toute la classe de
      // relever ses cartes pour une question déjà dépouillée. Le scan ne
      // reprend qu'en arrivant sur une question encore vierge.
      if (results.answersOf(questionIndex).size > 0) {
        reviewing = true
        refreshDerived()
        return
      }
    }
    reviewing = false
    startQuestion()
    // Sans effet en scan normal (le minuteur tourne déjà), indispensable au
    // retour d'une relecture, qui l'avait arrêté.
    startTicking()
  }

  /**
   * Revient sur la question précédente pour en revoir les statistiques : le
   * scan se met en pause (rien n'est perdu, les résultats vivent dans
   * `results`), et « question suivante » repart de la question affichée, donc
   * relance un scan sur celle d'après.
   */
  function onPrevQuestion (): void {
    if (mode === 'connected') {
      // Le poste reste la seule source de vérité : il recule d'une question et
      // arrête son scan, ce qui nous revient sous forme de `sessionEnd`.
      link?.send({ v: 1, type: 'command', command: 'prev' })
      return
    }
    if (questionIndex === 0) return
    stopTicking()
    detection.stopSession()
    reviewing = true
    questionIndex -= 1
    refreshDerived()
  }

  function onStats (): void {
    link?.send({ v: 1, type: 'command', command: 'stats' })
  }

  function onStartRemote (): void {
    link?.send({ v: 1, type: 'command', command: 'start' })
  }

  // --- Boucle de détection --------------------------------------------------

  function startTicking (): void {
    if (stopDetectLoop !== null) return
    stopDetectLoop = startDetectLoop(tick, ANONYME_SCAN_INTERVAL_MS)
  }

  function refreshDerived (): void {
    counts = results.countsOf(questionIndex)
  }

  function tick (): void {
    resumeVideoIfPaused()
    resolution = resolutionLabel(videoElement)
    if (detection.detect() === undefined || !started) return
    // Les numéros des cartes qui MANQUENT, eux, ne trahissent aucun vote (c'est
    // au contraire l'inverse de l'information dessinée sur l'image, que
    // showMarkerIds = false supprime) : ils disent seulement qui n'a pas encore
    // voté, ce qu'il faut bien savoir pour relancer les bons élèves. L'overlay
    // ne les affiche que quand il en reste peu, sinon la liste est illisible.
    // getMissing() rend des ids ArUco bruts (0-based) : +1 pour retrouver le
    // numéro imprimé sur la carte physique (cf. anonymeResults.ts, même
    // conversion que Scan.svelte).
    const missing = detection.getMissing()
    missingCount = missing.length
    missingIds = missing.map((id) => id + 1).sort((a, b) => a - b)
    const validated = detection.getResults()
    if (mode === 'standalone') {
      if (results.merge(questionIndex, validated)) refreshDerived()
      return
    }
    sendNewVotes(validated)
  }

  function sendNewVotes (validated: Record<number, string>): void {
    if (link === undefined) return
    const toSend: Record<number, AnswerLetter> = {}
    let hasNew = false
    for (const [key, letter] of Object.entries(validated)) {
      if (letter !== 'A' && letter !== 'B' && letter !== 'C' && letter !== 'D') continue
      const id = Number(key)
      if (sentValues.get(id) === letter) continue
      toSend[id] = letter
      sentValues.set(id, letter)
      hasNew = true
    }
    if (hasNew) link.send({ v: 1, type: 'votes', question: questionIndex, votes: toSend })
  }

  // --- Réglages -------------------------------------------------------------

  function onLocaleChange (locale: Locale): void {
    settings.locale = locale
    setLocale(locale)
    saveAnonymeSetting('locale', locale)
  }

  function onParticipantsChange (value: number): void {
    settings.participants = value
    saveAnonymeSetting('participants', value)
  }

  function onQuestionCountChange (value: number): void {
    settings.questionCount = value
    saveAnonymeSetting('questionCount', value)
  }

  function backToSetup (): void {
    stopTicking()
    detection.stopSession()
    started = false
    reviewing = false
    link?.destroy()
    link = undefined
    sessionCode = ''
    phase = 'setup'
  }

  function stopTicking (): void {
    if (stopDetectLoop === null) return
    stopDetectLoop()
    stopDetectLoop = null
  }

  function cleanup (): void {
    stopTicking()
    stopQrScan()
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
    document.removeEventListener('visibilitychange', resumeVideoIfPaused)
    detection.stop()
    detection.stopSession()
    stream?.getTracks().forEach((track) => { track.stop() })
    void wakeLock?.release()
    link?.destroy()
  }

  onDestroy(cleanup)
</script>

<svelte:window on:beforeunload={cleanup} />

<div class="anon-scan-page">
  <!-- svelte-ignore a11y-media-has-caption -->
  <video
    bind:this={videoElement}
    autoplay
    muted
    playsinline
    class={phase === 'scanning-qr' ? 'anon-scan-video' : 'is-hidden'}
  ></video>
  <!-- Toujours monté (cf. anonyme-scan.css) : markerdetection.ts le résout par
       son id et une frame peut être en vol au moment d'un changement d'écran. -->
  <canvas id="cameraCopy" class="anon-scan-canvas" class:is-hidden={phase === 'setup' || phase === 'scanning-qr'}></canvas>

  {#if phase === 'scanning-qr'}
    <div class="anon-scan-viewfinder"></div>
  {/if}

  {#if phase === 'setup'}
    <AnonymeScanSetup
      {permissionGranted}
      participants={settings.participants}
      questionCount={settings.questionCount}
      {errorText}
      onRequestPermission={() => { void openCamera() }}
      onScanQr={() => { void startQrScan() }}
      onStart={() => { void startStandalone() }}
      {onParticipantsChange}
      {onQuestionCountChange}
      {onLocaleChange}
      {showShortcutHint}
      onDismissShortcutHint={dismissShortcutHint}
    />
  {:else}
    <AnonymeScanOverlay
      {statusText}
      {statusOk}
      {missingCount}
      {missingIds}
      showMissing={started && !reviewing}
      showStats={mode === 'standalone' && started}
      {counts}
      participants={settings.participants}
      {resolution}
    />

    {#if mode === 'connected' && phase === 'connected'}
      <div class="anon-scan-start-overlay">
        <button class="anon-scan-start-btn" on:click={onStartRemote} aria-label={t('anonyme.scan.start')}>
          <i class="ri-play-fill"></i>
        </button>
      </div>
    {/if}

    <!-- En mode connecté, la barre reste en place même scan à l'arrêt : ses
         boutons télécommandent le poste, il n'y a aucune raison de les retirer
         entre deux questions (et « question suivante » relance le scan de
         lui-même côté poste). En mode autonome elle n'a de sens qu'une fois une
         session lancée. -->
    {#if mode === 'connected' ? phase === 'running' || phase === 'connected' : started}
      <AnonymeScanControls
        connected={mode === 'connected'}
        {isReset}
        {onStats}
        {onNext}
        onBack={backToSetup}
        onPrev={canGoPrev ? onPrevQuestion : undefined}
      />
    {/if}
  {/if}
</div>

<style>
  .anon-scan-viewfinder {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(70vw, 70vh);
    height: min(70vw, 70vh);
    border: 3px solid rgba(255, 255, 255, 0.85);
    border-radius: 12px;
    box-shadow: 0 0 0 999px rgba(0, 0, 0, 0.35);
    pointer-events: none;
  }
  .anon-scan-start-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  /* Disque plein, sans bordure. Largeur et hauteur explicites (et line-height: 1
     sur l'icône) : sans elles, l'interligne de la police d'icônes rendait la
     boîte plus haute que large, donc un ovale. */
  .anon-scan-start-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 5.5em;
    height: 5.5em;
    border: none;
    border-radius: 50%;
    background: #8BD7D2;
    color: #101418;
  }
  .anon-scan-start-btn i {
    font-size: 3.4em;
    line-height: 1;
  }
  .anon-scan-start-btn:active {
    background: #6fc3be;
  }
</style>
