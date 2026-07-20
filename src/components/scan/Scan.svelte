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
  import type { AnswerLetter } from '../../lib/ts/services/scanProtocol'

  type Phase = 'connecting' | 'connected' | 'rejected' | 'error' | 'disconnected'

  let phase: Phase = 'connecting'
  let errorMessage = ''
  let sessionCode = ''
  let validatedCount = 0
  let missingCount = 0
  let wakeLockActive = false

  let videoElement: HTMLVideoElement
  let stream: MediaStream | undefined
  let link: ScanLink | undefined
  let detectInterval: ReturnType<typeof setInterval> | undefined
  let wakeLock: WakeLockSentinel | undefined

  let votesAccumulator: Votes | undefined
  let currentQuestionNumber = 0
  let sentMarkers = new Set<number>()

  const DETECT_INTERVAL_MS = 150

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

  async function connectToHost (): Promise<void> {
    phase = 'connecting'
    try {
      const result = await connectAsScanner(sessionCode)
      link = result.link
      phase = 'connected'
      link.onStatus((status) => {
        if (status === 'disconnected') {
          phase = 'disconnected'
          // une seule tentative de reconnexion automatique, avec le même code —
          // le poste réaffiche le QR si besoin (cf spec, section Appairage)
          setTimeout(() => { if (phase === 'disconnected') void connectToHost() }, 3000)
        }
      })
      link.onMessage((msg) => {
        if (msg.type === 'session') {
          const question = new Question('')
          question.multipleAnswerMode = msg.multipleAnswerMode
          votesAccumulator = new Votes(msg.expectedIds.map((id) => id + 1))
          votesAccumulator.setQuestion(msg.question, question)
          currentQuestionNumber = msg.question
          sentMarkers = new Set()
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
        ? 'Un scanner est déjà connecté à ce poste, ou le code est incorrect/expiré.'
        : 'Impossible de joindre le poste — vérifiez votre connexion.'
    }
  }

  function tick (): void {
    const mks = detection.detect()
    missingCount = detection.getMissing().length
    validatedCount = Object.keys(detection.getResults()).length
    if (mks === undefined || votesAccumulator === undefined || link === undefined) return
    const cleanMks: Record<number, string> = {}
    for (const [key, value] of Object.entries(mks)) {
      if (value !== '') cleanMks[Number(key)] = value
    }
    if (Object.keys(cleanMks).length === 0) return
    votesAccumulator.analyseAnswers(cleanMks, true)
    const answers = votesAccumulator.markersAnswers[currentQuestionNumber]
    if (answers === undefined) return
    const toSend: Record<number, AnswerLetter> = {}
    let hasNew = false
    for (const markerIdKey in answers) {
      const markerId = Number(markerIdKey)
      const record = answers[markerId]
      if (record.value.length === 0 || sentMarkers.has(markerId)) continue
      const letter = record.value[0]
      if (letter !== 'A' && letter !== 'B' && letter !== 'C' && letter !== 'D') continue
      toSend[markerId - 1] = letter
      sentMarkers.add(markerId)
      hasNew = true
    }
    if (hasNew) {
      link.send({ v: 1, type: 'votes', question: currentQuestionNumber, votes: toSend })
    }
  }

  function cleanup (): void {
    if (detectInterval !== undefined) clearInterval(detectInterval)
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
      <p>{validatedCount} validé{validatedCount > 1 ? 's' : ''} — {missingCount} manquant{missingCount > 1 ? 's' : ''}</p>
    {:else if phase === 'disconnected'}
      <p class="scan-status-bad"><i class="ri-wifi-off-line"></i> Connexion perdue, reconnexion…</p>
    {:else if phase === 'rejected'}
      <p class="scan-status-bad">{errorMessage}</p>
    {:else if phase === 'error'}
      <p class="scan-status-bad">{errorMessage}</p>
    {/if}
  </div>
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
</style>
