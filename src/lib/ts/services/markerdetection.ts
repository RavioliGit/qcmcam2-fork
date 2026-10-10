import utils from './utils.js'
import AR from '../../js/aruco.js'
import { ARUCO_DICTIONARY_NAMES, ARUCO_MAX_HAMMING, getArucoSet, type ArucoSet } from './arucoSet'

/**
 * maxHammingDistance: 2 → accepte les lectures avec 1 bit d'erreur (distance < 2).
 * Sans risque d'ambiguïté avec le dictionnaire 90h4 (distance min 4 entre codes),
 * raisonnable avec le 157h3 (distance min 3). C'est le levier principal pour
 * les marqueurs du fond de salle, légèrement flous ou petits à l'image.
 * Même valeur pour le jeu live-quiz (distance min 4). Voir arucoSet.ts.
 */
function createDetector (set: ArucoSet) {
  return new AR.Detector({
    dictionaryName: ARUCO_DICTIONARY_NAMES[set],
    maxHammingDistance: ARUCO_MAX_HAMMING[set]
  })
}

let currentSet: ArucoSet = getArucoSet()
let detector = createDetector(currentSet)

let videoReady = false
let videoSource: HTMLVideoElement

/** Réponse possible d'un élève, '' = orientation indéterminée (zone morte) */
type Answer = 'A' | 'B' | 'C' | 'D' | ''

interface MarkerCorner { x: number, y: number }

interface DetectedMarker {
  id: number
  corners: MarkerCorner[]
  hammingDistance: number
}

/** Lecture d'un marqueur dans une image : numéro de l'image, réponse ('' = zone morte) et poids de la lecture */
interface MarkerRead {
  frame: number
  answer: Answer
  weight: number
}

/** État d'un marqueur au sein d'une session de vote */
interface MarkerVotes {
  /** Lectures de la fenêtre glissante : les plus anciennes sont oubliées (VOTE_WINDOW_FRAMES) */
  reads: MarkerRead[]
  /** Réponse validée, verrouillée jusqu'à un changement d'avis confirmé ('' = pas encore validée) */
  validated: Answer
  /** Marqueur validé comme présent, quelle que soit sa réponse (verrouillé comme validated) */
  present: boolean
  /** Réponse vue lors des lectures consécutives les plus récentes */
  consecutiveAnswer: Answer
  /** Nombre de lectures consécutives de consecutiveAnswer */
  consecutiveCount: number
}

/**
 * Nombre d'images pendant lesquelles une lecture compte pour valider un marqueur (environ 4 s
 * à 5 images par seconde). L'ancien cumul sans oubli finissait par valider n'importe quel
 * parasite, même vu une image sur cent, à force d'additionner ses lectures sur toute la session
 * (simulé : 70 % des minutes à 1 % des images). Une vraie carte, elle, est lue en continu tant
 * qu'elle est levée. Compté en images et non en secondes : sur un poste lent, qui analyse moins
 * d'images par seconde, une fenêtre en temps contiendrait trop peu d'images pour valider une
 * carte lointaine, lue une image sur deux.
 */
const VOTE_WINDOW_FRAMES = 20

/** Réponse qui totalise le plus de points parmi les lectures données ('' si aucune) */
function leadingAnswer (reads: MarkerRead[]): { answer: Answer, score: number } {
  const scores = new Map<Answer, number>()
  for (const read of reads) {
    if (read.answer === '') continue
    scores.set(read.answer, (scores.get(read.answer) ?? 0) + read.weight)
  }
  let best = { answer: '' as Answer, score: 0 }
  for (const [answer, score] of scores) {
    if (score > best.score) best = { answer, score }
  }
  return best
}

/** Une seule lecture par id dans une image (la meilleure : distance de Hamming la plus faible, la première en cas d'égalité) */
export function dedupeById (markers: DetectedMarker[]): DetectedMarker[] {
  const best = new Map<number, DetectedMarker>()
  for (const marker of markers) {
    const known = best.get(marker.id)
    if (known === undefined || marker.hammingDistance < known.hammingDistance) best.set(marker.id, marker)
  }
  return [...best.values()]
}

