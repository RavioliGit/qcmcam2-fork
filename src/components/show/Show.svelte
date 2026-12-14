<script lang="ts">
  import { onDestroy } from 'svelte'
  import ShowSettings from './settings/ShowSettings.svelte'
  import ShowPlay from './ShowPlay.svelte'
  import ScanPairingStatus from './ScanPairingStatus.svelte'
  import utils from '../../lib/ts/services/utils.js'
  // import language from '../../lib/ts/services/language.js'
  import Student from '../../lib/ts/models/student.js'
  import Group from '../../lib/ts/models/group.js'
  import Qcm from '../../lib/ts/models/qcm.js'
  import Question from '../../lib/ts/models/question.js'
  // import type Answer from '../../lib/ts/models/answer.js'
  import detection from '../../lib/ts/services/markerdetection.js'
  import Votes from '../../lib/ts/models/votes.js'
  import Session from '../../lib/ts/models/session.js'
  import { config, currentQcm, currentQcm2, currentQuestions, currentQuestions2, tictoc, pendingStatsSessionId, groups } from '../../lib/ts/services/store'
  import { setQCMQuestionFontSize, setStyleSheetColor } from '../../lib/ts/services/qcm'
  import { goToView } from '../../lib/ts/services/navigation'
  import { renderLatex } from '../../lib/ts/services/katex'
  import { applySlideTheme } from '../../lib/ts/services/forkSlides'
  import { answerDistribution, answerColors, buildResultsPanel, rankStudents, buildPodium } from '../../lib/ts/services/forkResults'
  import { updateTimerNumber, startTimerMusic, stopTimerMusic, playTimeUp, playVoteSound } from '../../lib/ts/services/forkTimer'
  import camera from '../../lib/ts/services/camera'
  import { hideQCMCamShow } from '../../lib/ts/services/modal'
  import { get } from 'svelte/store';
  import QRCode from 'qrcode'
  import { hostSession, type HostSession, type ScanLink, type LinkStatus } from '../../lib/ts/services/scanConnection'
  import { generateSessionCode } from '../../lib/ts/services/scanProtocol'
  import { t } from '../../lib/ts/services/i18n'
  import { scheduleFitNames } from '../../lib/ts/services/forkNames'
  // Rendu du markup de question fabriqué par services/qcm.ts ; feuille partagée
  // car plusieurs vues affichent la même structure (cf. son en-tête).
  import '../../styles/question.css'
  // Grille de l'écran de projection, partagée par les composants show/
  // (les sélecteurs traversent leurs frontières, cf. l'en-tête du fichier).
  import '../../styles/show.css'

  onDestroy(() => {
    $tictoc.forEach((t) => {
      if (t != null) clearInterval(t)
    })
    // Une session de scan peut désormais exister avant même que le diaporama
    // ne démarre (cf syncPreShowScanSessions ci-dessous, appairage anticipé
    // depuis les réglages) : sans ce nettoyage, quitter la vue Show par la nav
    // (pas par "Annuler"/le bouton de fermeture, seuls appelants de
    // stopScanSession jusqu'ici) laissait le poste PeerJS enregistré pour rien.
    stopScanSession('')
    stopScanSession('0')
  })
interface voteRecord {
  value: string[]
  timestamp: number
  temporaryValue: string
  vues: number
  history: Array<[string, string]>
}

let currentQuestionIndex: number = 1
let currentQuestionIndex2: number = 1
let votes: Votes
let votes2: Votes
let dectectionWithCamera = false
let currentGroup: Group | undefined
let session: Session

// Scan par smartphone (docs/specs/webrtc-remote-scan.md) — indépendant de la webcam
// locale : certains collègues n'ont pas de webcam sur eux, le scan doit fonctionner
// seul (cf updateVotesQuestion ci-dessous, qui n'a plus besoin de dectectionWithCamera).
// Les deux usages restent possibles ensemble : webcam à l'avant + téléphone au fond de
// la salle, cumulés dans le même accumulateur Votes (voir onScannerConnected).
// Une session de scan par côté ('' / '0') : le mode "duel" n'en propose qu'un seul
// (côté '' uniquement, jamais en double) — une compétition en temps réel entre deux
// équipes n'a pas de sens si l'un des deux flux de votes n'a pas la même réactivité
// que la webcam. Le mode "double" (deux QCM différents projetés côte à côte,
// différenciation plutôt que compétition) en propose un par côté : pas d'obligation
// de réactivité, chaque scan avance indépendamment à son rythme.
const scanSessions: Record<string, HostSession | undefined> = { '': undefined, 0: undefined }
const scannerLinks: Record<string, ScanLink | undefined> = { '': undefined, 0: undefined }
const scannerStatuses: Record<string, LinkStatus | 'idle'> = { '': 'idle', 0: 'idle' }
const scanQrDataUrls: Record<string, string> = { '': '', 0: '' }
const scanSessionCodes: Record<string, string> = { '': '', 0: '' }
// Verrou de démarrage, par côté. Nécessaire depuis que hostSession() est asynchrone
// (les identifiants TURN sont demandés au serveur, cf. peerServerConfig.ts) : le seul
// test de scanSessions[] laisserait passer deux appels rapprochés — syncPreShowScanSessions()
// se déclenche à chaque changement de réglage Caméra/Mode — qui enregistreraient deux
// pairs PeerJS pour le même côté, dont un ne serait jamais détruit.
const scanSessionsStarting: Record<string, boolean> = { '': false, 0: false }

async function startScanSession (second = ''): Promise<void> {
  if (scanSessions[second] !== undefined || scanSessionsStarting[second]) return
  scanSessionsStarting[second] = true
  const code = generateSessionCode()
  scanSessionCodes[second] = code
  let hosted: HostSession
  try {
    hosted = await hostSession(code)
  } finally {
    // Libéré avant l'affectation ci-dessous, mais sans await entre les deux : la
    // séquence reste atomique vis-à-vis d'un autre appel.
    scanSessionsStarting[second] = false
  }
  scanSessions[second] = hosted
  try {
    scanQrDataUrls[second] = await QRCode.toDataURL(window.location.origin + window.location.pathname + '?view=scan#' + code)
  } catch (e) {
    scanQrDataUrls[second] = ''
  }
  hosted.onScannerConnected((link) => {
    scannerLinks[second] = link
    scannerStatuses[second] = 'connected'
    link.onStatus((status) => { scannerStatuses[second] = status })
    link.onMessage((msg) => {
      if (msg.type === 'command') {
        // [fork Primaria] durante el calibrado, «Siguiente»/«Empezar» del móvil
        // terminan el calibrado y empiezan, como el botón ▶ del ordenador
        if (calibrating && (msg.command === 'next' || msg.command === 'start')) {
          utils.DOM.removeClass('qm-callroll', 'is-active')
          void startQCM($groups, true)
          return
        }
        // Télécommande depuis le téléphone (cf scanProtocol.ts) — toujours
        // relative au côté sur lequel ce scanner est appairé, on rappelle
        // simplement les mêmes fonctions que les boutons du poste.
        if (msg.command === 'next') nextQuestion(second)
        else if (msg.command === 'prev') previousQuestion(second)
        else if (msg.command === 'stats') displayStatsOfAnswers(second)
        else if (msg.command === 'goodAnswer') showGoodAnswer(second)
        else if (msg.command === 'stopTimer') stopTimer(second)
        else if (msg.command === 'showGoodAnswers') showGoodAnswersOfStudents(second)
        else if (msg.command === 'showAnswers') showAnswersOfStudents(second)
        else if (msg.command === 'start') {
          // Lancé avant qu'aucune question n'existe (l'appairage précède
          // désormais le diaporama, cf syncPreShowScanSessions) : appelle
          // startQCM() comme le bouton play des réglages plutôt qu'une des
          // fonctions ci-dessus, qui supposent une session déjà démarrée.
          // `session === undefined` : évite un appel inutile si le diaporama a
          // déjà démarré (une fois démarrée, la 1re session message reçue par
          // Scan.svelte fait de toute façon disparaître son bouton "Démarrer").
          // Le verrou anti-réentrance qui empêche un double clic quasi simultané
          // (ordinateur + téléphone) de lancer startQCMImpl() deux fois en
          // parallèle vit dans startQCM() lui-même (cf `startingQCM` ci-dessus).
          if (session === undefined) {
            void startQCM($groups).then(() => {
              // startQCM() a refusé de démarrer (aucun QCM sélectionné, trop de
              // groupes...) : elle alerte alors le poste via un alert() natif et
              // revient sans jamais assigner `session` (cf startQCM, "C'est
              // parti" plus bas) — seul moyen de le détecter d'ici sans dupliquer
              // ses propres validations. Le professeur ayant déclenché ce
              // démarrage depuis son téléphone ne voit pas cet alert() sur le
              // poste : le prévenir là où il regarde vraiment.
              if (session === undefined) scannerLinks[second]?.send({ v: 1, type: 'commandFailed' })
            })
          }
        }
        return
      }
      if (msg.type !== 'votes') return
      // [fork Primaria] durante el calibrado, una tarjeta leída por el móvil = presente
      if (calibrating) {
        markCalibrated(msg.votes)
        return
      }
      const thisvotes = second === '0' ? votes2 : votes
      // Le téléphone n'envoie que des votes déjà validés par son propre
      // accumulateur (voir scanProtocol.ts) : Votes.setAnswer exige 5 appels
      // consécutifs avec la même valeur pour valider (aucune temporisation
      // réelle requise, cf votes.ts) — on les rejoue en rafale plutôt que
      // d'attendre un nouveau tick de detectionInterval(), qui ne tourne de
      // toute façon que côté webcam locale. Un changement d'avis (téléphone qui
      // renvoie une nouvelle lettre pour un marqueur déjà validé, cf Scan.svelte)
      // passe par ce même chemin et respecte $config.changeOpinion comme la webcam
      // locale, mais avec trusted=true (cf votes.ts) : sans ça, la garde temporelle
      // _simpleInterval ne peut jamais s'écouler puisque ces 5 appels sont
      // synchrones (aucun vrai délai entre eux) — le téléphone a déjà attendu ce
      // délai lui-même sur son propre accumulateur avant d'envoyer la nouvelle valeur.
      for (let i = 0; i < 5; i++) {
        thisvotes.analyseAnswers(msg.votes, $config.changeOpinion, true)
      }
      slideMarkerSetAnswerState()
    })
    sendSessionToScanner(second)
  })
  hosted.onScannerRejected(() => {
    // Un 2e téléphone a tenté de se connecter à ce côté pendant qu'un scanner y
    // est déjà actif (cf scanConnection.ts, hostSession) — rien côté poste, la
    // connexion est refusée silencieusement côté serveur de signalisation ;
    // le téléphone rejeté affiche lui-même un message (voir Scan.svelte).
  })
}

// Envoie au téléphone les ids attendus + le n° de question en cours — jamais le
// contenu du QCM (cf spec, section Sécurité). Appelé à chaque nouvelle question et
// dès qu'un scanner se connecte en cours de session.
function sendSessionToScanner (second = ''): void {
  const link = scannerLinks[second]
  if (link === undefined) return
  if (calibrating) { sendCalibrationToScanner(second); return }
  const thisvotes = second === '0' ? votes2 : votes
  const questionIndex = second === '0' ? currentQuestionIndex2 : currentQuestionIndex
  const questions = second === '0' ? $currentQuestions2 : $currentQuestions
  if (thisvotes === undefined) return
  const thisQuestion = questions[questionIndex - 1]
  if (thisQuestion === undefined) return
  link.send({
    v: 1,
    type: 'session',
    expectedIds: thisvotes.markers.map((markerId) => markerId - 1),
    question: questionIndex,
    multipleAnswerMode: thisQuestion.multipleAnswerMode,
    changeOpinion: $config.changeOpinion,
    arucoSet: detection.getArucoSet()
  })
}

// Arrête proprement le scan (webcam locale + téléphone appairé) sans le relancer —
// utilisé par previousQuestion() et par nextQuestion() quand la question cible a
// déjà au moins un vote enregistré (cf questionHasVotes) : n'attend plus qu'un clic
// explicite sur #btn-slide-stop pour reprendre (cf stopDetection, scanPaused).
function pauseScan (second: string, forQuestion: number): void {
  // force=true : sans ça, en scan smartphone seul (pas de webcam, detection.isStarted()
  // reste toujours faux, cf nextQuestion/cancelShow), stopDetection() relancerait le
  // scan au lieu d'arrêter/enregistrer.
  stopDetection(second, true)
  // arrête la capture du téléphone appairé (cf Scan.svelte, msg 'sessionEnd') : ne
  // repart qu'au clic sur #btn-slide-stop (cf stopDetection, branche scanPaused)
  scannerLinks[second]?.send({ v: 1, type: 'sessionEnd', question: forQuestion })
  scanPaused[second] = true
}

function stopScanSession (second = ''): void {
  const questionIndex = second === '0' ? currentQuestionIndex2 : currentQuestionIndex
  scannerLinks[second]?.send({ v: 1, type: 'sessionEnd', question: questionIndex })
  scanSessions[second]?.destroy()
  scanSessions[second] = undefined
  scannerLinks[second] = undefined
  scannerStatuses[second] = 'idle'
  scanQrDataUrls[second] = ''
}

// Bouton "Nouveau QR code" de ScanPairingStatus (proposé après une déconnexion
// prolongée) — détruit entièrement l'ancien poste PeerJS (ancien code) et en
// réenregistre un nouveau. La reconnexion automatique du téléphone (cf
// Scan.svelte, scheduleReconnect) réessaie indéfiniment mais avec l'ancien
// code : si elle n'aboutit pas (téléphone éteint, remplacé, wifi coupé trop
// longtemps...), c'est le seul moyen de relancer un appairage — le professeur
// affiche le nouveau QR et le fait rescanner (même téléphone ou un autre).
function regenerateScanSession (second = ''): void {
  stopScanSession(second)
  void startScanSession(second)
}

// Appelé par ShowSettings.svelte à chaque changement de "Caméra"/"Mode" pendant les
// réglages (avant que "Démarrer" ne soit cliqué) : le QR code doit déjà être affiché
// à ce stade pour que le téléphone puisse s'appairer (et démarrer lui-même le
// diaporama, cf msg.command === 'start' plus haut) sans attendre. Reprend exactement
// la même règle de gating que startQCM (jamais en duel, un seul côté sauf en double) —
// idempotent dans les deux sens : startScanSession()/stopScanSession() ne font rien si
// l'état demandé est déjà celui en cours.
function syncPreShowScanSessions (cameraMode: 'webcam' | 'smartphone' | 'both', mode: 'normal' | 'double' | 'duel'): void {
  const wantSide0 = mode !== 'duel' && cameraMode !== 'webcam'
  const wantSide1 = mode === 'double' && cameraMode !== 'webcam'
  if (wantSide0 && scanSessions[''] === undefined) void startScanSession('')
  else if (!wantSide0 && scanSessions[''] !== undefined) stopScanSession('')
  if (wantSide1 && scanSessions['0'] === undefined) void startScanSession('0')
  else if (!wantSide1 && scanSessions['0'] !== undefined) stopScanSession('0')
}

