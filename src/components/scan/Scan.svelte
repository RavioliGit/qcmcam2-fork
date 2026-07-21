<script lang="ts">
  // Page téléphone du scan par smartphone — docs/specs/webrtc-remote-scan.md.
  // Réutilise telle quelle la pile de détection locale (markerdetection.ts +
  // aruco.js) : c'est elle qui porte "le même accumulateur" que le poste, exécutée
  // ici sur le flux caméra du téléphone. camera.ts n'est PAS réutilisé (câblé sur un
  // modèle desktop par sélection de deviceId, sans notion de facingMode — voir
  // CLAUDE.md) : acquisition minimale directe via getUserMedia({facingMode:
  // 'environment'}) à la place.
  import { onDestroy, onMount } from 'svelte'
  import detection from '../../lib/ts/services/markerdetection'
  import Votes from '../../lib/ts/models/votes'
  import Question from '../../lib/ts/models/question'
  import { connectAsScanner, type ScanLink } from '../../lib/ts/services/scanConnection'
  import type { AnswerLetter, ScanCommand } from '../../lib/ts/services/scanProtocol'

  type Phase = 'connecting' | 'connected' | 'rejected' | 'error' | 'disconnected'

  let phase: Phase = 'connecting'
  let errorMessage = ''
  let sessionCode = ''
  let validatedCount = 0
  let missingIds: number[] = []
  let wakeLockActive = false
  // true dès qu'un premier message `session` est reçu — c'est le seul signal fiable
  // que le diaporama a réellement démarré (côté poste, sendSessionToScanner() ne
  // commence à envoyer qu'une fois startQCM() passé, cf Show.svelte). Avant ça, le
  // téléphone n'affiche que le bouton "Démarrer" plutôt que des compteurs de vote
  // qui n'auraient encore aucun sens (aucune session de détection active).
  let started = false

  let videoElement: HTMLVideoElement
  let stream: MediaStream | undefined
  let link: ScanLink | undefined
  let detectInterval: ReturnType<typeof setInterval> | undefined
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

  onMount(() => {
    sessionCode = window.location.hash.replace('#', '').trim().toUpperCase()
    if (sessionCode === '') {
      phase = 'error'
      errorMessage = "Aucun code de session dans le lien — rescannez le QR affiché sur le poste."
      return
    }
    void start()
  })

  async function start (): Promise<void> {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    } catch (e) {
      phase = 'error'
      errorMessage = "Impossible d'accéder à la caméra (autorisation refusée ou aucune caméra disponible)."
      return
    }
    videoElement.srcObject = stream
    detection.start(videoElement)

    // Best-effort : dégradation silencieuse si l'API n'est pas supportée (spec).
    try {
      wakeLock = await navigator.wakeLock?.request('screen')
      wakeLockActive = wakeLock !== undefined
      wakeLock?.addEventListener('release', () => { wakeLockActive = false })
    } catch (e) {
      wakeLockActive = false
    }

    await connectToHost()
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
        }
      })
      if (detectInterval === undefined) {
        detectInterval = setInterval(() => { tick() }, DETECT_INTERVAL_MS)
      }
    } catch (e) {
      phase = e instanceof Error && e.message === 'closed-before-open' ? 'rejected' : 'error'
      errorMessage = phase === 'rejected'
        ? 'Un scanner est déjà connecté à ce poste — nouvelle tentative automatique...'
        : 'Impossible de joindre le poste — nouvelle tentative automatique...'
      scheduleReconnect()
    }
  }

  function tick (): void {
    const mks = detection.detect()
    // getMissing() renvoie des ids ArUco bruts (0-based) : +1 pour le numéro imprimé
    // sur la carte (convention 1-based utilisée partout ailleurs, cf CLAUDE.md) — un
    // enseignant qui lit cette liste doit y retrouver le même numéro que sur la carte
    // physique de l'élève, pas l'id interne. Triée pour rester lisible d'un coup d'œil.
    missingIds = detection.getMissing().map((id) => id + 1).sort((a, b) => a - b)
    validatedCount = Object.keys(detection.getResults()).length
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
    if (detectInterval !== undefined) clearInterval(detectInterval)
    if (reconnectTimer !== undefined) clearTimeout(reconnectTimer)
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
  <video bind:this={videoElement} id="videotest" autoplay muted playsinline class="is-hidden"></video>
  <canvas id="cameraCopy" class="scan-canvas"></canvas>

  <div class="scan-overlay">
    {#if phase === 'connecting'}
      <p>Connexion au poste…</p>
    {:else if phase === 'connected'}
      <p class="scan-status-ok">
        <i class="ri-checkbox-circle-line"></i> Connecté
        {#if wakeLockActive}<i class="ri-eye-line" title="Écran maintenu allumé"></i>{/if}
      </p>
      {#if started}
        <p>{validatedCount} validé{validatedCount > 1 ? 's' : ''} — {missingIds.length} manquant{missingIds.length > 1 ? 's' : ''}</p>
        {#if missingIds.length > 0}
          <p class="scan-missing-list">Manque{missingIds.length > 1 ? 'nt' : ''} : {missingIds.join(', ')}</p>
        {/if}
      {:else}
        <p>En attente du lancement du diaporama…</p>
      {/if}
    {:else if phase === 'disconnected'}
      <p class="scan-status-bad"><i class="ri-wifi-off-line"></i> Connexion perdue, reconnexion…</p>
    {:else if phase === 'rejected'}
      <p class="scan-status-bad">{errorMessage}</p>
    {:else if phase === 'error'}
      <p class="scan-status-bad">{errorMessage}</p>
    {/if}
  </div>

  {#if phase === 'connected' && !started}
    <div class="scan-start-overlay">
      <button class="scan-start-btn" on:click={() => { sendCommand('start') }}>
        <i class="ri-play-circle-line"></i>
        <span>Démarrer</span>
      </button>
    </div>
  {/if}

  {#if phase === 'connected' && started}
    <div class="scan-controls">
      <button class="scan-control-btn" on:click={() => { sendCommand('goodAnswer') }}>
        <i class="ri-check-line"></i>
        <span>Bonne réponse</span>
      </button>
      <button class="scan-control-btn" on:click={() => { sendCommand('stats') }}>
        <i class="ri-bar-chart-2-line"></i>
        <span>Statistiques</span>
      </button>
      <button class="scan-control-btn" on:click={() => { sendCommand('next') }}>
        <i class="ri-skip-right-line"></i>
        <span>Suivant</span>
      </button>
    </div>
  {/if}
</div>

<style>
  :global(body) {
    margin: 0;
  }
  .scan-page {
    position: relative;
    width: 100vw;
    height: 100vh;
    background: black;
    overflow: hidden;
  }
  .scan-canvas {
    width: 100%;
    height: 100%;
    object-fit: contain;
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
  .scan-missing-list {
    font-size: 0.9em;
    color: #ffd166;
  }
  .scan-start-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    /* laisse la vidéo/le statut visibles derrière, juste assez sombre pour
       faire ressortir le bouton */
    background: rgba(0, 0, 0, 0.25);
  }
  .scan-start-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.4em;
    padding: 1.5em 2.5em;
    border: none;
    border-radius: 999px;
    background: #2e7d32;
    color: white;
    font-size: 1.2em;
    font-weight: bold;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  }
  .scan-start-btn i {
    font-size: 3em;
  }
  .scan-start-btn:active {
    background: #256428;
  }
  .scan-controls {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    gap: 0.5em;
    padding: 0.75em;
    padding-bottom: calc(0.75em + env(safe-area-inset-bottom));
    background: rgba(0, 0, 0, 0.55);
  }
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