/**
 * Nombre de lectures consécutives d'une orientation différente de celle
 * actuellement validée avant de considérer qu'il s'agit d'un changement d'avis
 * volontaire et durable plutôt que du bruit ponctuel (marqueur mal lu une frame).
 */
const CHANGE_STREAK_THRESHOLD = 3

/**
 * Poids d'un vote selon la qualité de lecture :
 * lecture parfaite (distance 0) compte double par rapport à une lecture
 * corrigée (1 bit d'erreur). Un faux positif ponctuel est ainsi noyé
 * par les lectures propres.
 */
function voteWeight (hammingDistance: number): number {
  return hammingDistance === 0 ? 2 : 1
}

/**
 * Orientation du marqueur → réponse, via l'angle de la diagonale
 * corners[0] → corners[2]. Contrairement au test de signe sur dx/dy,
 * aucune orientation ne tombe dans un "trou" (dx ou dy nuls), et la
 * zone morte évite les bascules erratiques quand le carton est
 * présenté pile entre deux orientations.
 */
const DEAD_ZONE_DEG = 8

export function answerFromCorners (corners: MarkerCorner[]): Answer {
  const dx = corners[0].x - corners[2].x
  const dy = corners[0].y - corners[2].y
  const angle = Math.atan2(dy, dx) * 180 / Math.PI // -180..180

  // Distance angulaire aux axes (0°, 90°, 180°, -90°) : zone morte
  const nearestAxis = Math.round(angle / 90) * 90
  if (Math.abs(angle - nearestAxis) < DEAD_ZONE_DEG) return ''

  // Quadrants (mêmes conventions que le code d'origine)
  if (angle > 0 && angle < 90) return 'C'
  if (angle > 90 && angle < 180) return 'B'
  if (angle > -90 && angle < 0) return 'D'
  return 'A' // angle entre -180 et -90
}