// Extrait de startDetection() : assigne la question courante à l'accumulateur
// Votes du côté concerné. Appelé aussi indépendamment de la webcam (voir
// startQCM/nextQuestion) — un scan par smartphone doit fonctionner sans webcam
// locale active, et Votes.setAnswer() ignore tout tant que _question est undefined.
function updateVotesQuestion (second = ''): void {
  if (second === '') {
    const thisQuestion = $currentQuestions[currentQuestionIndex - 1]
    if (thisQuestion === undefined) return
    votes.setQuestion(currentQuestionIndex - 1, thisQuestion)
    if (session.mode === 'duel') votes2.setQuestion(currentQuestionIndex - 1, thisQuestion)
  } else {
    const thisQuestion = $currentQuestions2[currentQuestionIndex2 - 1]
    if (thisQuestion === undefined) return
    votes2.setQuestion(currentQuestionIndex2 - 1, thisQuestion)
  }
}
// délai (armé/désarmé selon detection.allExpectedDetected()) avant l'arrêt
// automatique du scan, une fois que tous les marqueurs attendus sont détectés :
// laisse la possibilité de changer d'avis avant de clôturer, par côté ('' / '0')
const autoStopTimers: Record<string, number | null> = { '': null, 0: null }
const AUTO_STOP_DELAY_MS = 5000
// bouton "btn-slide-stats" : affiche/masque les pourcentages de vote, par côté.
// Reste vrai d'une question à l'autre : si un nouveau scan se termine pendant
// que c'est actif, les pourcentages doivent être rafraîchis (cf stopDetection).
const statsShown: Record<string, boolean> = { '': false, 0: false }
// vrai entre un clic sur "question précédente" et la reprise du scan (clic sur
// #btn-slide-stop) : le téléphone appairé a reçu un 'sessionEnd' pour arrêter sa
// capture (cf previousQuestion) et ne doit recevoir un nouveau 'session' (qui la
// relancerait, cf Scan.svelte) qu'à ce moment précis — pas à chaque pause/reprise
// manuelle de la seule webcam locale, qui n'a rien à voir avec le téléphone.
const scanPaused: Record<string, boolean> = { '': false, 0: false }
// vrai si au moins un marqueur a une réponse enregistrée pour cette question, côté
// `second` (votes ET votes2 en duel, les deux équipes votant sur le même déroulé) —
// utilisé par nextQuestion() : si on revient sur une diapo déjà visitée mais jamais
// votée (ex. personne n'a eu le temps de répondre avant un "précédente" trop
// rapide), le scan doit quand même redémarrer tout seul (cf pauseScan sinon).
function questionHasVotes (second: string, questionIndex: number): boolean {
  const accumulators = session.mode === 'duel' ? [votes, votes2] : second === '0' ? [votes2] : [votes]
  for (const acc of accumulators) {
    for (const id in acc.markersAnswers) {
      const answer = acc.markersAnswers[id][questionIndex - 1]
      if (answer !== undefined && answer.value.length > 0) return true
    }
  }
  return false
}
// marqueurs déjà tirés au sort (tous boutons confondus) pour la question en cours,
// par côté : évite de réinterroger le même élève tant qu'il en reste d'autres.
// Réinitialisé à chaque nouvelle question (cf slideMarkersReset).
const alreadySelectedStudents: Record<string, Set<number>> = { '': new Set(), 0: new Set() }
// mode duel : "en équipe" (tout le monde répond en même temps, comportement
// historique) ou "en relais" (un mini-groupe tiré au sort répond par question)
let duelSubMode: 'team' | 'relay' = 'team'
let relayRevealDelay = 3
// mini-groupes du mode relais, un tableau de marqueurs (convention imprimée,
// 1-based) par question, calculés une fois au démarrage du duel (cf computeRelayGroups)
let relayGroupsA: number[][] = []
let relayGroupsB: number[][] = []
// affichage différé (relayRevealDelay) du mini-groupe actif : annulé si la
// question change avant l'échéance (cf clearRelayReveal)
let relayRevealTimer: number | null = null
// colore un/des bouton(s) on/off (id ou liste de sélecteurs séparés par une virgule)
function setButtonActive (selector: string, active: boolean): void {
  document.querySelectorAll(selector).forEach(el => { el.classList.toggle('is-toggled-on', active) })
}
// active/désactive un/des bouton(s) (id ou liste de sélecteurs séparés par une virgule)
function setButtonDisabled (selector: string, disabled: boolean): void {
  document.querySelectorAll<HTMLButtonElement>(selector).forEach(btn => { btn.disabled = disabled })
}
// synchronise le bouton "démarrer/stop" (icône play/stop, éventuellement désactivé)
// pour les cas où l'état du scan change ailleurs qu'en cliquant dessus : cache
// masqué/révélé, ou diapo FIN atteinte (plus rien à scanner).
function setPlayButtonState (second: string, running: boolean, disabled = false): void {
  const selector = second === '' ? '#btn-slide-stop, #btn-slide-stop1' : '#btn-slide-stop0'
  document.querySelectorAll<HTMLButtonElement>(selector).forEach(btn => {
    btn.disabled = disabled
    const icon = btn.querySelector('i')
    if (icon === null) return
    icon.classList.toggle('ri-play-large-line', !running)
    icon.classList.toggle('ri-stop-large-line', running)
  })
}

// synchronise l'état actif/désactivé de "question précédente" : rien avant la
// 1re question. Appelé à chaque changement de currentQuestionIndex/2 (démarrage,
// nextQuestion, previousQuestion) — la diapo FIN le désactive elle-même comme les
// autres boutons de navigation (cf nextQuestion, disabledSides).
function updatePrevButtonState (second: string): void {
  const current = second === '0' ? currentQuestionIndex2 : currentQuestionIndex
  setButtonDisabled(second === '' ? '#btn-slide-prev, #btn-slide-prev1' : '#btn-slide-prev0', current <= 1)
}

// n° de question utilisé comme clé pour mémoriser, par côté, les 3 bascules
// d'affichage propres à chaque diapo (goodAnswersShownByQuestion/
// answersShownByQuestion/statsShownByQuestion ci-dessous) — même convention que
// showGoodAnswersOfStudents/showAnswersOfStudents : en duel les deux côtés
// partagent le même déroulé (currentQuestionIndex), sinon chacun le sien.
function effectiveQuestionIndex (second: string): number {
  return (second === '' || session.mode === 'duel') ? currentQuestionIndex : currentQuestionIndex2
}
// mémorise, par côté et n° de question, si "qui a juste"/"réponses
// données"/les statistiques étaient affichés en quittant cette diapo — restauré
// par slideMarkersReset() au retour (nextQuestion/previousQuestion), sinon perdu
// à chaque passage contrairement aux votes eux-mêmes (cf slideMarkerSetAnswerState).
const goodAnswersShownByQuestion: Record<string, Record<number, boolean>> = { '': {}, 0: {} }
const answersShownByQuestion: Record<string, Record<number, boolean>> = { '': {}, 0: {} }
const statsShownByQuestion: Record<string, Record<number, boolean>> = { '': {}, 0: {} }

