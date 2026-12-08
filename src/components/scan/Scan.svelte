<script lang="ts">
  // Page téléphone du scan par smartphone — docs/specs/webrtc-remote-scan.md.
  // Réutilise telle quelle la pile de détection locale (markerdetection.ts +
  // aruco.js) : c'est elle qui porte "le même accumulateur" que le poste, exécutée
  // ici sur le flux caméra du téléphone. camera.ts n'est PAS réutilisé (câblé sur un
  // modèle desktop par sélection de deviceId, sans notion de facingMode — voir
  // CLAUDE.md) : acquisition directe via getUserMedia avec phoneCameraConstraints()
  // (caméra arrière, 1920x1080 demandé : sans taille, le téléphone ouvre en 640x480).
  import { onDestroy, onMount } from 'svelte'
  import jsQR from 'jsqr'
  import detection from '../../lib/ts/services/markerdetection'
  import Votes from '../../lib/ts/models/votes'
  import Question from '../../lib/ts/models/question'
  import { connectAsScanner, type ScanLink } from '../../lib/ts/services/scanConnection'
  import type { AnswerLetter, ScanCommand } from '../../lib/ts/services/scanProtocol'
  import { t, currentLocale, setLocale, LOCALES, type Locale } from '../../lib/ts/services/i18n'
  import { config } from '../../lib/ts/services/store'
  import { saveSettings } from '../../lib/ts/services/settings'
  import { playVoteSound } from '../../lib/ts/services/forkTimer'
  import { isLaunchedFromHomeScreen, shortcutInstructions } from '../../lib/ts/services/homeScreenShortcut'
  import { phoneCameraConstraints, resolutionLabel, startDetectLoop } from '../../lib/ts/services/phoneCamera'

  // 'scanning-qr' : page ouverte sans code de session dans le hash (raccourci
  // d'écran d'accueil pointant vers ?view=scan tout court, ou lien générique) — on
  // scanne nous-mêmes le QR affiché sur le poste plutôt que d'exiger un lien pré-rempli.
  // 'cameraError' distinct de 'error' : la caméra qui échoue (getUserMedia refusé/absent,
  // cf start()) n'a rien à voir avec une connexion au poste ratée (connectToHost) — la
  // seconde propose un bouton "rescanner le QR code" (rescanQrCode ci-dessous), la
  // première non (rescanner ne réglerait rien, aucune caméra à utiliser pour ça).
  type Phase = 'scanning-qr' | 'connecting' | 'connected' | 'rejected' | 'error' | 'cameraError' | 'disconnected'

  let phase: Phase = 'connecting'
  let errorMessage = ''
  let sessionCode = ''
  let validatedCount = 0
  let missingIds: number[] = []
  let wakeLockActive = false
  // Bandeau "Astuce : ajoutez cette page à votre écran d'accueil" — mécanisme
  // partagé avec la page smartphone du sondage anonyme, cf.
  // services/homeScreenShortcut.ts pour le pourquoi (pas de manifeste PWA, donc
  // pas de bouton "installer" programmable). Masqué d'emblée si déjà lancé
  // depuis un tel raccourci ou déjà fermé une fois
  // par cet appareil (sessionStorage aurait redemandé à chaque nouvelle connexion
  // téléphone/appairage - localStorage pour ne vraiment plus jamais le remontrer).
  let showShortcutHint = false
  const SHORTCUT_HINT_DISMISSED_KEY = 'QCMCamScanShortcutHintDismissed'
  // true dès qu'un premier message `session` est reçu — c'est le seul signal fiable
  // que le diaporama a réellement démarré (côté poste, sendSessionToScanner() ne
  // commence à envoyer qu'une fois startQCM() passé, cf Show.svelte). Avant ça, le
  // téléphone n'affiche que le bouton "Démarrer" plutôt que des compteurs de vote
  // qui n'auraient encore aucun sens (aucune session de détection active).
  let started = false
  // Réponse à un 'command'/'start' refusé côté poste (cf scanProtocol.ts,
  // CommandFailedMessage) : reste affiché quelques secondes sous le bouton
  // "Démarrer", qui lui ne disparaît pas puisque `started` ne passe jamais à
  // true dans ce cas (aucun message `session` ne suivra).
  let startFailedMessage = ''
  let startFailedTimer: ReturnType<typeof setTimeout> | undefined
  const START_FAILED_DISPLAY_MS = 6000

  let videoElement: HTMLVideoElement
  let stream: MediaStream | undefined
  let link: ScanLink | undefined
  /** Arrêt de la boucle d'analyse (cf. startDetectLoop), undefined tant qu'elle ne tourne pas */
  let stopDetectLoop: (() => void) | undefined
  /** Résolution réelle du flux caméra, affichée pour diagnostiquer une lecture de loin ratée */
  let resolution = ''
  let wakeLock: WakeLockSentinel | undefined

  let votesAccumulator: Votes | undefined
  let currentQuestionNumber = 0
  let changeOpinion = false
  // Dernière lettre effectivement envoyée par marqueur (pas juste "déjà envoyé une
  // fois") — un élève peut changer d'avis en cours de question si $config.changeOpinion
  // l'autorise (cf CLAUDE.md, section scan par smartphone) : il faut alors renvoyer la
  // nouvelle valeur, pas seulement la première validée. Réinitialisé à chaque nouveau
  // message `session` (nouvelle question).
  let sentValues = new Map<number, AnswerLetter>()

  const DETECT_INTERVAL_MS = 150
  // Reconnexion : tentatives répétées avec recul exponentiel plafonné, pas une
  // seule tentative — une session de classe dure facilement 30-45 min et un
  // aléa réseau isolé (bascule Wi-Fi/4G, mise en arrière-plan momentanée du
  // navigateur qui ralentit les timers JS, renégociation ICE) ne doit pas mettre
  // fin définitivement au scan. Se déclenche depuis N'IMPORTE QUELLE phase de
  // rupture (disconnected/rejected/error) : un rejet (hostSession, poste voit
  // encore l'ancien lien comme actif) n'est souvent qu'une histoire de timing —
  // le watchdog du poste (13 s, cf scanConnection.ts) finit par libérer le lien
  // rejeté, et une nouvelle tentative un peu plus tard aboutit normalement.
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined
  let reconnectAttempt = 0
  const RECONNECT_BASE_DELAY_MS = 3000
  const RECONNECT_MAX_DELAY_MS = 15000

  // Scan du QR code affiché sur le poste, directement dans la page (pas besoin de
  // l'appareil photo natif du téléphone) : tourne sur son propre minuteur pendant la
  // phase 'scanning-qr', indépendant de la boucle d'analyse des marqueurs (stopDetectLoop), qui ne
  // démarre qu'une fois réellement connecté (cf connectToHost).
  let qrScanInterval: ReturnType<typeof setInterval> | undefined
  const QR_SCAN_INTERVAL_MS = 250

  onMount(() => {
    sessionCode = window.location.hash.replace('#', '').trim().toUpperCase()
    const dismissed = localStorage.getItem(SHORTCUT_HINT_DISMISSED_KEY) === '1'
    showShortcutHint = !isLaunchedFromHomeScreen() && !dismissed
    void start()
  })

  function dismissShortcutHint (): void {
    showShortcutHint = false
    localStorage.setItem(SHORTCUT_HINT_DISMISSED_KEY, '1')
  }

  // Sélecteur de langue propre à cette page (l'élève/prof arrive directement ici
  // via QR code, jamais par ModalSettings.svelte — cf CLAUDE.md, la page Scan
  // n'affiche pas le header/nav de l'appli) : même mécanique de persistance que
  // ModalSettings (config + saveSettings), sur l'IndexedDB propre à cet appareil.
  function handleLanguageChange (event: Event): void {
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    const locale = target.value as Locale
    $config.language = locale
    setLocale(locale)
    saveSettings()
  }

  // Relance la lecture si le navigateur l'a mise en pause de son propre chef (écran
  // verrouillé, appli passée en arrière-plan puis reprise...) - écouté sur
  // visibilitychange, et rappelé aussi à chaque tick des boucles de scan (voir
  // scanQrCodeLoop/tick) en garde-fou supplémentaire, au cas où le navigateur ne
  // déclenche pas cet évènement dans tous les cas de figure.
  function resumeVideoIfPaused (): void {
    if (videoElement?.paused === true) {
      videoElement.play().catch(() => {})
    }
  }

  async function start (): Promise<void> {
    try {
      stream = await navigator.mediaDevices.getUserMedia(phoneCameraConstraints())
    } catch (e) {
      phase = 'cameraError'
      errorMessage = t('scan.cameraError')
      return
    }
    videoElement.srcObject = stream
    // Explicite plutôt que de compter sur le seul attribut autoplay : confirmé sur
    // un vrai Firefox Android (retour utilisateur, video.paused === true en console)
    // que la vidéo ne démarre pas toujours toute seule une fois srcObject assigné par
    // JS après le montage - Chrome, lui, s'en sort avec le seul attribut. Dégradation
    // silencieuse si le navigateur refuse malgré tout (l'attribut autoplay peut encore
    // réussir de son côté).
    try {
      await videoElement.play()
    } catch (e) { /* best-effort, cf commentaire ci-dessus */ }
    document.addEventListener('visibilitychange', resumeVideoIfPaused)
    detection.start(videoElement)

    // Best-effort : dégradation silencieuse si l'API n'est pas supportée (spec).
    try {
      wakeLock = await navigator.wakeLock?.request('screen')
      wakeLockActive = wakeLock !== undefined
      wakeLock?.addEventListener('release', () => { wakeLockActive = false })
    } catch (e) {
      wakeLockActive = false
    }

    if (sessionCode === '') {
      phase = 'scanning-qr'
      scanQrCodeLoop()
      return
    }
    await connectToHost()
  }

  // Extrait le code de pairage d'un texte de QR décodé : le QR affiché sur le poste
  // encode l'URL complète (origin + pathname + '?view=scan#CODE', cf Show.svelte
  // startScanSession), donc tout ce qui suit le dernier '#'. Validé contre la forme
  // produite par generateSessionCode() (scanProtocol.ts, 6 caractères) plutôt que
  // d'accepter n'importe quel texte scanné par erreur (un QR sans rapport ne doit pas
  // planter une tentative d'appairage, juste être ignoré et continuer de scanner).
  function extractSessionCode (text: string): string | undefined {
    const trimmed = text.trim()
    const afterHash = trimmed.includes('#') ? trimmed.slice(trimmed.lastIndexOf('#') + 1) : trimmed
    const code = afterHash.toUpperCase()
    if (!/^[A-Z0-9]{6}$/.test(code)) return undefined
    return code
  }

  // Plafond de résolution utilisé pour CE SEUL canvas de décodage QR (ni la vidéo
  // affichée à l'écran, ni le canvas d'ArUco de markerdetection.ts, inchangés) : un QR
  // se décode très bien à basse résolution, alors que getUserMedia({video:
  // {facingMode:'environment'}}) ne pose ici aucune contrainte de taille et Firefox a
  // la réputation de négocier une résolution native nettement plus élevée que Chrome
  // dans ce cas (les deux sont sujets aux mêmes caprices du pilote caméra du
  // téléphone, mais Firefox y est plus exposé, cf bug rapporté : "image figée" sur
  // Firefox uniquement). Relire une image pleine résolution via getImageData() +
  // jsQR() toutes les 250ms peut suffire à saturer le thread principal sur un
  // téléphone modeste, ce qui se voit côté utilisateur comme une caméra figée/bloquée
  // plutôt que comme une simple lenteur.
  const QR_SCAN_MAX_DIMENSION = 480

  function scanQrCodeLoop (): void {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context === null) return
    qrScanInterval = setInterval(() => {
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
      if (code === undefined) return // QR sans rapport : on continue de scanner
      if (qrScanInterval !== undefined) {
        clearInterval(qrScanInterval)
        qrScanInterval = undefined
      }
      sessionCode = code
      void connectToHost()
    }, QR_SCAN_INTERVAL_MS)
  }

  // Bouton manuel proposé sur les phases 'disconnected'/'rejected'/'error' (cf
  // template) : la reconnexion automatique (scheduleReconnect) réutilise indéfiniment
  // sessionCode, ce qui échoue si le poste a été relancé avec un nouveau QR entre-temps
  // (regenerateScanSession côté poste, cf Show.svelte/ScanPairingStatus.svelte — celui-ci
  // a déjà un bouton "Nouveau QR code" pour le même problème vu du poste, symétrique
  // manquant côté téléphone jusqu'ici) — seul un rechargement complet de la page
  // permettait jusqu'ici de revenir à la phase de scan du QR.
  function rescanQrCode (): void {
    if (reconnectTimer !== undefined) {
      clearTimeout(reconnectTimer)
      reconnectTimer = undefined
    }
    reconnectAttempt = 0
    link?.destroy()
    link = undefined
    started = false
    votesAccumulator = undefined
    sentValues = new Map()
    sessionCode = ''
    window.history.replaceState({}, '', '?view=scan')
    phase = 'scanning-qr'
    scanQrCodeLoop()
  }

  function scheduleReconnect (): void {
    if (reconnectTimer !== undefined) return
    const delay = Math.min(RECONNECT_BASE_DELAY_MS * (2 ** reconnectAttempt), RECONNECT_MAX_DELAY_MS)
    reconnectAttempt += 1
    reconnectTimer = setTimeout(() => {
      reconnectTimer = undefined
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
        if (status === 'disconnected') {
          phase = 'disconnected'
          scheduleReconnect()
        }
      })
      link.onMessage((msg) => {
        if (msg.type === 'session') {
          started = true
          if (msg.arucoSet !== undefined) detection.setArucoSet(msg.arucoSet)
          const question = new Question('')
          question.multipleAnswerMode = msg.multipleAnswerMode
          votesAccumulator = new Votes(msg.expectedIds.map((id) => id + 1))
          votesAccumulator.setQuestion(msg.question, question)
          currentQuestionNumber = msg.question
          changeOpinion = msg.changeOpinion
          sentValues = new Map()
          detection.startSession(msg.expectedIds)
        } else if (msg.type === 'sessionEnd') {
          detection.stopSession()
          votesAccumulator = undefined
        } else if (msg.type === 'commandFailed') {
          if (startFailedTimer !== undefined) clearTimeout(startFailedTimer)
          startFailedMessage = t('scan.startFailed')
          startFailedTimer = setTimeout(() => {
            startFailedMessage = ''
            startFailedTimer = undefined
          }, START_FAILED_DISPLAY_MS)
        }
      })
      if (stopDetectLoop === undefined) {
        stopDetectLoop = startDetectLoop(tick, DETECT_INTERVAL_MS)
      }
    } catch (e) {
      phase = e instanceof Error && e.message === 'closed-before-open' ? 'rejected' : 'error'
      errorMessage = phase === 'rejected'
        ? t('scan.rejected')
        : t('scan.connectError')
      scheduleReconnect()
    }
  }

  function tick (): void {
    resumeVideoIfPaused()
    resolution = resolutionLabel(videoElement)
    const mks = detection.detect()
    // getMissing() renvoie des ids ArUco bruts (0-based) : +1 pour le numéro imprimé
    // sur la carte (convention 1-based utilisée partout ailleurs, cf CLAUDE.md) — un
    // enseignant qui lit cette liste doit y retrouver le même numéro que sur la carte
    // physique de l'élève, pas l'id interne. Triée pour rester lisible d'un coup d'œil.
    missingIds = detection.getMissing().map((id) => id + 1).sort((a, b) => a - b)
    const previousCount = validatedCount
    validatedCount = Object.keys(detection.getResults()).length
    // [fork Primaria] «ding» al validar la respuesta de un alumno
    if (validatedCount > previousCount && $config.forkVoteSound) playVoteSound()
    if (mks === undefined || votesAccumulator === undefined || link === undefined) return
    const cleanMks: Record<number, string> = {}
    for (const [key, value] of Object.entries(mks)) {
      if (value !== '') cleanMks[Number(key)] = value
    }
    if (Object.keys(cleanMks).length === 0) return
    votesAccumulator.analyseAnswers(cleanMks, changeOpinion)
    // Votes.markersAnswers est Record<markerId, Record<questionNumber, record>>
    // (id de marqueur en clé externe, cf votes.ts et l'usage qu'en fait
    // slideMarkerSetAnswerState() dans Show.svelte) — PAS l'inverse.
    const toSend: Record<number, AnswerLetter> = {}
    let hasNew = false
    for (const markerId of votesAccumulator.markers) {
      const record = votesAccumulator.markersAnswers[markerId]?.[currentQuestionNumber]
      if (record === undefined || record.value.length === 0) continue
      const letter = record.value[0]
      if (letter !== 'A' && letter !== 'B' && letter !== 'C' && letter !== 'D') continue
      // Renvoyer non seulement la première validation, mais aussi tout
      // changement d'avis ultérieur (autorisé ou non par changeOpinion — le
      // poste réapplique de toute façon la même règle à la réception via
      // Votes.setAnswer, cf Show.svelte) : sentValues suit la dernière lettre
      // effectivement transmise, pas juste "déjà transmis une fois".
      if (sentValues.get(markerId) === letter) continue
      toSend[markerId - 1] = letter
      sentValues.set(markerId, letter)
      hasNew = true
    }
    if (hasNew) {
      link.send({ v: 1, type: 'votes', question: currentQuestionNumber, votes: toSend })
    }
  }

  // Télécommande : reprend côté téléphone les 3 actions les plus utilisées du poste
  // (diapo suivante, statistiques, bonne réponse) sans jamais connaître le contenu du
  // QCM — le poste exécute la même fonction que ses propres boutons (cf Show.svelte,
  // link.onMessage), le téléphone ne fait que transmettre la commande.
  function sendCommand (command: ScanCommand): void {
    link?.send({ v: 1, type: 'command', command })
  }

  function cleanup (): void {
    stopDetectLoop?.()
    stopDetectLoop = undefined
    if (qrScanInterval !== undefined) clearInterval(qrScanInterval)
    if (reconnectTimer !== undefined) clearTimeout(reconnectTimer)
    if (startFailedTimer !== undefined) clearTimeout(startFailedTimer)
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

<div class="scan-page">
  <video bind:this={videoElement} id="videotest" autoplay muted playsinline class={phase === 'scanning-qr' ? 'scan-qr-video' : 'is-hidden'}></video>
  <canvas id="cameraCopy" class="scan-canvas"></canvas>

  {#if phase === 'scanning-qr'}
    <div class="scan-qr-viewfinder"></div>
  {/if}

{#key $currentLocale}
  <div class="scan-lang-picker">
    <select value={$currentLocale} on:change={handleLanguageChange} aria-label={t('scan.language')}>
      {#each LOCALES as locale (locale.code)}
        <option value={locale.code}>{locale.name}</option>
      {/each}
    </select>
  </div>

  <div class="scan-overlay">
    {#if phase === 'scanning-qr'}
      <p>{t('scan.aimQrCode')}</p>
    {:else if phase === 'connecting'}
      <p>{t('scan.connecting')}</p>
    {:else if phase === 'connected'}
      <p class="scan-status-ok">
        <i class="ri-checkbox-circle-line"></i> {t('scan.connected')}
        {#if wakeLockActive}<i class="ri-eye-line" title={t('scan.wakeLockTitle')}></i>{/if}
        {#if resolution !== ''}<span class="scan-resolution">{resolution}</span>{/if}
      </p>
      {#if started}
        <!-- [fork Primaria] contador grande: cuántos han respondido y cuántos faltan -->
        <div class="fork-scan-count" class:is-complete={missingIds.length === 0 && validatedCount > 0}>
          <span class="fork-scan-count-big">{validatedCount}<small> / {validatedCount + missingIds.length}</small></span>
          <span class="fork-scan-count-text">
            {#if missingIds.length === 0 && validatedCount > 0}{t('fork.scan.allDone')}{:else}{t('fork.scan.remaining', { n: missingIds.length })}{/if}
          </span>
        </div>
        {#if missingIds.length > 0}
          <p class="scan-missing-list">
            {#if missingIds.length > 1}{t('scan.missingListPlural', { list: missingIds.join(', ') })}{:else}{t('scan.missingList', { list: missingIds.join(', ') })}{/if}
          </p>
        {/if}
      {:else}
        <p>{t('scan.waitingStart')}</p>
      {/if}
    {:else if phase === 'disconnected'}
      <p class="scan-status-bad"><i class="ri-wifi-off-line"></i> {t('scan.disconnectedReconnecting')}</p>
    {:else if phase === 'rejected'}
      <p class="scan-status-bad">{errorMessage}</p>
    {:else if phase === 'error'}
      <p class="scan-status-bad">{errorMessage}</p>
    {:else if phase === 'cameraError'}
      <p class="scan-status-bad">{errorMessage}</p>
    {/if}
    {#if phase === 'disconnected' || phase === 'rejected' || phase === 'error'}
      <button class="scan-rescan-btn" on:click={rescanQrCode}>
        <i class="ri-qr-code-line"></i> {t('scan.rescanQrCode')}
      </button>
    {/if}
    {#if showShortcutHint}
      <div class="scan-shortcut-hint">
        <span><i class="ri-add-box-line"></i> {t('scan.hintPrefix', { instructions: shortcutInstructions() })}</span>
        <button class="scan-shortcut-hint-close" on:click={dismissShortcutHint} aria-label={t('scan.closeHint')}>
          <i class="ri-close-line"></i>
        </button>
      </div>
    {/if}
  </div>

  {#if phase === 'connected' && !started}
    <div class="scan-start-overlay">
      <button class="scan-start-btn" on:click={() => { sendCommand('start') }}>
        <i class="ri-play-circle-line"></i>
        <span>{t('scan.start')}</span>
      </button>
      {#if startFailedMessage !== ''}
        <p class="scan-start-failed">{startFailedMessage}</p>
      {/if}
    </div>
  {/if}

  {#if phase === 'connected' && started}
    <!-- [fork Primaria] mando sencillo: anterior, comprobar y siguiente -->
    <div class="scan-controls-wrap">
      <button class="fork-scan-stoptimer" on:click={() => { sendCommand('stopTimer') }}>
        <i class="ri-timer-flash-line"></i> {t('fork.show.stopTimer')}
      </button>
      <div class="scan-controls fork-scan-controls">
        <button class="scan-control-btn" on:click={() => { sendCommand('prev') }}>
          <i class="ri-skip-left-line"></i>
          <span>{t('scan.prev')}</span>
        </button>
        <button class="scan-control-btn fork-scan-check" on:click={() => { sendCommand('goodAnswer') }}>
          <i class="ri-check-line"></i>
          <span>{t('fork.scan.check')}</span>
        </button>
        <button class="scan-control-btn fork-scan-next" on:click={() => { sendCommand('next') }}>
          <i class="ri-skip-right-line"></i>
          <span>{t('scan.next')}</span>
        </button>
      </div>
    </div>
  {/if}
{/key}
</div>

<style>
  .fork-scan-count {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 0.6rem;
    margin: 0.3rem 0;
    flex-wrap: wrap;
  }

  .fork-scan-count-big {
    font-size: 2.6rem;
    font-weight: 800;
    line-height: 1;
  }

  .fork-scan-count-big small { font-size: 1.3rem; opacity: 0.75; }
  .fork-scan-count-text { font-size: 1.15rem; font-weight: 700; }
  .fork-scan-count.is-complete { color: #5fe08a; }

  .fork-scan-controls { gap: 0.6rem; }

  .fork-scan-stoptimer {
    display: block;
    width: 100%;
    margin-bottom: 0.6rem;
    padding: 0.7rem;
    border: 2px solid rgba(255, 255, 255, 0.35);
    border-radius: 1.1rem;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 1.05rem;
    font-weight: 700;
    cursor: pointer;
  }

  .fork-scan-controls .scan-control-btn {
    flex: 1 1 0;
    min-height: 4.6rem;
    border-radius: 1.1rem;
    font-size: 1.05rem;
  }

  .fork-scan-controls .scan-control-btn i { font-size: 1.8rem; }

  .fork-scan-controls .fork-scan-check {
    flex-grow: 1.4;
    background-color: #2fb46b;
    color: #fff;
  }

  .fork-scan-controls .fork-scan-next {
    background-color: #ffa14a;
    color: #1a1000;
  }

  /* Pas d'overscroll-behavior ici, contrairement à anonyme-scan.css : les
     <style> de composants sont concaténés dans la CSS du bundle, jamais montés
     ni démontés avec la vue — un :global(body) posé ici s'appliquerait à TOUTES
     les vues de l'appli enseignant, pas seulement à ?view=scan. */
  :global(body) {
    margin: 0;
  }
  .scan-page {
    position: relative;
    width: 100%;
    /* 100vh vaut la hauteur du viewport barres du navigateur RÉTRACTÉES : la
       barre d'outils masquait donc le bas de la page (les boutons), sans moyen
       simple de la faire disparaître puisque rien ne défile ici. 100dvh suit la
       hauteur réellement visible ; 100vh reste en repli pour les navigateurs qui
       ignorent l'unité (même correctif que src/styles/anonyme-scan.css). */
    height: 100vh;
    height: 100dvh;
    background: black;
    overflow: hidden;
  }
  .scan-canvas {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  /* Vidéo affichée brute (pas via #cameraCopy, pas encore dessinée par
     markerdetection.ts tant que la détection ArUco n'a pas démarré) pendant la
     phase de scan du QR, pour que l'utilisateur puisse viser. */
  .scan-qr-video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .scan-qr-viewfinder {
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
  .scan-lang-picker {
    position: absolute;
    bottom: 6em;
    left: 50%;
    transform: translateX(-50%);
    z-index: 10;
  }
  .scan-lang-picker select {
    border: none;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.55);
    color: white;
    font-size: 0.85em;
    padding: 0.3em 0.4em;
  }
  .scan-overlay {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    padding: 0.75em 1em;
    background: rgba(0, 0, 0, 0.55);
    color: white;
    font-size: 1.1em;
    text-align: center;
  }
  .scan-status-ok {
    color: #7CFC00;
  }
  .scan-status-bad {
    color: #ff6b6b;
  }
  .scan-resolution {
    margin-left: 0.5em;
    font-size: 0.8em;
    color: #c0c8cc;
  }
  .scan-missing-list {
    font-size: 0.9em;
    color: #ffd166;
  }
  .scan-shortcut-hint {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5em;
    margin-top: 0.5em;
    padding-top: 0.5em;
    border-top: 1px solid rgba(255, 255, 255, 0.2);
    font-size: 0.8em;
    color: #cfcfcf;
    text-align: left;
  }
  .scan-rescan-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4em;
    margin: 0.6em auto 0;
    padding: 0.5em 1em;
    border: 1px solid rgba(255, 255, 255, 0.4);
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.12);
    color: white;
    font-size: 0.9em;
  }
  .scan-rescan-btn:active {
    background: rgba(255, 255, 255, 0.25);
  }
  .scan-shortcut-hint-close {
    flex-shrink: 0;
    border: none;
    background: transparent;
    color: #cfcfcf;
    font-size: 1.2em;
    line-height: 1;
    padding: 0.2em;
  }
  .scan-start-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.75em;
  }
  .scan-start-failed {
    max-width: 80vw;
    padding: 0.5em 0.9em;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.55);
    color: #ff6b6b;
    text-align: center;
    font-size: 0.95em;
  }
  /* Même famille visuelle que .scan-control-btn (fond translucide, coins
     arrondis, pas de couleur saturée qui tranche) plutôt qu'un gros bouton
     plein vert : juste plus grand puisque c'est l'action principale de cet
     écran, et bordé de l'accent teal déjà utilisé ailleurs dans l'appli pour
     signaler un état/une action active (cf .button.is-toggled-on, styles/base.css). */
  .scan-start-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5em;
    padding: 1.5em 2.5em;
    border: 2px solid #8BD7D2;
    border-radius: 16px;
    background: rgba(255, 255, 255, 0.12);
    color: white;
    font-size: 1.1em;
    font-weight: bold;
  }
  .scan-start-btn i {
    font-size: 2.5em;
    color: #8BD7D2;
  }
  .scan-start-btn:active {
    background: rgba(255, 255, 255, 0.22);
  }
  .scan-controls-wrap {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
  }
  .scan-controls {
    display: flex;
    gap: 0.5em;
    padding: 0.75em;
    background: rgba(0, 0, 0, 0.55);
  }
  .scan-controls:last-child {
    padding-bottom: calc(0.75em + env(safe-area-inset-bottom));
  }
  /* Séparateur discret entre les deux rangées : actions élèves (moins fréquentes,
     cf ShowPlay.svelte) au-dessus des actions diapo (prev/goodAnswer/stats/next),
     mêmes 3 actions déjà reprises côté télécommande depuis le début (cf commentaire
     sendCommand) — pas une couleur saturée qui laisserait croire à un état actif. */
  .scan-control-btn {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25em;
    padding: 0.75em 0.25em;
    border: none;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.15);
    color: white;
    font-size: 0.85em;
  }
  .scan-control-btn i {
    font-size: 1.5em;
  }
  .scan-control-btn:active {
    background: rgba(255, 255, 255, 0.3);
  }
</style>