const detection = {
  /**
   * Points de vote à réunir dans la fenêtre pour valider une réponse (configurable) : une
   * lecture exacte vaut 2, une lecture corrigée d'un bit vaut 1. Soit au moins trois lectures
   * exactes, ou six lectures corrigées, sur les VOTE_WINDOW_FRAMES dernières images.
   */
  minVotes: 6,

  /**
   * false : drawMarkers() n'écrit pas le numéro imprimé sur l'image. Utilisé par
   * le sondage anonyme (anonyme.html), où l'image de la caméra est projetée :
   * sans cela, les numéros dessinés sur les marqueurs trahiraient qui a répondu
   * quoi, ce que le mode anonyme doit justement empêcher. true partout ailleurs
   * (diaporama, scan smartphone) : comportement inchangé.
   */
  showMarkerIds: true,

  /**
   * Change le jeu de cartes détecté. Sans effet si c'est déjà le jeu courant.
   * Les votes en cours sont conservés : à appeler entre deux sessions de vote.
   */
  setArucoSet (set: ArucoSet): void {
    if (set === currentSet) return
    currentSet = set
    detector = createDetector(set)
  },

  getArucoSet (): ArucoSet {
    return currentSet
  },

  /** Votes de la session courante, par id de marqueur */
  _votes: new Map<number, MarkerVotes>(),
  /** Nombre d'images analysées depuis startSession() */
  _frame: 0,
  /** Ids attendus pour cette session (vide = pas de liste d'attendus) */
  _expected: new Set<number>(),
  _sessionActive: false,

  start (source: HTMLVideoElement): boolean {
    if (source === undefined) return false
    videoSource = source
    // Force la reconfiguration du canvas si on (re)démarre avec une
    // autre source ou une autre résolution
    videoReady = false
    return true
  },

  stop (): void {
    videoReady = false
  },

  isStarted (): boolean {
    return videoReady
  },

  /**
   * Démarre une session de vote.
   * @param expectedIds ids des marqueurs attendus (ceux distribués aux élèves
   *   présents). Vide ou omis : pas de suivi de complétude.
   */
  startSession (expectedIds: number[] = []): void {
    this._votes.clear()
    this._frame = 0
    this._expected = new Set(expectedIds)
    this._sessionActive = true
  },

  stopSession (): void {
    this._sessionActive = false
  },

  isSessionActive (): boolean {
    return this._sessionActive
  },

  /**
   * Réponses validées : pour chaque marqueur, la réponse qui a réuni minVotes points dans la
   * fenêtre glissante. Une réponse validée reste acquise quand la carte est baissée ; seul
   * un changement d'avis confirmé la remplace.
   */
  getResults (): Record<number, Answer> {
    const results: Record<number, Answer> = {}
    this._votes.forEach((votes, id) => {
      if (votes.validated !== '') results[id] = votes.validated
    })
    return results
  },

  /** Ids attendus mais dont la réponse n'est pas encore validée */
  getMissing (): number[] {
    const results = this.getResults()
    const missing: number[] = []
    this._expected.forEach((id) => {
      if (results[id] === undefined) missing.push(id)
    })
    return missing
  },

  /**
   * true quand tous les marqueurs attendus ont une réponse validée.
   * (La temporisation "quelques secondes après" reste côté UI : appeler
   * ceci à chaque frame et armer/désarmer le timer selon le résultat.)
   */
  allExpectedDetected (): boolean {
    return this._expected.size > 0 && this.getMissing().length === 0
  },

  /**
   * Ids des marqueurs présents dans la salle, indépendamment de l'orientation (donc de la
   * réponse) : lus assez souvent dans la fenêtre pour être validés. Utile pour l'appel :
   * la présence ne dépend pas de la lettre pointée par la carte. Un marqueur lu une seule
   * image (parasite) n'est pas présent.
   */
  getSeenIds (): number[] {
    const seen: number[] = []
    this._votes.forEach((votes, id) => {
      if (votes.present) seen.push(id)
    })
    return seen
  },

  /**
   * Enregistre les détections d'une image dans la session courante. À appeler à chaque image
   * analysée, même sans marqueur : c'est ce qui fait avancer la fenêtre glissante.
   */
  _accumulate (markers: DetectedMarker[]): void {
    this._frame++
    // un poids de vote par id et par image, même si le marqueur est vu par deux quadrilatères
    for (const marker of dedupeById(markers)) {
      if (marker.id === undefined) continue
      const answer = answerFromCorners(marker.corners)
      let entry = this._votes.get(marker.id)
      if (entry === undefined) {
        entry = { reads: [], validated: '', present: false, consecutiveAnswer: '', consecutiveCount: 0 }
        this._votes.set(marker.id, entry)
      }
      entry.reads.push({ frame: this._frame, answer, weight: voteWeight(marker.hammingDistance) })
      while (entry.reads.length > 0 && entry.reads[0].frame <= this._frame - VOTE_WINDOW_FRAMES) entry.reads.shift()
      if (answer !== '') {
        entry.consecutiveCount = entry.consecutiveAnswer === answer ? entry.consecutiveCount + 1 : 1
        entry.consecutiveAnswer = answer
        // Sans ce garde-fou, les lectures de la réponse validée pèseraient dans la fenêtre
        // pendant 20 images encore et la nouvelle réponse ne pourrait pas la rattraper : un
        // changement d'avis ("changeOpinion") ne remonterait jamais jusqu'à Votes.setAnswer.
        // Une fois l'orientation différente confirmée sur plusieurs lectures consécutives
        // (pas un artefact d'une seule frame), les lectures de l'ancienne réponse sont oubliées.
        if (entry.validated !== '' && entry.validated !== answer && entry.consecutiveCount >= CHANGE_STREAK_THRESHOLD) {
          entry.reads = entry.reads.filter(read => read.answer === answer)
        }
      }
      this._refresh(entry)
    }
  },

  /** Met à jour la présence et la réponse validée d'un marqueur d'après les lectures de sa fenêtre */
  _refresh (entry: MarkerVotes): void {
    const readsScore = entry.reads.reduce((sum, read) => sum + read.weight, 0)
    if (readsScore >= this.minVotes) entry.present = true
    const leader = leadingAnswer(entry.reads)
    if (leader.answer === '' || leader.score < this.minVotes) return
    if (entry.validated === '') {
      entry.validated = leader.answer
    } else if (leader.answer !== entry.validated && entry.consecutiveAnswer === leader.answer && entry.consecutiveCount >= CHANGE_STREAK_THRESHOLD) {
      // l'ancienne réponse reste validée jusqu'ici : pas de trou pendant le changement d'avis
      entry.validated = leader.answer
    }
  },

  /**
   * Réponses de la frame courante uniquement (sans accumulation).
   * Conservé pour compatibilité / debug.
   */
  detectAnswers (markers: DetectedMarker[]): Record<number, Answer> {
    const answers: Record<number, Answer> = {}
    for (const marker of markers) {
      answers[marker.id] = answerFromCorners(marker.corners)
    }
    return answers
  },

  drawMarkers (markers: DetectedMarker[]): void {
    const canvas = utils.DOM.getById('cameraCopy') as HTMLCanvasElement
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const context = canvas.getContext('2d')!
    const validated = this.getResults()
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    for (const marker of markers) {
      const corners = marker.corners
      let x = Infinity
      let y = Infinity
      let xmax = -Infinity
      let ymax = -Infinity
      // Vert = réponse validée par le vote, rouge = en cours d'accumulation
      const isValidated = validated[marker.id] !== undefined
      context.strokeStyle = isValidated ? 'limegreen' : 'red'
      context.beginPath()
      context.moveTo(corners[0].x, corners[0].y)
      context.lineWidth = 3
      context.fillStyle = 'rgba(0,0,5,0.6)'
      for (let j = 0; j < 4; j++) {
        const corner = corners[(j + 1) % 4]
        context.lineTo(corner.x, corner.y)
        x = Math.min(x, corner.x)
        y = Math.min(y, corner.y)
        xmax = Math.max(xmax, corner.x)
        ymax = Math.max(ymax, corner.y)
      }
      context.closePath()
      context.stroke()
      context.fill()
      // id du marqueur (taille de police plancher à 14px pour rester lisible
      // sur les petits marqueurs du fond de salle)
      if (this.showMarkerIds) {
        context.fillStyle = 'white'
        context.lineWidth = 1
        context.font = String(Math.max((ymax - y) / 2, 14)) + 'px Arial'
        // L'id affiché est augmenté de 1 pour correspondre au numéro imprimé
        // sur le marqueur distribué (décalage de 1).
        context.fillText(String(marker.id + 1), (x + xmax) / 2, (y + ymax) / 2)
      }
    }
  },

  /**
   * Traite une frame : capture, détection, accumulation (si session active),
   * affichage. Retourne les réponses validées de la session, ou undefined
   * si la vidéo n'est pas prête.
   */
  detect (): Record<number, Answer> | undefined {
    const canvas = utils.DOM.getById('cameraCopy') as HTMLCanvasElement
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    let ok = false
    // copie la vidéo dans une image.
    if (videoSource.readyState === 4) {
      if (!videoReady && videoSource.videoWidth > 0) {
        videoReady = true
        if (canvas !== null) {
          canvas.width = videoSource.videoWidth
          canvas.height = videoSource.videoHeight
          canvas.style.aspectRatio = utils.image.getAspectRatio(Number(canvas.width), Number(canvas.height))
          canvas.style.height = '100%'
        }
      }
      if (canvas.width > 0) {
        context.drawImage(videoSource, 0, 0, canvas.width, canvas.height)
        ok = true
      }
    }
    if (!ok) return undefined

    const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
    const markers: DetectedMarker[] = dedupeById(detector.detect(imageData))
    if (this._sessionActive) {
      this._accumulate(markers)
    }
    this.drawMarkers(markers)
    return this.getResults()
  }
}

export { detection as default }
export type { Answer }