// let goodAnswers: string[] = []
// let qcmChoice: number[] = []
  function answersStatistics (votes: Votes[], index: number, targetDiv: HTMLElement): void {
    const stats = votes[0].getAnswersOfQuestion(index - 1)
    if (votes[1] !== undefined) {
      const stats2 = votes[1].getAnswersOfQuestion(index - 1)
      for (const key in stats) {
        if (stats2[key] !== undefined) {
          if (stats[key] === undefined) stats[key] = 0
          stats[key] = stats[key] + stats2[key]
        }
      }
    }
    if (utils.object.getLength(stats) > 0) {
      let total = 0
      const colors = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd']
      if (stats.A !== undefined) total += Number(stats.A)
      if (stats.B !== undefined) total += Number(stats.B)
      if (stats.C !== undefined) total += Number(stats.C)
      if (stats.D !== undefined) total += Number(stats.D)
      if (stats.A !== undefined) {
        const percent = Math.round((Number(stats.A) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(1)') as HTMLLIElement
        if (li !== null) {
          appendStatBar(li, colors[0], percent, Number(stats.A))
        }
      }
      if (stats.B !== undefined) {
        const percent = Math.round((Number(stats.B) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(2)') as HTMLLIElement
        if (li !== null) {
          appendStatBar(li, colors[1], percent, Number(stats.B))
        }
      }
      if (stats.C !== undefined) {
        const percent = Math.round((Number(stats.C) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(3)') as HTMLLIElement
        if (li !== null) {
          appendStatBar(li, colors[2], percent, Number(stats.C))
        }
      }
      if (stats.D !== undefined) {
        const percent = Math.round((Number(stats.D) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(4)') as HTMLLIElement
        if (li !== null) {
          appendStatBar(li, colors[3], percent, Number(stats.D))
        }
      }
    }
  }
  function appendStatBar (li: HTMLLIElement, color: string, percent: number, count: number): void {
    const child = li.querySelector('.statsbar')
    if (child !== null) {
      li.removeChild(child)
    }
    const statsBar = utils.DOM.create('div')
    statsBar.className = 'statsbar'
    const percentBar = utils.DOM.create('div')
    percentBar.className = 'percentbar'
    percentBar.style.width = String(percent) + '%'
    percentBar.style.backgroundColor = color
    statsBar.appendChild(percentBar)
    // nombre de votes affiché en flottant à côté de la partie colorée de la
    // barre (pas à côté de .statsbar, qui fait toute la largeur de la ligne
    // de réponse), sans influer sur la mise en forme du qcm
    const statsCount = utils.DOM.create('div', { class: 'statscount', text: String(count) })
    statsCount.style.left = String(percent) + '%'
    statsBar.appendChild(statsCount)
    li.appendChild(statsBar)
  }
  function showGoodAnswersOfStudents (second = ''): void {
    const container = document.getElementById('participant-list' + second)
    if (container === null) return
    // bouton "montrer/cacher" : un second clic annule l'affichage précédent
    const isShowing = container.classList.toggle('showingGood')
    setButtonActive('#btn-showGoodAnswers' + second, isShowing)
    goodAnswersShownByQuestion[second][effectiveQuestionIndex(second)] = isShowing
    if (!isShowing) {
      container.querySelectorAll('.markerid.hasgood').forEach(el => { el.classList.remove('hasgood') })
      return
    }
    let thisvotes, currentQ, currentQcm
    if (second === '') {
      thisvotes = votes
      currentQ = currentQuestionIndex
      currentQcm = $currentQuestions
    } else if (session.mode === 'duel') {
      // mode duel : un seul déroulé de diapos partagé par les deux équipes,
      // donc même question/qcm que le côté '' - seuls les votes diffèrent
      thisvotes = votes2
      currentQ = currentQuestionIndex
      currentQcm = $currentQuestions
    } else {
      thisvotes = votes2
      currentQ = currentQuestionIndex2
      currentQcm = $currentQuestions2
    }
    if (currentGroup === undefined) return
    const question = currentQcm[currentQ - 1]
    if (question === undefined) return
    const goodAnswers = utils.numberToLetter(question.getGoodAnswer())
    // pas de bonne réponse indiquée pour cette question : personne à colorer
    if (goodAnswers.length === 0) return
    for (const id in thisvotes.markersAnswers) {
      const answer = thisvotes.markersAnswers[id][currentQ - 1]
      if (answer !== undefined && answer.value.length > 0 && utils.array.areEqual(answer.value, goodAnswers)) {
        utils.DOM.addClass('marker' + id, 'hasgood')
      }
    }
  }
  function currentQuestionDiv (second: string): HTMLDivElement | null {
    let target = '#qcm-container' + second
    if (session.mode === 'normal' || session.mode === 'duel') {
      target += ' .question:nth-of-type(' + String(currentQuestionIndex) + ')'
    } else if (second === '') {
      target += ' .question:nth-of-type(' + String(currentQuestionIndex2) + ')'
    } else {
      target += ' .question:nth-of-type(' + String(currentQuestionIndex) + ')'
    }
    return document.querySelector(target) as HTMLDivElement | null
  }
  // recalcule et affiche les pourcentages/décomptes à partir des votes actuels,
  // sans toucher à l'état affiché/masqué (statsShown)
  function refreshStatsOfAnswers (second = ''): void {
    let thisvotes, currentQ
    if (session.mode === 'normal') {
      thisvotes = [votes]
      currentQ = currentQuestionIndex
    } else if (session.mode === 'duel') {
      thisvotes = [votes, votes2]
      currentQ = currentQuestionIndex
    } else if (second === '') {
      thisvotes = [votes2]
      currentQ = currentQuestionIndex2
    } else {
      thisvotes = [votes]
      currentQ = currentQuestionIndex
    }
    const targetDiv = currentQuestionDiv(second)
    if (targetDiv !== null) {
      answersStatistics(thisvotes, currentQ, targetDiv)
    }
  }
  // bouton "btn-slide-stats" : bascule l'affichage des pourcentages de vote
  function displayStatsOfAnswers (second = ''): void {
    const isShowing = !statsShown[second]
    statsShown[second] = isShowing
    statsShownByQuestion[second][effectiveQuestionIndex(second)] = isShowing
    // btn-slide-stats1 est un doublon de btn-slide-stats (même côté '')
    setButtonActive(second === '' ? '#btn-slide-stats, #btn-slide-stats1' : '#btn-slide-stats0', isShowing)
    if (!isShowing) {
      currentQuestionDiv(second)?.querySelectorAll('.statsbar').forEach(el => { el.remove() })
      return
    }
    // révéler les pourcentages arrête le scan : on ne veut plus que les votes
    // bougent une fois que la classe voit les résultats
    if (dectectionWithCamera && detection.isStarted()) {
      stopDetection(second)
      setPlayButtonState(second, false)
    }
    refreshStatsOfAnswers(second)
  }
  // réapplique "qui a juste"/"réponses données"/stats si c'était affiché sur cette
  // diapo la dernière fois qu'on l'a quittée (cf les 3 dicos *ByQuestion, tenus à
  // jour par les fonctions ci-dessus) — appelé en tout dernier par
  // nextQuestion()/previousQuestion(), une fois la transition d'affichage/scan
  // terminée : afficher les stats arrête le scan et pose #btn-slide-stop sur
  // "en pause" (cf displayStatsOfAnswers), un appel plus tôt se ferait écraser
  // par le startSlideActivity()/setPlayButtonState() qui suit dans nextQuestion.
  function restoreSlideToggleState (second: string): void {
    const q = effectiveQuestionIndex(second)
    if (goodAnswersShownByQuestion[second][q] === true) showGoodAnswersOfStudents(second)
    if (answersShownByQuestion[second][q] === true) showAnswersOfStudents(second)
    if (statsShownByQuestion[second][q] === true) displayStatsOfAnswers(second)
  }
  // [fork Primaria] el cronómetro arranca con un pequeño retraso; si se cambia de
  // diapositiva antes, ese arranque pendiente debe anularse (si no, el cronómetro de
  // la diapositiva anterior se pone en marcha encima de la nueva).
  function clearStartDelay (second: string): void {
    const id = startDelays[second]
    if (id !== null) { clearTimeout(id); startDelays[second] = null }
  }
  function clearAutoStopTimer (second: string): void {
    const timer = autoStopTimers[second]
    if (timer !== null) {
      clearTimeout(timer)
      autoStopTimers[second] = null
    }
  }
  // Ferme/annule le show en cours. session.init() la sauvegarde dès le
  // lancement (avant la moindre question) : si elle est annulée sans qu'aucun
  // résultat n'ait été enregistré (pendant l'appel, ou avant la fin de la
  // première question), on la supprime pour ne pas polluer la liste des stats.
  async function cancelShow (): Promise<void> {
    stopTimerMusic()
    calibrating = false
    clearStartDelay('')
    clearStartDelay('0')
    $tictoc.forEach((t, i) => {
      if (t !== null) {
        clearInterval(t)
        $tictoc[i] = null
      }
    })
    // Calcule et enregistre tout ce qui a déjà été voté avant la fermeture, même avant
    // la diapo FIN — demandé pour que le scan smartphone se comporte comme la webcam :
    // celle-ci accumule déjà question par question via stopDetection pendant le scan
    // (arrêt automatique ou manuel, cf detectionInterval/btn-slide-stop), mais en scan
    // smartphone-only detection.isStarted() (webcam LOCALE du poste) ne passe JAMAIS à
    // true — sans force:true ici (même raison que les branches FIN de nextQuestion()),
    // stopDetection() se contentait de relancer startDetection() sans jamais rien
    // calculer/enregistrer, et toute session fermée avant FIN perdait tous les votes
    // déjà reçus du téléphone.
    if (session !== undefined) {
      if (votes !== undefined) stopDetection('', true)
      if (session.mode === 'double' && votes2 !== undefined) stopDetection('0', true)
    }
    detection.stop()
    detection.stopSession()
    clearAutoStopTimer('')
    clearAutoStopTimer('0')
    // éteint la webcam plutôt que de la laisser tourner en arrière-plan ;
    // no-op si elle n'a jamais été démarrée (camera.stop vérifie srcObject)
    camera.stop(utils.DOM.getById('videotest') as HTMLVideoElement)
    stopScanSession()
    stopScanSession('0')
    // Ne conserve pas une session sans la moindre réponse VALIDÉE dès la 1re question —
    // session.results peut contenir une entrée avec une valeur vide '' pour un marqueur
    // simplement détecté mais jamais validé (cf Votes.setAnswer/getResults), ce qui ne
    // compte pas comme "une réponse donnée" : un simple results.length === 0 ne suffit
    // plus à le détecter maintenant que stopDetection() ci-dessus tourne systématiquement.
    const hasAnyAnswer = session !== undefined &&
      session.results.some((sideResults) => (sideResults ?? []).some(([, , value]) => value !== ''))
    if (session !== undefined && session.id !== 0 && !hasAnyAnswer) {
      await Session.delete(session.id)
    }
    utils.DOM.removeClass('qm-callroll', 'is-active')
    hideQCMCamShow()
  }
  function startDetection (second = ''): void {
    clearStartDelay(second)
    const tictocId = second === '0' ? 0 : 1
    const tictocTictocId = $tictoc[tictocId]
    if (tictocTictocId !== null) {
      clearInterval(tictocTictocId)
      $tictoc[tictocId] = null
    }
    if (second === '') {
      if($currentQuestions[currentQuestionIndex - 1] === undefined) return
    } else {
      if($currentQuestions2[currentQuestionIndex2 - 1] === undefined) return
    }
    let thisvotes: Votes
    let timeZero = Infinity
    let thisQuestion: Question
    updateVotesQuestion(second)
    if (second === '') {
      thisvotes = votes
      thisQuestion = $currentQuestions[currentQuestionIndex - 1]
    } else {
      thisvotes = votes2
      thisQuestion = $currentQuestions2[currentQuestionIndex2 - 1]
    }
    // nouvelle question : on repart d'un vote vierge côté détection.
    // thisvotes.markers est en convention "markerId imprimé" (1-based), la
    // session de détection travaille en id ArUco brut (0-based) : -1.
    // mode relais : seul le mini-groupe actif (des deux équipes) est attendu,
    // pas toute l'équipe - cf currentRelayMarkers/detectionInterval
    const relay = currentRelayMarkers()
    const expectedMarkers = relay !== undefined ? [...relay.a, ...relay.b] : playingMarkers(thisvotes.markers)
    detection.startSession(expectedMarkers.map((markerId) => markerId - 1))
    clearAutoStopTimer(second)
    clearRelayReveal()
    if (relay !== undefined) {
      const revealMarkers = [...relay.a, ...relay.b]
      relayRevealTimer = window.setTimeout(() => {
        relayRevealTimer = null
        // le reste de la liste s'estompe (cf CSS) pour que les élèves
        // interrogés ressortent depuis le fond de la salle
        document.getElementById('participant-list')?.classList.add('relay-revealed')
        document.getElementById('participant-list0')?.classList.add('relay-revealed')
        for (const markerId of revealMarkers) {
          document.getElementById('marker' + String(markerId))?.closest('.student')?.classList.add('is-relay-active')
        }
      }, relayRevealDelay * 1000)
    }
    if (thisQuestion.timedMode) {
      const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
      if ($divChrono !== null) {
        $divChrono.style.width = '100%'
      } else {
        const $divChronoContainer = utils.DOM.create('section', { class: 'chrono-container' })
        const $divChrono = utils.DOM.create('article', { class: 'chrono' })
        $divChronoContainer.appendChild($divChrono)
        document.getElementById('qcm-container' + second)?.prepend($divChronoContainer)
      }
    }
    utils.DOM.removeClass('cameraCopy', 'inactiv')
    startDelays[second] = window.setTimeout(() => {
      startDelays[second] = null
      timeZero = Date.now()
      if (thisQuestion.timedMode && $config.forkTimerMusic && !forkTimerStopped[second]) startTimerMusic(thisQuestion.duration, $config.forkTimerMusicStyle)
      $tictoc[tictocId] = setInterval(() => detectionInterval(thisQuestion, second, timeZero, thisvotes), 97)
    }, 500)
  }
  function startCountDown (second = ''): void {
    clearStartDelay(second)
    let timeZero = Infinity
    let thisQuestion = $currentQuestions[currentQuestionIndex - 1]
    if (second === '0') {
      thisQuestion = $currentQuestions2[currentQuestionIndex2 - 1]
    }
    if (!thisQuestion.timedMode) {
      return
    }
    const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
    if ($divChrono !== null) {
      $divChrono.style.width = '100%'
    } else {
      const $divChronoContainer = utils.DOM.create('section', { class: 'chrono-container' })
      const $divChrono = utils.DOM.create('article', { class: 'chrono' })
      $divChronoContainer.appendChild($divChrono)
      document.getElementById('qcm-container' + second)?.prepend($divChronoContainer)
    }
    const tictocId = second === '0' ? 0 : 1
    const tictocTictocId = $tictoc[tictocId]
    if (tictocTictocId !== null) {
      clearInterval(tictocTictocId)
      $tictoc[tictocId] = null
    }
    startDelays[second] = window.setTimeout(() => {
      startDelays[second] = null
      if (forkTimerStopped[second]) return
      timeZero = Date.now()
      if ($config.forkTimerMusic && thisQuestion.answers.length > 0) startTimerMusic(thisQuestion.duration, $config.forkTimerMusicStyle)
      $tictoc[tictocId] = setInterval(() => {
        if (forkTimerStopped[second]) {
          const id = $tictoc[tictocId]
          if (id !== null) clearInterval(id)
          $tictoc[tictocId] = null
          return
        }
        const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
        if (Date.now() - timeZero > thisQuestion.duration * 1000) {
          if ($divChrono !== null) {
            $divChrono.style.width = '0'
          }
          updateTimerNumber($divChrono?.parentElement ?? null, 0)
          const tictocTictocId = $tictoc[tictocId]
          if (tictocTictocId !== null) {
            clearInterval(tictocTictocId)
            $tictoc[tictocId] = null
          }
          // [fork Primaria] al acabar el tiempo: se cierran las respuestas y se muestra la correcta
          if ($config.forkTimeUpReveal && thisQuestion.answers.length > 0) onTimeUp(second)
          else nextQuestion(second)
        } else {
          const msLeft = thisQuestion.duration * 1000 - (Date.now() - timeZero)
          if ($divChrono !== null) {
            const timeLeft = Math.floor(msLeft * 100 / (thisQuestion.duration * 1000))
            $divChrono.style.width = String(timeLeft) + '%'
          }
          updateTimerNumber($divChrono?.parentElement ?? null, msLeft / 1000)
        }
      }, 97)
    }, 1000)
  }
  // Choisit entre scan (webcam/smartphone) et simple minutage pour la diapo
  // actuellement affichée côté `second` — centralise le point de décision utilisé à
  // la fois par startQCM (1re diapo) et nextQuestion (diapos suivantes). Une diapo
  // d'info (aucune réponse, cf CLAUDE.md/markdownQcm.ts) n'a rien à voter : ni la
  // webcam ni le scan smartphone ne sont sollicités pour elle, seul un minutage
  // éventuel reste actif (startCountDown est déjà un no-op silencieux sans minutage).
  function startSlideActivity (second = ''): void {
    forkTimerStopped[second] = false
    const thisQuestion = second === '0' ? $currentQuestions2[currentQuestionIndex2 - 1] : $currentQuestions[currentQuestionIndex - 1]
    if (thisQuestion !== undefined && thisQuestion.answers.length === 0) {
      // Arrête toute détection héritée de la diapo précédente (webcam locale
      // uniquement — cf commentaire ci-dessus sur le scan smartphone) sans
      // calculer/enregistrer de résultats via stopDetection() : il n'y a rien à
      // voter ici. Indispensable — sans ça, l'intervalle de detectionInterval()
      // de la question précédente continuait de tourner (jamais arrêté puisque
      // startDetection() n'est plus appelé pour cette diapo), et continuait
      // d'enregistrer des votes sous le nouveau numéro de question.
      detection.stop()
      detection.stopSession()
      clearAutoStopTimer(second)
      clearStartDelay(second)
      const tictocId = second === '0' ? 0 : 1
      const tictocTictocId = $tictoc[tictocId]
      if (tictocTictocId !== null) {
        clearInterval(tictocTictocId)
        $tictoc[tictocId] = null
      }
      utils.DOM.addClass('cameraCopy', 'inactiv')
      startCountDown(second)
      return
    }
    if (dectectionWithCamera) startDetection(second)
    else startCountDown(second)
  }
  // "N / Total" affiché pendant le diaporama : n'inclut pas les diapos d'info dans
  // le compte, et n'affiche rien tant que la diapo actuellement montrée en est une
  // elle-même — cf CLAUDE.md/markdownQcm.ts, une diapo d'info sert à informer la
  // classe sans "diapo N sur M" qui n'aurait pas de sens pour elle.
  function computeQuestionNumero (questions: Question[], position: number): string {
    const current = questions[position - 1]
    if (current === undefined || current.answers.length === 0) return ''
    const total = questions.filter(q => q.answers.length > 0).length
    const realPosition = questions.slice(0, position).filter(q => q.answers.length > 0).length
    return t('show.questionProgress', { current: realPosition, total })
  }
  function startCallRoll (group1: Group, group2?: Group) {
    const tictoc0 = $tictoc[0]
    if (tictoc0 !== null) {
      clearInterval(tictoc0)
      $tictoc[0] = null
    }
    const expectedIds = group1.getMarkerList().map((markerId) => markerId - 1)
    if (group2 !== undefined) expectedIds.push(...group2.getMarkerList().map((markerId) => markerId - 1))
    detection.startSession(expectedIds)
    $tictoc[0] = setInterval(() => {
      throttledDetect()
      // l'appel ne dépend que de la présence du marqueur dans l'image, pas de
      // l'orientation/réponse pointée : getResults() (réponses validées) ne convient
      // pas ici, on utilise getSeenIds() (marqueur lu assez souvent pour être présent,
      // quelle que soit sa lettre : une lecture isolée n'est pas une présence).
      const seenIds = detection.getSeenIds()
      if (seenIds.length > 0) {
        const mks: Record<number, string> = {}
        seenIds.forEach((id) => { mks[id] = 'seen' })
        markCalibrated(mks)
      }
    }, 97)
  }
  function stopCallRoll () {
    detection.stopSession()
    const tictoc0 = $tictoc[0]
    if (tictoc0 !== null) {
      clearInterval(tictoc0)
      $tictoc[0] = null
    }
  }
  function stopDetection (second = '', force = false): boolean {
    if (!detection.isStarted() && !force) {
      startDetection(second)
      if (scanPaused[second]) {
        scanPaused[second] = false
        sendSessionToScanner(second)
      }
      return false
    }
    function getResults (group: Group, answers: Record<number, Record<number, voteRecord>>): Array<[number, number, string]> {
      const results: Array<[number, number, string]> = []
      for (const [markerNumber, entry] of Object.entries(answers)) {
        const student = group.getStudentById(parseInt(markerNumber))
        let studentId = 0
        if (student !== undefined) {
          studentId = Number(student.id)
        }
        if (studentId === 0) {
          console.warn('getResults', 'studentId is 0', markerNumber, student)
          continue
        }
        for (const [questionNumber, subentry] of Object.entries(entry)) {
          const values = subentry.value
          results.push([Number(questionNumber), studentId, values.join(',') ?? ''])
        }
      }
      return results
    }
    stopTimerMusic()
    detection.stop()
    detection.stopSession()
    clearAutoStopTimer(second)
    clearStartDelay(second)
    utils.DOM.addClass('cameraCopy', 'inactiv')
    const tictocId = second === '0' ? 0 : 1
    const tictocTictocId = $tictoc[tictocId]
    if (tictocTictocId !== null) clearInterval(tictocTictocId)
    $tictoc[tictocId] = null
    // on enregistre les données de session plutôt que les données de vote
    if (second === '') {
      session.results[0] = getResults(session.constructedGroups[0], votes.markersAnswers)
      session.save().catch(err => { console.error(err) })
    }
    if (second === '0' || session.mode === 'duel') {
      session.results[1] = getResults(session.constructedGroups[1], votes2.markersAnswers)
      session.save().catch(err => { console.error(err) })
    }
    // si les pourcentages étaient affichés, les données doivent être à jour
    // maintenant que ce scan est terminé
    if (statsShown[second]) refreshStatsOfAnswers(second)
    return true
  }
  // Verrou anti-réentrance : `session` (le signal utilisé par le déclencheur
  // téléphone, cf onScannerConnected/msg.command === 'start' plus haut) n'est
  // assigné que très tard dans startQCMImpl, après plusieurs `await` (chargement
  // QCM/questions/élèves) — un clic sur le bouton "Démarrer" de ShowSettings.svelte
  // (aucune garde de son côté) presque simultané à une commande 'start' reçue du
  // téléphone passerait tous les deux avant cette assignation et lancerait
  // startQCMImpl() deux fois en parallèle. Le verrou couvre tous les appelants
  // (bouton poste, commande téléphone, ModalCallRoll) sans dépendre du moment où
  // `session` finit par être renseigné.
  let startingQCM = false

  async function startQCM (groups: Group[], rollCallIsOver = false): Promise<void> {
    if (startingQCM) return
    startingQCM = true
    try {
      await startQCMImpl(groups, rollCallIsOver)
    } finally {
      startingQCM = false
    }
  }

  async function startQCMImpl (groups: Group[], rollCallIsOver = false) {
    // liste des groupes sélectionnés ou créés via l'appel
    const mode = utils.forms.getRadioValue('qcm-mode-choice') ?? 'normal'
    const shuffleAnswersMode: boolean[] = [false]
    const shuffleQuestionsMonde: boolean[] = [false]
    const listsOfQCMs: string[][] = [[]]
    const listsOfQuestions: number[][] = [[]]
    const listOfConfigs: Array<Array<string | string[]>> = [[]]
    const listsOfStudents: number[][] = [[]]
    // liste des QCM sélectionnés
    const selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement
    if (selectQCM !== null) {
      for (const option of Array.from(selectQCM.options)) {
        if (option.selected && option.value !== '') {
          listsOfQCMs[0].push(option.value)
        }
      }
      // get questions id for each QCM
      for (const qcmId of listsOfQCMs[0]) {
        const qcm = await Qcm.load(Number(qcmId))
        listsOfQuestions[0] = listsOfQuestions[0].concat(qcm.questionsList)
      }
      // check if extract n questions from list
      const haveToExtract = utils.forms.getRadioValue('qcm-slides')
      if (haveToExtract === 'extract') {
        const newList = []
        const copyOfList = listsOfQuestions[0].slice()
        const num = utils.forms.getValue('qcm-slides-number')
        if (num === null || num === '' || num === undefined) {
          console.error('qcm-slides-number not found')
          return
        }
        const number = parseInt(num)
        for (let i = 0; i < number; i++) {
          const random = Math.floor(Math.random() * copyOfList.length)
          newList.push(copyOfList[random])
          copyOfList.splice(random, 1)
        }
        listsOfQuestions[0] = newList
      }
      // shuffle questions
      const orderOfQuestions = utils.forms.getRadioValue('qcm-order-questions')
      if (orderOfQuestions === 'random') {
        shuffleQuestionsMonde[0] = true
        if (haveToExtract !== 'extract') { // si extraction, c'est déjà random
          listsOfQuestions[0].sort(() => Math.random() - 0.5)
        }
      }
      const orderAnswers = utils.forms.getRadioValue('qcm-order-answers')
      // list of shuffled questions
      if (orderAnswers === 'random') {
        shuffleAnswersMode[0] = true
        // on mélange les réponses des questions et on stocke pour l'analyse des scores
        for (const [index, question] of listsOfQuestions[0].entries()) {
          const aQuestion = await Question.load(question)
          if (aQuestion.shuffleMode) {
            const conf = ['A', 'B', 'C', 'D'].slice(0, aQuestion.answers.length - 1)
            conf.sort(() => Math.random() - 0.5)
            listOfConfigs[0][index] = conf
          } else {
            listOfConfigs[0][index] = ''
          }
        }
      }
    } else {
      alert(t('show.selectAtLeastOneQcm'))
      return
    }
    if (mode === 'double') {
      listsOfQCMs.push([])
      listsOfQuestions.push([])
      listOfConfigs.push([])
      const selectQCM2 = utils.DOM.getById('select-qcm-choice0') as HTMLSelectElement
      if (selectQCM2 !== null) {
        for (const option of Array.from(selectQCM2.options)) {
          if (option.selected && option.value !== '') {
            listsOfQCMs[1].push(option.value)
          }
        }
      }
      if (listsOfQCMs[1].length === 0) {
        alert(t('show.selectAtLeastOneQcm2'))
        return
      }
      // get questions id for each QCM
      for (const qcmId of listsOfQCMs[1]) {
        const qcm = await Qcm.load(Number(qcmId))
        listsOfQuestions[1] = listsOfQuestions[1].concat(qcm.questionsList)
      }
      // check if extract n questions from list
      const haveToExtract = utils.forms.getRadioValue('qcm-slides0')
      if (haveToExtract === 'extract') {
        const newList = []
        const copyOfList = listsOfQuestions[1].slice()
        const num = utils.forms.getValue('qcm-slides-number0')
        if (num === null || num === '' || num === undefined) {
          console.error('qcm-slides-number not found')
          return
        }
        const number = parseInt(num)
        for (let i = 0; i < number; i++) {
          const random = Math.floor(Math.random() * copyOfList.length)
          newList.push(copyOfList[random])
          copyOfList.splice(random, 1)
        }
        listsOfQuestions[1] = newList
      }
      // shuffle questions
      const orderOfQuestions = utils.forms.getRadioValue('qcm-order-questions0')
      if (orderOfQuestions === 'random') {
        shuffleQuestionsMonde[1] = true
        if (haveToExtract !== 'extract') { // si extraction, c'est déjà random
          listsOfQuestions[1].sort(() => Math.random() - 0.5)
        }
      }
      const orderAnswers = utils.forms.getRadioValue('qcm-order-answers')
      // list of shuffled questions
      if (orderAnswers === 'random') {
        shuffleAnswersMode[1] = true
        // on mélange les réponses des questions et on stocke pour l'analyse des scores
        for (const [index, question] of listsOfQuestions[1].entries()) {
          const aQuestion = await Question.load(question)
          if (aQuestion.shuffleMode) {
            const conf = ['A', 'B', 'C', 'D'].slice(0, aQuestion.answers.length - 1)
            conf.sort(() => Math.random() - 0.5)
            listOfConfigs[1][index] = conf
          } else {
            listOfConfigs[1][index] = ''
          }
        }
      }
    }
    // listes des élèves
    const selectGroup = utils.DOM.getById('select-group-choice') as HTMLSelectElement
    let group1, group2
    const groupIds = []
    if (selectGroup !== null && mode !== 'double') {
      for (const option of Array.from(selectGroup.options)) {
        if (option.selected && option.value !== '') {
          groupIds.push(Number(option.value))
        }
      }
      if (groupIds.length > 2) {
        alert(t('show.tooManyGroupsSelected'))
        return
      } else if (mode === 'normal' && groupIds.length > 1) {
        alert(t('show.tooManyGroupsSelected'))
        return
      } else if (mode === 'normal') {
        group1 = Group.getGroupById(Number(groupIds[0]), groups) as Group
        listsOfStudents[0] = Object.keys(group1.students).map((i) => Number(i))
      } else if (mode === 'duel') {
        if (groupIds.length === 1) {
          // usage des sous-groupes si existants
          const group0 = Group.getGroupById(Number(groupIds[0]), groups) as Group
          if (group0.subgroups[0].length === 0 || group0.subgroups[1].length === 0) {
            alert(t('show.groupNoSubgroups'))
            return
          } else {
            listsOfStudents[0] = group0.subgroups[0]
            listsOfStudents[1] = group0.subgroups[1]
            group1 = new Group(t('show.groupA'))
            for (const id of group0.subgroups[0]) {
              if(group0.students[id] === undefined) {
                continue
              }
              group1.pushStudent(await Student.load(id))
            }
            group2 = new Group(t('show.groupB'))
            for (const id of group0.subgroups[1]) {
              if(group0.students[id] === undefined) {
                continue
              }
              group2.pushStudent(await Student.load(id))
            }
          }
        } else if (groupIds.length === 2) {
          group1 = Group.getGroupById(Number(groupIds[1]), groups) as Group
          group2 = Group.getGroupById(Number(groupIds[0]), groups) as Group
          // comparer les numéros de marqueurs des groupes
          let double = false
          for (const key of Object.keys(group1.students)) {
            for (const key2 of Object.keys(group2.students)) {
              if (group1.students[Number(key)].markerId === group2.students[Number(key2)].markerId) {
                double = true
                break
              }
            }
            if (double) {
              alert(t('show.duplicateMarkerInGroups'))
              return
            }
          }
        }
      }
    } else {
      // mode double : quel groupe/sous-groupe est assigné à chaque qcm est
      // déterminé par l'état "checked" des radios groupqcmselect(0|1) et
      // groupqcmselect2(0|1) (toujours à jour), jamais par la valeur qu'elles
      // portent (groupId[,sous-groupe]) qui peut dater d'une sélection de
      // groupe précédente si setQcmGroupSelect() n'a pas eu l'occasion de se
      // resynchroniser depuis (ex. sous-groupes définis après coup via la
      // modale "Sous-groupes", qui ne rappelle pas setQcmGroupSelect()).
      // On revalide donc tout ici à partir de la sélection actuelle plutôt
      // que de faire confiance à cet état potentiellement obsolète.
      const doubleSelectGroup = utils.DOM.getById('select-group-choice') as HTMLSelectElement
      const selectedGroupIds: number[] = []
      if (doubleSelectGroup !== null) {
        for (const option of Array.from(doubleSelectGroup.options)) {
          if (option.selected && option.value !== '') selectedGroupIds.push(Number(option.value))
        }
      }
      if (selectedGroupIds.length !== 1 && selectedGroupIds.length !== 2) {
        alert(t('show.selectGroupsForDouble'))
        return
      }
      const qcm1WantsFirstOption = (document.getElementById('groupqcmselect0') as HTMLInputElement | null)?.checked === true
      const qcm2WantsFirstOption = (document.getElementById('groupqcmselect20') as HTMLInputElement | null)?.checked === true
      if (selectedGroupIds.length === 1) {
        const group0 = Group.getGroupById(selectedGroupIds[0], groups) as Group
        if (group0.subgroups[0].length === 0 || group0.subgroups[1].length === 0) {
          alert(t('show.groupNoTwoSubgroups'))
          return
        }
        const idx1 = qcm1WantsFirstOption ? 0 : 1
        const idx2 = qcm2WantsFirstOption ? 0 : 1
        listsOfStudents[0] = group0.subgroups[idx1]
        listsOfStudents[1] = group0.subgroups[idx2]
        group1 = new Group(t('show.groupA'))
        for (const id of group0.subgroups[idx1]) {
          if (group0.students[id] === undefined) continue
          group1.pushStudent(await Student.load(id))
        }
        group2 = new Group(t('show.groupB'))
        for (const id of group0.subgroups[idx2]) {
          if (group0.students[id] === undefined) continue
          group2.pushStudent(await Student.load(id))
        }
      } else {
        const groupA = Group.getGroupById(selectedGroupIds[0], groups) as Group
        const groupB = Group.getGroupById(selectedGroupIds[1], groups) as Group
        // comparer les numéros de marqueurs des groupes : sinon impossible de
        // savoir à quel qcm rattacher la réponse d'un marqueur détecté
        let duplicate = false
        for (const key of Object.keys(groupA.students)) {
          for (const key2 of Object.keys(groupB.students)) {
            if (groupA.students[Number(key)].markerId === groupB.students[Number(key2)].markerId) {
              duplicate = true
              break
            }
          }
          if (duplicate) break
        }
        if (duplicate) {
          alert(t('show.duplicateMarkerInGroups'))
          return
        }
        group1 = qcm1WantsFirstOption ? groupA : groupB
        group2 = qcm2WantsFirstOption ? groupA : groupB
        listsOfStudents[0] = Object.keys(group1.students).map((i) => Number(i))
        listsOfStudents[1] = Object.keys(group2.students).map((i) => Number(i))
      }
    }
    const groupsList = [groupIds, listsOfStudents[0], listsOfStudents[1]]
    const questionsList: Array<Array<[number, string | string[]]>> = []
    questionsList.push([])
    for (const [index, question] of listsOfQuestions[0].entries()) {
      questionsList[0].push([question, listOfConfigs[0][index]])
    }
    if (listsOfQuestions[1] !== undefined) {
      questionsList.push([])
      for (const [index, question] of listsOfQuestions[1].entries()) {
        questionsList[1].push([question, listOfConfigs[1][index]])
      }
    }
    // C'est parti
    session = new Session(mode, listsOfQCMs, questionsList, groupsList, shuffleAnswersMode, shuffleQuestionsMonde)
    if (group1 !== undefined) {
      session.constructedGroups[0] = group1
    }
    if (group2 !== undefined) {
      session.constructedGroups[1] = group2
    }
    await session.init()
    // démarrage de la détection
    dectectionWithCamera = false
    const videoElement = utils.DOM.getById('videotest') as HTMLVideoElement
    // Choix "Caméra" de ShowSettings.svelte (camera-mode-choice) : webcam seule,
    // smartphone seul (la webcam ne doit pas s'allumer), ou les deux cumulés.
    const cameraMode = utils.forms.getRadioValue('camera-mode-choice') ?? 'webcam'
    if (cameraMode === 'smartphone') {
      // une session précédente peut avoir laissé la webcam allumée (rare, mais
      // possible si le professeur change de choix entre deux QCM enchaînés) —
      // on s'assure explicitement qu'elle reste éteinte ici.
      if (camera.isReady) camera.stop(videoElement)
      // #cameraCopy garde le dernier flux dessiné par markerdetection.ts : sans
      // ce nettoyage, une image webcam d'une session précédente restait visible
      // (juste assombrie par .inactiv) alors qu'aucune caméra n'est active ici.
      const cameraCopy = utils.DOM.getById('cameraCopy') as HTMLCanvasElement | null
      cameraCopy?.getContext('2d')?.clearRect(0, 0, cameraCopy.width, cameraCopy.height)
      utils.DOM.addClass('cameraCopy', 'inactiv')
    } else {
      if (!camera.isReady && videoElement !== null) {
        // la session précédente a coupé la webcam en se terminant
        // (camera.stop(), cf nextQuestion/cancelShow) : on la rallume avant de
        // vérifier isReady, sinon une nouvelle session enchaînée juste après
        // démarrait toujours sans caméra
        await camera.start(videoElement)
      }
      if (camera.isReady) {
        dectectionWithCamera = detection.start(videoElement)
      }
    }
    const howTostart = utils.forms.getRadioValue('qcm-start')
    utils.DOM.removeClass('QCMCamShow', 'double')
    utils.DOM.removeClass('QCMCamShow', 'duel')
    // [fork Primaria] sin webcam (solo móvil, o la webcam no arrancó) no se reserva su hueco
    document.getElementById('QCMCamShow')?.classList.toggle('fork-nocam', !dectectionWithCamera)
    // [fork Primaria] calibrado: antes de empezar se leen todas las tarjetas; solo
    // juegan las leídas (y las que aparezcan después, que se incorporan tarde)
    const calibrate = $config.forkCalibration
    if ((howTostart === 'appel' || calibrate) && !rollCallIsOver && group1 !== undefined) {
      callRoll(group1, group2)
      return
    }
    if (rollCallIsOver) finishCalibration()
    sessionCalibrated = rollCallIsOver && calibrate
    for (const group of [group1, group2]) {
      if (group === undefined) continue
      for (const key in group.students) {
        const student = group.students[key]
        // los grupos rehechos (sub-grupos, dúo) no conservan la presencia: se toma del calibrado
        student.present = rollCallIsOver ? calibratedMarkers.has(student.markerId) : true
      }
    }
    utils.DOM.addClass('show-settings', 'is-hidden')
    utils.DOM.removeClass('QCMCamShow', 'is-hidden')
    scheduleFitNames()
    setStyleSheetColor('destroy')
    let addCache = false
    if (howTostart === 'hidden') addCache = true
    if (session.questions[0].length > 0) {
      // couleurs du qcm
      const qcmparams = await Qcm.load(Number(session.qcms[0][0]))
      const qcm1 = new Qcm('QCM 1', 'qcmcam2')
      for (const questionconf of session.questions[0]) {
        qcm1.questionsList.push(Number(questionconf[0]))
      }
      // TODO : deux qcm possibles, en parallèle
      // [fork] la copia de trabajo no traía los colores elegidos en el editor:
      // el diaporama mostraba siempre los colores por defecto
      qcm1.colors = [...qcmparams.colors]
      qcm1.coloredAnswers = qcmparams.coloredAnswers
      if (qcmparams.name !== 'QCM vide') {
        currentQcm.set(qcm1)
        setStyleSheetColor('1')
        currentQuestionIndex = 1
        // nouvelle session : pas de mémoire d'un précédent diaporama (cf
        // goodAnswersShownByQuestion et ses jumeaux, restaurés par slideMarkersReset)
        goodAnswersShownByQuestion[''] = {}
        answersShownByQuestion[''] = {}
        statsShownByQuestion[''] = {}
        const isColored = qcmparams.coloredAnswers
        const questions = await qcm1.loadQuestions()
        currentQuestions.set(questions)
        slidePopulate(questions, '', addCache, isColored)
        const numero = document.getElementById('qcm-numero'+(session.mode === 'double' ? '1' : '')) as HTMLElement
        numero.innerHTML = computeQuestionNumero(questions, 1)
      }
      if (session.mode === 'duel') {
        utils.DOM.addClass('QCMCamShow', 'duel')
        duelSubMode = utils.forms.getRadioValue('qcm-duel-mode') === 'relay' ? 'relay' : 'team'
        relayRevealDelay = Number(utils.forms.getValue('qcm-duel-relay-delay') ?? '3')
        if (duelSubMode === 'relay' && group1 !== undefined && group2 !== undefined) {
          relayGroupsA = computeRelayGroups(group1, qcm1.questionsList.length)
          relayGroupsB = computeRelayGroups(group2, qcm1.questionsList.length)
        } else {
          relayGroupsA = []
          relayGroupsB = []
        }
      }
      if (session.mode === 'double') {
        utils.DOM.addClass('QCMCamShow', 'double')
        const getqcm = await Qcm.load(Number(session.qcms[1][0]))
        const qcm2 = new Qcm('QCM 2', 'qcmcam2')
        for (const questionconf of session.questions[1]) {
          qcm2.questionsList.push(Number(questionconf[0]))
        }
        qcm2.colors = [...getqcm.colors]
        qcm2.coloredAnswers = getqcm.coloredAnswers
        if (getqcm.name !== 'QCM vide') {
          currentQcm2.set(qcm2)
          setStyleSheetColor('0')
          currentQuestionIndex2 = 1
          goodAnswersShownByQuestion['0'] = {}
          answersShownByQuestion['0'] = {}
          statsShownByQuestion['0'] = {}
          const isColored = getqcm.coloredAnswers
          let addCache = false
          if (howTostart === 'hidden') addCache = true
          const questions = await qcm2.loadQuestions()
          currentQuestions2.set(questions)
          slidePopulate(questions, '0', addCache, isColored)
          const numero = document.getElementById('qcm-numero0') as HTMLElement
          numero.innerHTML = computeQuestionNumero(questions, 1)
        }
      }
      if (group1 !== undefined) {
        slideGroupPopulate(group1)
        slideMarkersReset()
        votes = new Votes(group1.getMarkerList())
      }
      if (group2 !== undefined) {
        slideGroupPopulate(group2, '0')
        slideMarkersReset('0')
        votes2 = new Votes(group2.getMarkerList())
      }
      if (mode === 'double') {
        // deux qcm affichés côte à côte : les noms cachés (numéros seuls)
        // laissent plus de place et évitent de mélanger les deux listes
        document.getElementById('participant-list')?.classList.add('onlyNumbers')
        document.getElementById('participant-list0')?.classList.add('onlyNumbers')
      }
      utils.DOM.removeClass('qm-diaporama-selection', 'is-active')
      // démarrer la détection ne peut commencer avant
      if (!addCache) {
        updateVotesQuestion()
        if (mode === 'double') updateVotesQuestion('0')
        startSlideActivity()
        if (mode === 'double') startSlideActivity('0')
        // scan par smartphone indépendant de la webcam (dectectionWithCamera) —
        // pas en duel (compétition en temps réel, pas de sens sans la même
        // réactivité que la webcam, cf commentaire plus haut), et seulement si
        // le choix "Caméra" de ShowSettings.svelte l'inclut (smartphone/both) ;
        // un côté en normal/double, les deux en double. startScanSession() est
        // idempotent (no-op si déjà démarré, cf syncPreShowScanSessions) : un
        // téléphone a pu s'appairer dès les réglages, avant que la moindre
        // question n'existe. sendSessionToScanner() doit donc être rappelé ici
        // explicitement : le seul autre appelant du tout premier message
        // `session` est onScannerConnected (Show.svelte), qui s'est alors déjà
        // déclenché trop tôt (votes encore undefined à ce moment-là, cf
        // sendSessionToScanner) et n'enverra plus rien de lui-même par la suite —
        // sans ce rappel, un téléphone appairé avant le démarrage ne recevait
        // jamais aucun message `session`, restait bloqué sur son bouton
        // "Démarrer" et n'affichait jamais les cartes manquantes.
        if (mode !== 'duel' && cameraMode !== 'webcam') {
          void startScanSession()
          sendSessionToScanner()
        }
        if (mode === 'double' && cameraMode !== 'webcam') {
          void startScanSession('0')
          sendSessionToScanner('0')
        }
      }
    }
  }
  function callRoll (group1: Group, group2?: Group) {
    calibrating = true
    calibratedMarkers.clear()
    calibrationGroups = [group1, group2]
    utils.DOM.removeClass('qm-diaporama-selection', 'is-active')
    utils.DOM.addClass('qm-callroll', 'is-active')
    // el móvil también calibra: se le pide leer todas las tarjetas del grupo
    sendCalibrationToScanner('')
    sendCalibrationToScanner('0')
    const $presentContainer = utils.DOM.getById('presents-container')
    const $absentContainer = utils.DOM.getById('absents-container')
    if ($presentContainer !== null && $absentContainer !== null) {
      $presentContainer.innerHTML = ''
      $absentContainer.innerHTML = ''
    }
    if (group1 !== undefined) {
      callRollPopulate(group1)
    }
    if (group2 !== undefined) {
      callRollPopulate(group2)
    }
    startCallRoll(group1, group2)
  }
  function callRollPopulate (group: Group) {
    const $container = utils.DOM.getById('absents-container')
    if ($container !== null) {
      // [fork] sin vaciar aquí: callRoll() ya lo hace, y con dos grupos el segundo
      // borraba la lista del primero
      for (const key in group.students) {
        const student = group.students[key]
        student.present = false
        const $containerstudent = utils.DOM.create('article', { class: 'student', id: 'student' + String(student.markerId) })
        $containerstudent.dataset.markerId = String(student.markerId)
        const $number = utils.DOM.create('div', { text: String(student.markerId), class: 'markerid' })
        const $div = utils.DOM.create('div', { class: 'studentname', text: ((student.firstname ?? '') + ' ' + (student.name ?? '').trim()) })
        $containerstudent.appendChild($number)
        $containerstudent.appendChild($div)
        $container.appendChild($containerstudent)
      }
    }
  }
  function callRollSetPresentState (group1: Group, group2?: Group) {
    // changer les participants présents de place
    const $presentContainer = utils.DOM.getById('presents-container')
    const $absentContainer = utils.DOM.getById('absents-container')
    if ($presentContainer !== null && $absentContainer !== null) {
      if ($absentContainer.children.length > 0) {
        for (const absent of Array.from($absentContainer.children)) {
          for (const key in group1.students) {
            const student = group1.students[key]
            if ((absent as HTMLElement).dataset.markerId === String(student.markerId) && student.present) {
              $presentContainer.appendChild(absent)
            }
          }
        }
        if (group2 !== undefined) {
          for (const absent of Array.from($absentContainer.children)) {
            for (const key in group2.students) {
              const student = group2.students[key]
              if ((absent as HTMLElement).dataset.markerId === String(student.markerId) && student.present) {
                $presentContainer.appendChild(absent)
              }
            }
          }
        }
      } else {
        stopCallRoll()
      }
    }
  }
  function slidePopulate (questions: Question[], second = '', addCache = false, isColored = false) {
    const qcmContainer = utils.DOM.getById('qcm-container' + second)
    if (qcmContainer !== null) {
      qcmContainer.innerHTML = ''
      if (isColored) {
        qcmContainer.classList.add('colored')
      } else {
        qcmContainer.classList.remove('colored')
      }
      // [fork Primaria] thème, fond sombre et formes des diapositives
      applySlideTheme(qcmContainer, $config)
      applySlideTheme(document.getElementById('QCMCamShow'), $config)
    }
    if (addCache) {
      slideAddCache(second)
    }
    for (const [index, question] of questions.entries()) {
      let defaultClass = 'question minus100'
      if (index === 0) defaultClass = 'question slidein'
      const questionContainer = utils.DOM.create('div', { id: 'questionContainer' + String(index), class: defaultClass })
      if (!isNaN(question.textSize)) questionContainer.style.fontSize = String(question.textSize) + 'em'
      questionContainer.classList.add(question.displayMode)
      // Diapo d'info (aucune réponse, cf CLAUDE.md/markdownQcm.ts) : masque la
      // liste de réponses vide (sinon un bloc flex vide reste visible sous le
      // texte, cf styles/question.css) plutôt que de la retirer du DOM — les boutons
      // "bonne réponse"/"stats" du diaporama restent inoffensifs (ils ciblent un
      // .answers vide, sans effet visible) sans code supplémentaire pour les
      // désactiver spécifiquement sur cette diapo.
      if (question.answers.length === 0) questionContainer.classList.add('info-slide')
      const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type })
      const $divHeader = utils.DOM.create('div')
      $divHeader.innerHTML = question.content
      questionHeader.appendChild($divHeader)
      const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type }) as HTMLOListElement
      const answersList = [...question.answers]
      // if (question.shuffleMode) utils.array.shuffle(answersList)
      let thisIndex = 0
      if (session.mode === 'double' && second === '0') {
        thisIndex = 1
      }
      if (session.questions[thisIndex][index][1] !== undefined) {
        const order = session.questions[thisIndex][index][1]
        for (let i = 0, len = question.answers.length; i < len; i++) {
          answersList[order.indexOf(['A', 'B', 'C', 'D'][i])] = question.answers[i]
        }
      }
      for (const answer of answersList) {
        const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
        if (answer.content === '') answerContent.innerHTML = '<p>&nbsp;</p>'
        else answerContent.innerHTML = answer.content
        if (answer.isCorrect) { answerContent.classList.add('is-correct') }
        answersContainer.appendChild(answerContent)
      }
      questionContainer.appendChild(questionHeader)
      questionContainer.appendChild(answersContainer)
      qcmContainer?.appendChild(questionContainer)
    }
    renderLatex('qcm-container' + second, { sansSerif: $config.katexSansSerif })
    const fin = utils.DOM.create('div', { id: 'slideEnd' + second, class: 'question fin minus100' })
    const finLabel = utils.DOM.create('div', { text: t('show.slideEnd') })
    fin.appendChild(finLabel)
    fin.appendChild(createSeeScoresButton())
    qcmContainer?.appendChild(fin)
    setQCMQuestionFontSize()
  }
  // session.id est déjà attribué à ce stade (session.init() est attendu au
  // démarrage du show, cf startQCM) : pas besoin d'attendre la fin de la
  // session pour le connaître. Appelée à la fois par slidePopulate() (contenu
  // par défaut de la diapo FIN) et showDuelFinale() (qui réécrit entièrement
  // #slideEnd avec le podium, donc doit rajouter le bouton après coup).
  function createSeeScoresButton (): HTMLButtonElement {
    const btnSeeScores = utils.DOM.createButton({ class: 'button is-info', text: t('show.seeScores') })
    btnSeeScores.onclick = (event) => {
      pendingStatsSessionId.set(session.id)
      goToView(event, 'stats')
    }
    return btnSeeScores
  }
  function slideAddCache (second = '') {
    if (dectectionWithCamera && detection.isStarted()) {
      stopDetection(second)
      setPlayButtonState(second, false)
    }
    const qcmContainer = utils.DOM.getById('qcm-container' + second)
    const cacheIsActiv = document.querySelector('#qcm-container' + second + ' .qcm-cache')
    if (cacheIsActiv !== null) {
      qcmContainer?.removeChild(cacheIsActiv)
      // on démarre la détection quand on enlève le cache
      if (dectectionWithCamera) startDetection(second)
      else startCountDown(second)
      setPlayButtonState(second, true)
      return
    }
    const divCache = utils.DOM.create('div', { id: 'qcm-cache' + second, class: 'qcm-cache' })
    divCache.innerHTML = '<div><i class="ri-play-circle-line ri-5x"></i></div>'
    divCache.onclick = () => {
      qcmContainer?.removeChild(divCache)
      if (dectectionWithCamera) startDetection(second)
      else startCountDown(second)
      setPlayButtonState(second, true)
    }
    qcmContainer?.appendChild(divCache)
  }
  function slideGroupPopulate (group: Group, second = '') {
    const $groupContainer = utils.DOM.getById('participant-list' + second)
    const $absentContainer = utils.DOM.create('div', { id: 'absents-list' + second })
    if ($groupContainer !== null) {
      $groupContainer.innerHTML = ''
      currentGroup = group
      const studentsIdsByMarkers = group.orderedByMarkersIdStudentsIds
      for (const key of studentsIdsByMarkers) {
        const student = group.students[key]
        const studentContainer = utils.DOM.create('article', { id: 'studentContainer' + String(key), class: 'student' })
        const studentMarker = utils.DOM.create('div', { id: 'marker' + String(student.markerId), class: 'markerid', text: String(student.markerId) })
        const studentName = utils.DOM.create('div', { class: 'studentname', text: ((student.firstname ?? '') + ' ' + (student.name ?? '')).trim() })
        studentContainer.appendChild(studentMarker)
        studentContainer.appendChild(studentName)
        if (student.present) {
          $groupContainer.appendChild(studentContainer)
        } else {
          $absentContainer.appendChild(studentContainer)
        }
      }
      if ($absentContainer.children.length > 0) {
        const $header = utils.DOM.create('h3', { text: t('show.absentsHeader') })
        $absentContainer.prepend($header)
        // [fork] con calibrado, las tarjetas no leídas no salen (se incorporan si votan)
        if (sessionCalibrated) $absentContainer.classList.add('fork-not-playing')
        $groupContainer.appendChild($absentContainer)
      }
    }
    scheduleFitNames()
  }
  function showNamesOfStudents (second = ''): void {
    document.getElementById('participant-list' + String(second))?.classList.toggle('onlyNumbers')
    scheduleFitNames()
  }
  function showAnswersOfStudents (second = ''): void {
    const container = document.getElementById('participant-list' + second)
    if (container === null) return
    // bouton "montrer/cacher" : un second clic retire les lettres affichées
    const isShowing = container.classList.toggle('showingAnswers')
    setButtonActive('#btn-showAnswers' + second, isShowing)
    answersShownByQuestion[second][effectiveQuestionIndex(second)] = isShowing
    if (!isShowing) {
      container.querySelectorAll('.markerid.showsAnswer').forEach(el => {
        el.classList.remove('showsAnswer', 'answerIsGood')
        el.removeAttribute('data-answer')
      })
      return
    }
    let thisvotes, currentQ, currentQcm
    if (second === '') {
      thisvotes = votes
      currentQ = currentQuestionIndex
      currentQcm = $currentQuestions
    } else if (session.mode === 'duel') {
      // mode duel : un seul déroulé de diapos partagé par les deux équipes,
      // donc même question/qcm que le côté '' - seuls les votes diffèrent
      thisvotes = votes2
      currentQ = currentQuestionIndex
      currentQcm = $currentQuestions
    } else {
      thisvotes = votes2
      currentQ = currentQuestionIndex2
      currentQcm = $currentQuestions2
    }
    if (currentGroup === undefined) return
    const question = currentQcm[currentQ - 1]
    const goodAnswers = question !== undefined ? utils.numberToLetter(question.getGoodAnswer()) : []
    for (const id in thisvotes.markersAnswers) {
      const answer = thisvotes.markersAnswers[id][currentQ - 1]
      const givenLetters = answer !== undefined ? answer.value : []
      if (givenLetters.length === 0) continue
      const marker = utils.DOM.getById('marker' + id)
      if (marker === null) continue
      const isCorrect = goodAnswers.length > 0 && utils.array.areEqual(givenLetters, goodAnswers)
      marker.classList.add('showsAnswer')
      marker.classList.toggle('answerIsGood', isCorrect)
      // la réponse s'affiche à côté du numéro (::after sur data-answer), pas
      // dans le div .markerid lui-même
      marker.dataset.answer = givenLetters.join('')
    }
  }
  // sélectionne au hasard un participant répondant au critère demandé et l'affiche
  // en valeur (surlignage dans la liste + modale) ; pas d'indication juste/faux
  function selectRandomStudent (second: string, filter: 'any' | 'good' | 'bad'): void {
    let thisvotes, currentQ, currentQcm
    if (second === '') {
      thisvotes = votes
      currentQ = currentQuestionIndex
      currentQcm = $currentQuestions
    } else if (session.mode === 'duel') {
      // mode duel : un seul déroulé de diapos partagé par les deux équipes,
      // donc même question/qcm que le côté '' - seuls les votes diffèrent
      thisvotes = votes2
      currentQ = currentQuestionIndex
      currentQcm = $currentQuestions
    } else {
      thisvotes = votes2
      currentQ = currentQuestionIndex2
      currentQcm = $currentQuestions2
    }
    // currentGroup est un état global écrasé par le dernier groupe peuplé
    // (slideGroupPopulate) : en duel/double, resoudre l'équipe via
    // session.constructedGroups, indexé comme dans stopDetection/getResults
    // ('' -> 0, '0' -> 1), pas via currentGroup qui pointerait sur la
    // mauvaise équipe pour le côté ''
    const group = session.constructedGroups[second === '0' ? 1 : 0]
    if (group === undefined) return
    const question = currentQcm[currentQ - 1]
    const goodAnswers = question !== undefined ? utils.numberToLetter(question.getGoodAnswer()) : []
    const candidates: string[] = []
    for (const id in thisvotes.markersAnswers) {
      const answer = thisvotes.markersAnswers[id][currentQ - 1]
      const givenLetters = answer !== undefined ? answer.value : []
      if (givenLetters.length === 0) continue
      const isCorrect = goodAnswers.length > 0 && utils.array.areEqual(givenLetters, goodAnswers)
      if (filter === 'good' && !isCorrect) continue
      if (filter === 'bad' && (isCorrect || goodAnswers.length === 0)) continue
      candidates.push(id)
    }
    if (candidates.length === 0) return
    const alreadySelected = alreadySelectedStudents[second]
    // on évite de retirer un élève déjà interrogé sur cette question tant qu'il
    // en reste d'autres ; une fois tous tirés, on relance un cycle complet
    let pool = candidates.filter(id => !alreadySelected.has(Number(id)))
    if (pool.length === 0) {
      alreadySelected.clear()
      pool = candidates
    }
    const markerId = Number(pool[Math.floor(Math.random() * pool.length)])
    const student = group.getStudentById(markerId)
    if (student === undefined) return
    alreadySelected.add(markerId)
    showSelectedUser(markerId, ((student.firstname ?? '') + ' ' + (student.name ?? '')).trim())
  }
  function showSelectedUser (markerId: number, name: string): void {
    document.querySelectorAll('.student.is-selected-user').forEach(el => { el.classList.remove('is-selected-user') })
    document.getElementById('marker' + String(markerId))?.closest('.student')?.classList.add('is-selected-user')
    const nameEl = document.getElementById('selected-user-name')
    if (nameEl !== null) nameEl.textContent = name
    document.getElementById('selected-user-modal')?.classList.add('is-active')
  }
  function closeSelectedUser (): void {
    document.getElementById('selected-user-modal')?.classList.remove('is-active')
    document.querySelectorAll('.student.is-selected-user').forEach(el => { el.classList.remove('is-selected-user') })
  }
  function selectOneUser (second = ''): void { selectRandomStudent(second, 'any') }
  function selectUserHasGood (second = ''): void { selectRandomStudent(second, 'good') }
  function selectUserHasBad (second = ''): void { selectRandomStudent(second, 'bad') }
  // [fork Primaria] «Han respondido X / N» encima de la lista de nombres, con un
  // «ding» cada vez que se registra una respuesta nueva (no al cambiar de diapositiva)
  let forkLastAnswered = -1

  // [fork Primaria] Calibrado al empezar (Ajustes, activado por defecto): se pasa
  // lista leyendo todas las tarjetas (webcam y/o móvil). Las no leídas no juegan ni
  // cuentan en «Han respondido X / N»; si una vota más tarde, se incorpora entonces.
  let calibrating = false
  let sessionCalibrated = false
  let calibrationGroups: Array<Group | undefined> = []
  const calibratedMarkers = new Set<number>()
  function markCalibrated (mks: Record<number, string>): void {
    for (const id in mks) calibratedMarkers.add(Number(id) + 1)
    const [group1, group2] = calibrationGroups
    if (group1 === undefined) return
    group1.getPresents(mks)
    group2?.getPresents(mks)
    callRollSetPresentState(group1, group2)
  }
  function sendCalibrationToScanner (second: string): void {
    const link = scannerLinks[second]
    if (!calibrating || link === undefined || calibrationGroups[0] === undefined) return
    const markers = [...calibrationGroups[0]?.getMarkerList() ?? [], ...calibrationGroups[1]?.getMarkerList() ?? []]
    // «pregunta 0»: no existe en el diaporama (las preguntas empiezan en 1)
    link.send({ v: 1, type: 'session', expectedIds: [...new Set(markers)].map(m => m - 1), question: 0, multipleAnswerMode: false, changeOpinion: true, arucoSet: detection.getArucoSet() })
  }
  function finishCalibration (): void {
    if (!calibrating) return
    calibrating = false
    stopCallRoll()
    scannerLinks['']?.send({ v: 1, type: 'sessionEnd', question: 0 })
    scannerLinks['0']?.send({ v: 1, type: 'sessionEnd', question: 0 })
  }
  function playingMarkers (markers: number[]): number[] {
    if (!sessionCalibrated) return markers
    return markers.filter(markerId => calibratedMarkers.has(markerId))
  }
  // una tarjeta no calibrada que vota: pasa a jugar desde ahora
  function joinLate (markerId: number, marker: HTMLElement): void {
    if (!sessionCalibrated || calibratedMarkers.has(markerId)) return
    calibratedMarkers.add(markerId)
    for (const group of [session.constructedGroups[0], session.constructedGroups[1], currentGroup]) {
      const student = group?.getStudentById(markerId)
      if (student !== undefined) student.present = true
    }
    const container = marker.closest('.student')
    const list = container?.closest('[id^="participant-list"]')
    if (container === null || container === undefined || list === null || list === undefined) return
    const absents = list.querySelector('[id^="absents-list"]')
    list.insertBefore(container, absents)
    container.classList.add('fork-late-join')
    scheduleFitNames()
  }
  function updateAnsweredCount (): void {
    const list = document.getElementById('participant-list')
    const counter = document.getElementById('fork-answered-count')
    if (list === null || counter === null) return
    // [fork] los ausentes / no calibrados no cuentan
    const total = list.querySelectorAll('.markerid:not([id^="absents-list"] .markerid)').length
    const done = list.querySelectorAll('.markerid.hasVoted:not([id^="absents-list"] .markerid)').length
    counter.textContent = t('fork.show.answered', { n: done, total })
    counter.classList.toggle('is-complete', total > 0 && done === total)
    if (forkLastAnswered >= 0 && done > forkLastAnswered && $config.forkVoteSound) playVoteSound()
    forkLastAnswered = done
  }
  function slideMarkersReset (second = ''): void {
    forkLastAnswered = -1
    setTimeout(updateAnsweredCount, 0)
    const locationToReset = [second]
    if (session.mode === 'duel') locationToReset.push('0')
    for (const second of locationToReset) {
      // nouvelle question : on repart d'un affichage masqué pour "qui a juste"/"réponses données"/stats
      document.getElementById('participant-list' + second)?.classList.remove('showingGood', 'showingAnswers')
      setButtonActive('#btn-showGoodAnswers' + second, false)
      setButtonActive('#btn-showAnswers' + second, false)
      // nouvelle question (ou nouveau qcm) : ces boutons repartent actifs, y
      // compris après une diapo FIN qui les avait désactivés (cf nextQuestion)
      setButtonDisabled('#btn-showGoodAnswers' + second, false)
      setButtonDisabled('#btn-showAnswers' + second, false)
      setButtonDisabled(second === '' ? '#btn-slide-next, #btn-slide-next1' : '#btn-slide-next0', false)
      updatePrevButtonState(second)
      setButtonDisabled(second === '' ? '#btn-slide-hide, #btn-slide-hide1' : '#btn-slide-hide0', false)
      setButtonDisabled(second === '' ? '#btn-slide-goodAnswer, #btn-slide-goodAnswer1' : '#btn-slide-goodAnswer0', false)
      setButtonDisabled(second === '' ? '#btn-slide-stats, #btn-slide-stats1' : '#btn-slide-stats0', false)
      document.querySelectorAll<HTMLElement>('#participant-list' + second + ' .markerid').forEach(el => {
        el.className = 'markerid'
        delete el.dataset.answer
      })
      statsShown[second] = false
      setButtonActive(second === '' ? '#btn-slide-stats, #btn-slide-stats1' : '#btn-slide-stats0', false)
      setButtonActive(second === '' ? '#btn-slide-goodAnswer, #btn-slide-goodAnswer1' : '#btn-slide-goodAnswer0', false)
      alreadySelectedStudents[second].clear()
    }
    closeSelectedUser()
    clearRelayReveal()
  }
  function slideMarkerSetAnswerState () {
    const thisvotes = [votes]
    if (session.mode !== 'normal') thisvotes.push(votes2)
    for (const vote of thisvotes) {
      for (const id in vote.markersAnswers) {
        const answer = vote.markersAnswers[id][currentQuestionIndex - 1]
        if (answer !== undefined) {
          const lastVote = answer.history[answer.history.length - 1]
          if (lastVote === undefined) continue
          const marker = utils.DOM.getById('marker' + id)
          if (marker !== null) {
            if (vote.markersAnswers[id][currentQuestionIndex - 1].value.length > 0) {
              utils.DOM.addClass('marker' + id, 'hasVoted')
              joinLate(Number(id), marker)
            }
            if (answer.history.length > 1 && marker.dataset.vote !== lastVote[0]) {
              let classVote = ('addVote')
              if (lastVote[1] === '-') classVote = 'removeVote'
              utils.DOM.addClass('marker' + id, classVote)
              setTimeout(() => { utils.DOM.removeClass('marker' + id, classVote) }, 3000)
            }
            marker.dataset.vote = lastVote[0]
          }
        }
      }
    }
    updateAnsweredCount()
  }
  // tirage des mini-groupes du mode duel "en relais" : divise l'effectif de
  // l'équipe par le nombre de questions (groupes de 1 si plus de questions que
  // d'élèves). Un élève ne peut être retiré une 2e fois tant que tout le monde
  // n'est pas passé : quand la file s'épuise, on la recharge d'un cycle
  // complet (mélangé) de l'effectif plutôt que de piocher au coup par coup.
  function computeRelayGroups (group: Group, numQuestions: number): number[][] {
    const roster = playingMarkers(group.getMarkerList())
    const n = roster.length
    if (n === 0 || numQuestions === 0) return []
    const groupSize = numQuestions > n ? 1 : Math.max(1, Math.floor(n / numQuestions))
    const queue: number[] = []
    const result: number[][] = []
    for (let q = 0; q < numQuestions; q++) {
      while (queue.length < groupSize) {
        const shuffled = [...roster]
        utils.array.shuffle(shuffled)
        queue.push(...shuffled)
      }
      result.push(queue.splice(0, groupSize))
    }
    return result
  }
  // mini-groupe actif de chaque équipe pour la question en cours (mode duel
  // "en relais" uniquement - undefined sinon, y compris en mode "en équipe")
  function currentRelayMarkers (): { a: number[], b: number[] } | undefined {
    if (session.mode !== 'duel' || duelSubMode !== 'relay') return undefined
    return { a: relayGroupsA[currentQuestionIndex - 1] ?? [], b: relayGroupsB[currentQuestionIndex - 1] ?? [] }
  }
  // annule l'affichage différé du mini-groupe (et son minuteur si pas encore
  // écoulé) : appelé à chaque changement de question
  function clearRelayReveal (): void {
    if (relayRevealTimer !== null) {
      clearTimeout(relayRevealTimer)
      relayRevealTimer = null
    }
    document.querySelectorAll('.student.is-relay-active').forEach(el => { el.classList.remove('is-relay-active') })
    document.getElementById('participant-list')?.classList.remove('relay-revealed')
    document.getElementById('participant-list0')?.classList.remove('relay-revealed')
  }
  // score moyen d'une équipe pour le podium final du mode duel : +1 par bonne
  // réponse, pénalité par mauvaise réponse (les questions non répondues ne
  // comptent pas) pour limiter l'effet d'une réponse donnée au hasard - sur
  // une question à n choix, 1/(n-1) annule l'espérance de gain du hasard.
  // Moyenne rapportée à l'effectif de l'équipe (et non au nombre de votants),
  // pour rester comparable entre deux équipes de tailles différentes.
  function computeDuelTeamScore (group: Group, results: Array<[number, number, string]> | undefined, questions: Question[]): { value: number, label: string } {
    const roster = Object.values(group.students).filter(student => !sessionCalibrated || student.present)
    let total = 0
    for (const student of roster) {
      let studentScore = 0
      for (let qIndex = 0; qIndex < questions.length; qIndex++) {
        const question = questions[qIndex]
        const goodAnswer = utils.numberToLetter(question.getGoodAnswer()).join(',')
        if (goodAnswer === '') continue
        const answer = (results ?? []).find(r => r[0] === qIndex && r[1] === student.id)
        if (answer === undefined) continue
        if (answer[2] === goodAnswer) {
          studentScore += 1
        } else {
          studentScore -= question.answers.length > 1 ? 1 / (question.answers.length - 1) : 0
        }
      }
      total += studentScore
    }
    return { value: roster.length > 0 ? total / roster.length : 0, label: t('show.scorePerStudent') }
  }
  // score total d'une équipe en mode duel "en relais" : pour chaque question,
  // la proportion de bonnes réponses au sein du seul mini-groupe qui répondait
  // ce jour-là (0 si personne n'a répondu), sans pénalité pour une mauvaise
  // réponse - additionné (pas moyenné) sur toutes les questions, puisque
  // chaque question ne mobilise qu'un mini-groupe et non toute l'équipe
  function computeRelayTeamScore (group: Group, relayGroups: number[][], results: Array<[number, number, string]> | undefined, questions: Question[]): { value: number, label: string } {
    let total = 0
    for (let qIndex = 0; qIndex < questions.length; qIndex++) {
      const miniGroup = relayGroups[qIndex] ?? []
      if (miniGroup.length === 0) continue
      const goodAnswer = utils.numberToLetter(questions[qIndex].getGoodAnswer()).join(',')
      if (goodAnswer === '') continue
      let correctCount = 0
      for (const markerId of miniGroup) {
        const student = group.getStudentById(markerId)
        if (student === undefined) continue
        const answer = (results ?? []).find(r => r[0] === qIndex && r[1] === student.id)
        if (answer !== undefined && answer[2] === goodAnswer) correctCount++
      }
      total += correctCount / miniGroup.length
    }
    return { value: total, label: t('show.scoreTotal') }
  }
  // construit le paquet d'étincelles du feu d'artifice CSS (positionné par le
  // CSS du parent dans lequel on l'insère : au-dessus de la barre gagnante,
  // ou du podium entier en cas d'égalité - cf showDuelFinale)
  function buildFireworks (): HTMLElement {
    const fireworks = utils.DOM.create('div', { class: 'fireworks' })
    const sparkColors = ['#ff4d4d', '#ffb703', '#8ecae6', '#06d6a0', '#f72585', '#ffffff']
    const totalSparks = 16
    for (let i = 0; i < totalSparks; i++) {
      const spark = utils.DOM.create('span', { class: 'spark' })
      const angle = (i / totalSparks) * 360 + Math.random() * 20
      const distance = 55 + Math.random() * 45
      const dx = Math.round(Math.cos(angle * Math.PI / 180) * distance)
      const dy = Math.round(Math.sin(angle * Math.PI / 180) * distance)
      spark.style.setProperty('--dx', String(dx) + 'px')
      spark.style.setProperty('--dy', String(dy) + 'px')
      spark.style.animationDelay = String(Math.random() * 1.4) + 's'
      spark.style.backgroundColor = sparkColors[i % sparkColors.length]
      fireworks.appendChild(spark)
    }
    return fireworks
  }
  // podium animé + feu d'artifice CSS affiché sur la diapo FIN en mode duel,
  // avec le score moyen (pénalisé) de chaque équipe
  function showDuelFinale (): void {
    const teamA = session.constructedGroups[0]
    const teamB = session.constructedGroups[1]
    if (teamA === undefined || teamB === undefined) return
    const questions = $currentQuestions
    const scoreA = duelSubMode === 'relay'
      ? computeRelayTeamScore(teamA, relayGroupsA, session.results[0], questions)
      : computeDuelTeamScore(teamA, session.results[0], questions)
    const scoreB = duelSubMode === 'relay'
      ? computeRelayTeamScore(teamB, relayGroupsB, session.results[1], questions)
      : computeDuelTeamScore(teamB, session.results[1], questions)
    const slideEnd = document.getElementById('slideEnd') as HTMLElement | null
    if (slideEnd === null) return
    slideEnd.innerHTML = ''
    const finale = utils.DOM.create('div', { class: 'duel-finale' })
    const podium = utils.DOM.create('div', { class: 'podium' })
    const tie = Math.abs(scoreA.value - scoreB.value) < 0.001
    // marches de hauteur fixe (podium classique) plutôt que proportionnelles
    // au score : peu importe l'écart réel entre les équipes (y compris
    // négatif en mode équipe), et ça tenait moins de hauteur disponible sur
    // la diapo FIN (les barres proportionnelles pouvaient se faire rogner)
    const FIXED_HEIGHT_EM: Record<'winner' | 'tie' | 'loser', number> = { winner: 6, tie: 4.5, loser: 3 }
    const bars: Array<{ bar: HTMLElement, targetEm: number }> = []
    let winnerColumn: HTMLElement | null = null
    for (const team of [{ group: teamA, score: scoreA }, { group: teamB, score: scoreB }]) {
      const isWinner = !tie && team.score.value === Math.max(scoreA.value, scoreB.value)
      const rank = tie ? 'tie' : (isWinner ? 'winner' : 'loser')
      const column = utils.DOM.create('div', { class: 'podium-column podium-' + rank })
      const trophy = utils.DOM.create('div', { class: 'podium-trophy' })
      trophy.innerHTML = rank === 'winner' ? '<i class="ri-trophy-fill"></i>' : (rank === 'tie' ? '<i class="ri-scales-3-fill"></i>' : '')
      const name = utils.DOM.create('div', { class: 'podium-team-name', text: team.group.name })
      const scoreLabel = utils.DOM.create('div', { class: 'podium-score', text: team.score.value.toFixed(2) + ' ' + team.score.label })
      const bar = utils.DOM.create('div', { class: 'podium-bar' })
      column.appendChild(trophy)
      column.appendChild(name)
      column.appendChild(scoreLabel)
      column.appendChild(bar)
      podium.appendChild(column)
      if (rank === 'winner') winnerColumn = column
      bars.push({ bar, targetEm: FIXED_HEIGHT_EM[rank] })
    }
    finale.appendChild(podium)
    slideEnd.appendChild(finale)
    // slideEnd.innerHTML a été vidé plus haut : le bouton "Voir les scores"
    // posé par slidePopulate() a disparu avec le reste, il faut le remettre
    slideEnd.appendChild(createSeeScoresButton())
    // le feu d'artifice se déclenche juste au-dessus de la barre de l'équipe
    // gagnante ; en cas d'égalité, centré au-dessus du podium entier
    const fireworksParent = winnerColumn ?? podium
    fireworksParent.appendChild(buildFireworks())
    // les barres démarrent à 0 (cf CSS) : on ne fixe leur hauteur cible qu'une
    // fois insérées dans le DOM, pour que la transition CSS soit bien jouée
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        for (const { bar, targetEm } of bars) {
          bar.style.height = String(targetEm) + 'em'
        }
      })
    })
  }
  function nextQuestion (second = '') {
    let qcm, current, numero, questions
    if (second === '0') {
      qcm = $currentQcm2
      current = currentQuestionIndex2
      numero = document.querySelectorAll('#qcm-numero0')
      questions = $currentQuestions2
    } else {
      qcm = $currentQcm
      current = currentQuestionIndex
      numero = document.querySelectorAll('#qcm-numero, #qcm-numero1')
      questions = $currentQuestions
    }
    // on retire le chrono s'il y en a un
    stopTimerMusic()
    document.querySelector('#qcm-container' + second + ' .chrono-container')?.remove()
    if (qcm !== undefined) {
      const total = qcm.questionsList.length
      if (total > current) {
        const actualSlide = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current) + ')')
        if (actualSlide !== null) {
          actualSlide.classList.remove('slidein')
          actualSlide.classList.add('slideout')
          setTimeout(() => {
            actualSlide.classList.add('is-hidden')
          }, 500)
        }
        const nextSlide = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current + 1) + ')')
        if (nextSlide !== null) {
          nextSlide.classList.remove('minus100')
          nextSlide.classList.add('slidein')
        }
        numero.forEach(el => {
          el.innerHTML = computeQuestionNumero(questions, Number(current) + 1)
        })
        if (second === '') {
          currentQuestionIndex++
        } else if (session.mode === 'duel' || second === '0') {
          currentQuestionIndex2++
        }
        slideMarkersReset(second)
        const newIndex = second === '0' ? currentQuestionIndex2 : currentQuestionIndex
        // déjà au moins un vote enregistré pour cette question (on y revient après
        // un ou plusieurs "précédente") : ne relance pas tout seul, comme
        // previousQuestion() — sinon on risquait d'écraser par erreur des votes déjà
        // enregistrés en repassant dessus. Si personne n'a encore répondu (diapo
        // déjà visitée mais jamais votée), le scan redémarre normalement.
        const alreadyScanned = questionHasVotes(second, newIndex)
        if (alreadyScanned) {
          pauseScan(second, newIndex)
        } else {
          startSlideActivity(second)
          sendSessionToScanner(second)
        }
        updateVotesQuestion(second)
        // réaffiche qui a déjà répondu si cette question a déjà été traitée
        // (on peut y revenir plusieurs fois via btn-slide-prev) — sinon les
        // numéros restaient blancs jusqu'au prochain vote reçu
        slideMarkerSetAnswerState()
        // icône démarrer/stop : "en cours" pour cette nouvelle question (ou "en
        // pause" si déjà scannée, cf ci-dessus), et réactivé si la diapo
        // précédente était FIN (slideMarkersReset ne s'occupe que des autres
        // boutons, cf setButtonDisabled ci-dessus)
        setPlayButtonState(second, !alreadyScanned)
        // tout en dernier (cf restoreSlideToggleState) : réaffiche "qui a
        // juste"/"réponses données"/stats si actifs sur cette diapo la
        // dernière fois qu'on l'a quittée
        for (const s of session.mode === 'duel' ? ['', '0'] : [second]) restoreSlideToggleState(s)
      } else {
        // TODO : gestion du 2e QCM. Ne pas arrêter si pas tout fini
        // arrêt de la camera si tout fini (webcam éteinte dès qu'elle ne sert
        // plus, pas seulement le suivi de marqueurs)
        if (session.mode !== 'double') {
          // force=true : sans ça, si cette diapo FIN est atteinte une 2e fois
          // (ex. bouton "suivant" cliqué à nouveau, cf plus bas pour l'empêcher),
          // stopDetection() considère que rien n'est démarré et RELANCE le scan
          // au lieu de le laisser arrêté. Appelé indépendamment de
          // dectectionWithCamera : c'est stopDetection() qui calcule
          // session.results et appelle session.save() (cf sa définition
          // plus haut) — un scan par smartphone peut être la seule source de
          // votes (pas de webcam), la session doit être enregistrée dans les
          // deux cas. L'ancien code, gardé derrière dectectionWithCamera,
          // ne sauvegardait donc jamais la session en scan smartphone seul.
          stopDetection(second, true)
          camera.stop(utils.DOM.getById('videotest') as HTMLVideoElement)
          stopScanSession()
        } else {
          const otherSlide = document.querySelector('#qcm-container' + (second === '0' ? '' : '0') + ' .question.fin')
          if (otherSlide !== null) {
            if (otherSlide.classList.contains('slidein')) { // l'autre est fini
              stopDetection(second, true)
              const videoElement = utils.DOM.getById('videotest') as HTMLVideoElement
              camera.stop(videoElement)
              stopScanSession()
              stopScanSession('0')
            } else {
              // force=true également ici (voir plus haut) : sans dectectionWithCamera,
              // detection.isStarted() est toujours faux et stopDetection(second) sans
              // force relancerait startDetection(second) au lieu d'enregistrer les
              // résultats de ce côté.
              stopDetection(second, true)
            }
          }
        }
        const actualSlide = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current) + ')')
        if (actualSlide !== null) {
          actualSlide.classList.remove('slidein')
          actualSlide.classList.add('slideout', 'minus100')
          setTimeout(() => {
            actualSlide.classList.add('is-hidden')
          }, 500)
        }
        const slideEnd = document.getElementById('slideEnd' + second) as HTMLElement
        slideEnd.classList.remove('minus100')
        slideEnd.classList.add('slidein')
        // plus de question à scanner sur cette diapo FIN : le bouton démarrer/stop,
        // ainsi que "qui a juste"/"réponses données", doivent être inactifs plutôt
        // que d'agir sur la dernière question déjà terminée
        setPlayButtonState(second, false, true)
        // en duel, second vaut toujours '' (diaporama partagé) mais FIN concerne
        // les deux équipes à la fois : on désactive aussi les boutons du côté '0'
        const disabledSides = session.mode === 'duel' ? ['', '0'] : [second]
        for (const disabledSide of disabledSides) {
          setButtonDisabled('#btn-showGoodAnswers' + disabledSide, true)
          setButtonDisabled('#btn-showAnswers' + disabledSide, true)
          // plus rien à faire sur cette diapo FIN : "suivant" en particulier
          // ne doit plus être cliquable, sans quoi il relance nextQuestion()
          // sur une FIN déjà atteinte (et donc le scan via stopDetection, cf
          // ci-dessus) ; les autres (cacher/bonne réponse/stats) n'ont plus
          // de question courante à quoi s'appliquer.
          setButtonDisabled(disabledSide === '' ? '#btn-slide-next, #btn-slide-next1' : '#btn-slide-next0', true)
          setButtonDisabled(disabledSide === '' ? '#btn-slide-prev, #btn-slide-prev1' : '#btn-slide-prev0', true)
          setButtonDisabled(disabledSide === '' ? '#btn-slide-hide, #btn-slide-hide1' : '#btn-slide-hide0', true)
          setButtonDisabled(disabledSide === '' ? '#btn-slide-goodAnswer, #btn-slide-goodAnswer1' : '#btn-slide-goodAnswer0', true)
          setButtonDisabled(disabledSide === '' ? '#btn-slide-stats, #btn-slide-stats1' : '#btn-slide-stats0', true)
        }
        // mode relais : le mini-groupe de la dernière question (surlignage +
        // estompage du reste) ne doit pas rester affiché sur la diapo FIN
        clearRelayReveal()
        // mode duel : un seul déroulé de diapos partagé par les deux équipes (second
        // vaut toujours '' dans ce mode), donc atteindre FIN ici signifie que le duel
        // est terminé pour les deux côtés à la fois
        if (session.mode === 'duel') showDuelFinale()
        else if (session.mode === 'normal' && $config.forkResults) showClassPodium()
      }
    }
  }
  // Symétrique de nextQuestion(), mais sans jamais relancer le scan tout seul :
  // ré-affiche la diapo précédente et les votes déjà reçus pour elle (webcam
  // locale ET téléphone appairé, cf onMessage 'votes'), rien de plus tant que le
  // prof n'a pas re-cliqué sur #btn-slide-stop (cf stopDetection). Ignore toute
  // diapo FIN (déjà désactivé côté bouton par nextQuestion, cf disabledSides —
  // mais la télécommande téléphone peut envoyer 'prev' sans le savoir).
  function previousQuestion (second = '') {
    const current = second === '0' ? currentQuestionIndex2 : currentQuestionIndex
    if (current <= 1) return
    if (document.getElementById('slideEnd' + second)?.classList.contains('slidein') === true) return
    const numero = second === '0' ? document.querySelectorAll('#qcm-numero0') : document.querySelectorAll('#qcm-numero, #qcm-numero1')
    const questions = second === '0' ? $currentQuestions2 : $currentQuestions
    // arrête webcam + téléphone sans les relancer (cf pauseScan) : on quitte
    // toujours une diapo déjà scannée en revenant en arrière
    pauseScan(second, current - 1)
    const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
    if ($divChrono !== null) $divChrono.remove()
    const actualSlide = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current) + ')')
    if (actualSlide !== null) {
      // redevient "pas encore atteinte" (état initial posé par slidePopulate),
      // pour que nextQuestion() la retraite normalement si on ré-avance
      actualSlide.classList.remove('slidein', 'slideout', 'is-hidden')
      actualSlide.classList.add('minus100')
    }
    const prevSlide = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current - 1) + ')')
    if (prevSlide !== null) {
      prevSlide.classList.remove('slideout', 'is-hidden', 'minus100')
      prevSlide.classList.add('slidein')
    }
    numero.forEach(el => {
      el.innerHTML = computeQuestionNumero(questions, current - 1)
    })
    if (second === '') {
      currentQuestionIndex--
    } else if (session.mode === 'duel' || second === '0') {
      currentQuestionIndex2--
    }
    // efface l'état marqueurs (hasVoted/showsAnswer/hasgood...) de la question
    // qu'on quitte avant de repeindre celui de la question antérieure ci-dessous —
    // sans ça, un participant ayant voté sur la question quittée mais pas sur
    // celle-ci restait affiché comme ayant répondu (même geste que nextQuestion,
    // qui l'appelle aussi à chaque transition) ; met aussi à jour le bouton
    // "précédente" (cf updatePrevButtonState) avec le nouvel index.
    slideMarkersReset(second)
    updateVotesQuestion(second)
    // réaffiche qui a déjà répondu pour cette question (webcam + téléphone
    // confondus, déjà accumulés dans Votes) sans démarrer la moindre détection
    slideMarkerSetAnswerState()
    setPlayButtonState(second, false)
    // tout en dernier (cf restoreSlideToggleState) : réaffiche "qui a
    // juste"/"réponses données"/stats si actifs sur cette diapo la dernière
    // fois qu'on l'a quittée
    for (const s of session.mode === 'duel' ? ['', '0'] : [second]) restoreSlideToggleState(s)
  }
  // [fork Primaria] fin del tiempo: no se aceptan más respuestas (scan en pausa,
  // como al volver a una pregunta ya votada) y se pasa a la corrección.
  // [fork Primaria] «Detener tiempo»: la diapositiva actual se queda sin límite de
  // tiempo (se siguen aceptando respuestas) hasta pasar a otra diapositiva.
  function stopTimer (second = ''): void {
    forkTimerStopped[second] = true
    stopTimerMusic()
    document.querySelector('#qcm-container' + second + ' > .chrono-container')?.remove()
  }
  function onTimeUp (second = ''): void {
    stopTimerMusic()
    if ($config.forkTimerMusic) playTimeUp($config.forkTimerMusicStyle)
    const questionIndex = second === '0' ? currentQuestionIndex2 : currentQuestionIndex
    pauseScan(second, questionIndex)
    setPlayButtonState(second, false)
    const slide = document.querySelector('#qcm-container' + second + ' #questionContainer' + String(questionIndex - 1))
    if (slide !== null && !slide.classList.contains('showCorrectAnswers')) showGoodAnswer(second)
  }
  function showGoodAnswer (second = '') {
    let qcmIndex, current
    if (second === '') {
      qcmIndex = currentQuestionIndex - 1
      current = currentQcm
    } else {
      qcmIndex = currentQuestionIndex2 - 1
      current = currentQcm2
    }
    if (current !== undefined && qcmIndex >= 0) {
      const slide = document.querySelector('#qcm-container' + second + ' #questionContainer' + String(qcmIndex))
      if (slide !== null) {
        const isShowing = slide.classList.toggle('showCorrectAnswers')
        // btn-slide-goodAnswer1 est un doublon de btn-slide-goodAnswer (même côté '')
        setButtonActive(second === '' ? '#btn-slide-goodAnswer, #btn-slide-goodAnswer1' : '#btn-slide-goodAnswer0', isShowing)
        // révéler la bonne réponse arrête le scan, pour la même raison que
        // pour les pourcentages (cf displayStatsOfAnswers)
        if (isShowing && dectectionWithCamera && detection.isStarted()) {
          stopDetection(second)
          setPlayButtonState(second, false)
        }
        if (second === '') toggleForkResults(slide, qcmIndex, isShowing)
      }
    }
  }
  // [fork Primaria] gráfico de barras «estilo concurso» al revelar la respuesta
  // (modos normal y duelo: un único diaporama). Solo lee los votos.
  function toggleForkResults (slide: Element, questionIndex: number, show: boolean): void {
    slide.querySelector(':scope > .fork-results')?.remove()
    slide.classList.remove('fork-has-results')
    if (!show || !$config.forkResults || (session.mode !== 'normal' && session.mode !== 'duel')) return
    const question = $currentQuestions[questionIndex]
    const votesList = session.mode === 'duel' ? [votes, votes2] : [votes]
    if (question === undefined || votesList.some(v => v === undefined)) return
    const qcm = $currentQcm
    const colored = qcm?.coloredAnswers === true
      ? [0, 1, 2, 3].map(i => qcm.colors[i] !== undefined && qcm.colors[i] !== '' ? qcm.colors[i] : $config.defaultColors[i])
      : undefined
    const panel = buildResultsPanel(answerDistribution(votesList, questionIndex, question), answerColors($config.forkSlideTheme, colored))
    const header = slide.querySelector(':scope > header')
    if (header !== null) {
      const title = header.cloneNode(true) as HTMLElement
      title.className = 'fork-results-question'
      title.removeAttribute('id')
      panel.prepend(title)
    }
    slide.prepend(panel)
    slide.classList.add('fork-has-results')
  }
  // [fork Primaria] podio final con los nombres (modo normal)
  function showClassPodium (): void {
    const slideEnd = document.getElementById('slideEnd')
    const group = session.constructedGroups[0] ?? currentGroup
    if (slideEnd === null || group === undefined || votes === undefined) return
    const ranked = rankStudents(votes, $currentQuestions, group)
    slideEnd.innerHTML = ''
    slideEnd.appendChild(buildPodium(ranked, $currentQuestions.length, buildFireworks))
    slideEnd.appendChild(createSeeScoresButton())
  }

// detection.detect() (capture + détection ArUco) est coûteux en 4K : on ne
// l'exécute au maximum que toutes les 200ms plutôt qu'à chaque tick de 97ms,
// pour rester fluide. Partagé entre tous les appelants (vote pendant une
// question, appel) puisqu'il n'y a qu'une seule caméra/canvas physique
// derrière detection.detect(), quel que soit le côté ('' / '0') qui appelle.
let lastDetectTime = 0
// [fork Primaria] cuenta atrás detenida a mano en la diapositiva actual (por lado)
const forkTimerStopped: Record<string, boolean> = { '': false, '0': false }
// [fork Primaria] arranque diferido pendiente del cronómetro (por lado)
const startDelays: Record<string, number | null> = { '': null, '0': null }
const DETECT_THROTTLE_MS = 200
function throttledDetect (): Record<number, string> | undefined {
  const now = Date.now()
  if (now - lastDetectTime < DETECT_THROTTLE_MS) return undefined
  lastDetectTime = now
  return detection.detect()
}
function detectionInterval (thisQuestion: Question, second: string, timeZero: number, thisvotes: Votes) {
  if (thisQuestion.timedMode && !forkTimerStopped[second]) {
    const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
    if (Date.now() - timeZero > thisQuestion.duration * 1000) {
      if ($divChrono !== null) {
        $divChrono.style.width = '0'
      }
      updateTimerNumber($divChrono?.parentElement ?? null, 0)
      if ($config.forkTimeUpReveal && thisQuestion.answers.length > 0) onTimeUp(second)
      else { stopTimerMusic(); stopDetection(second) }
      return
    } else {
      const msLeft = thisQuestion.duration * 1000 - (Date.now() - timeZero)
      if ($divChrono !== null) {
        const timeLeft = Math.floor(msLeft * 100 / (thisQuestion.duration * 1000))
        $divChrono.style.width = String(timeLeft) + '%'
      }
      updateTimerNumber($divChrono?.parentElement ?? null, msLeft / 1000)
    }
  }
  const mks: Record<number, string> | undefined = throttledDetect()
  if (utils.object.getLength(mks) > 0 && mks !== undefined) {
    if (session.mode === 'normal' || session.mode === 'double') {
      thisvotes.analyseAnswers(mks, $config.changeOpinion)
    } else if (session.mode === 'duel') {
      // mode relais : seules les réponses venant des marqueurs du mini-groupe
      // actif de la question en cours sont prises en compte, le reste de
      // l'équipe est ignoré même si détecté par la caméra
      let duelMks = mks
      const relay = currentRelayMarkers()
      if (relay !== undefined) {
        const activeMarkers = new Set([...relay.a, ...relay.b].map(markerId => markerId - 1))
        duelMks = {}
        for (const key in mks) {
          if (activeMarkers.has(Number(key))) duelMks[key] = mks[key]
        }
      }
      votes.analyseAnswers(duelMks, $config.changeOpinion)
      votes2.analyseAnswers(duelMks, $config.changeOpinion)
    }
    slideMarkerSetAnswerState()
  }
  // arrêt automatique du scan : on arme un délai de grâce dès que tous les marqueurs
  // attendus ont une réponse validée, pour laisser la possibilité de changer d'avis ;
  // le scan continue de tourner (et le vote peut donc encore bouger) pendant ce délai.
  if ($config.scanAutoStop) {
    if (detection.allExpectedDetected()) {
      if (autoStopTimers[second] === null) {
        autoStopTimers[second] = window.setTimeout(() => {
          autoStopTimers[second] = null
          stopDetection(second)
        }, AUTO_STOP_DELAY_MS)
      }
    } else {
      clearAutoStopTimer(second)
    }
  }
}

</script>

<ShowPlay
  {showNamesOfStudents}
  {showGoodAnswersOfStudents}
  {showAnswersOfStudents}
  {displayStatsOfAnswers}
  {slideAddCache}
  {nextQuestion}
  {previousQuestion}
  {showGoodAnswer}
  {stopDetection}
  {stopTimer}
  {cancelShow}
  {selectOneUser}
  {selectUserHasGood}
  {selectUserHasBad}
  {closeSelectedUser}
/>
<ShowSettings
  {startQCM}
  {cancelShow}
  onCameraModeChange={syncPreShowScanSessions}
/>
<div class="scan-pairing-stack noprint">
  {#if scanSessions[''] !== undefined}
    <ScanPairingStatus
      status={scannerStatuses['']}
      qrDataUrl={scanQrDataUrls['']}
      code={scanSessionCodes['']}
      label={session?.mode === 'double' ? 'QCM 1' : ''}
      onRegenerate={() => { regenerateScanSession('') }}
    />
  {/if}
  {#if scanSessions['0'] !== undefined}
    <ScanPairingStatus
      status={scannerStatuses['0']}
      qrDataUrl={scanQrDataUrls['0']}
      code={scanSessionCodes['0']}
      label="QCM 2"
      onRegenerate={() => { regenerateScanSession('0') }}
    />
  {/if}
</div>

<style>
  /* [fork Primaria] calibrado: tarjetas no leídas fuera de la lista; las que se
     incorporan tarde destacan un momento */
  :global(.fork-not-playing) {
    display: none !important;
  }

  :global(.student.fork-late-join) {
    animation: fork-late-join 2.5s ease-out;
  }

  @keyframes fork-late-join {
    from { box-shadow: 0 0 0 4px #ffa14a; }
    to { box-shadow: 0 0 0 0 transparent; }
  }

  /* Empile jusqu'à deux ScanPairingStatus (mode double, un scan par côté) sans
     qu'ils se superposent — le positionnement fixed vit ici plutôt que dans
     chaque instance du composant, justement pour pouvoir en empiler plusieurs. */
  .scan-pairing-stack {
    position: fixed;
    bottom: 1em;
    right: 1em;
    z-index: 40;
    display: flex;
    flex-direction: column;
    gap: 0.5em;
    align-items: flex-end;
  }

  /* Reprise de l'ancien public/css/qcmcam.css : barre de résultats superposée à
     chaque réponse pendant le vote. Créée en JS plus haut dans ce fichier
     (statsBar.className = 'statsbar'), d'où :global(). Vit ici et non dans
     styles/show.css : c'est Show.svelte seul qui la produit et l'anime. */
  :global(.statsbar) {
    width: 100%;
    height: 7px;
    background-color: transparent;
    position: absolute;
    bottom: 0.1em;
  }

  :global(.percentbar) {
    background-color: #3e95cd;
    height: 100%;
  }

  /* nombre de votes, flottant à côté de la partie colorée de la barre (position
     "left" fixée en JS au même pourcentage que .percentbar) : n'affecte pas la
     mise en forme du qcm (statsbar est déjà position:absolute) */
  :global(.statscount) {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    margin-left: 0.4em;
    font-size: 0.8em;
    font-weight: bold;
    white-space: nowrap;
    color: rgb(62, 149, 205);
  }
</style>
