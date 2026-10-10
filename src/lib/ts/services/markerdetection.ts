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

/** État d'un marqueur au sein d'une session de vote */
interface MarkerVotes {
  /** Poids cumulés par réponse */
  weights: Record<string, number>
  /** Dernière réponse vue (pour le feedback visuel immédiat) */
  lastAnswer: Answer
  /** Timestamp de dernière détection (ms) */
  lastSeen: number
  /** Réponse vue lors des lectures consécutives les plus récentes (peut différer
   *  de la réponse actuellement en tête des poids cumulés, cf. _accumulate) */
  consecutiveAnswer: Answer
  /** Nombre de lectures consécutives de consecutiveAnswer */
  consecutiveCount: number
}

/** Réponse dont le poids cumulé est le plus élevé, '' si aucune */
function leadingAnswer (weights: Record<string, number>): Answer {
  let best: Answer = ''
  let bestWeight = 0
  for (const [answer, weight] of Object.entries(weights)) {
    if (weight > bestWeight) {
      bestWeight = weight
      best = answer as Answer
    }
  }
  return best
}

/**
 * Nombre de lectures consécutives d'une orientation différente de celle
 * actuellement en tête avant de considérer qu'il s'agit d'un changement d'avis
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
  /** Nombre de points de vote requis pour valider une réponse (configurable) */
  minVotes: 3,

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
   * Réponses validées : pour chaque marqueur, la réponse majoritaire
   * si son poids cumulé atteint minVotes.
   */
  getResults (): Record<number, Answer> {
    const results: Record<number, Answer> = {}
    this._votes.forEach((votes, id) => {
      const best = leadingAnswer(votes.weights)
      if (best !== '' && (votes.weights[best] ?? 0) >= this.minVotes) {
        results[id] = best
      }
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
   * Ids de tous les marqueurs vus au moins une fois depuis startSession(),
   * indépendamment de l'orientation (donc de la réponse). Utile pour l'appel :
   * la présence ne dépend pas de la lettre pointée par la carte.
   */
  getSeenIds (): number[] {
    return [...this._votes.keys()]
  },

  /**
   * Enregistre les détections d'une frame dans la session courante.
   */
  _accumulate (markers: DetectedMarker[]): void {
    const now = Date.now()
    for (const marker of markers) {
      if (marker.id === undefined) continue
      const answer = answerFromCorners(marker.corners)
      let entry = this._votes.get(marker.id)
      if (entry === undefined) {
        entry = { weights: {}, lastAnswer: '', lastSeen: 0, consecutiveAnswer: '', consecutiveCount: 0 }
        this._votes.set(marker.id, entry)
      }
      entry.lastSeen = now
      if (answer !== '') {
        entry.consecutiveCount = entry.consecutiveAnswer === answer ? entry.consecutiveCount + 1 : 1
        entry.consecutiveAnswer = answer
        // Les poids cumulés (voteWeight) ne s'effacent jamais tout seuls au sein
        // d'une session : sans ce garde-fou, une réponse déjà bien établie agit
        // comme un capital acquis que l'orientation suivante ne peut plus jamais
        // rattraper, même si l'élève tient sa nouvelle carte durablement — un
        // changement d'avis ("changeOpinion") ne se voyait donc jamais remonté
        // jusqu'à Votes.setAnswer, qui ne recevait toujours que l'ancienne
        // lettre. Une fois l'orientation différente confirmée sur plusieurs
        // lectures consécutives (pas un artefact d'une seule frame), on repart
        // de zéro pour ce marqueur plutôt que de laisser l'ancien poids peser.
        const currentBest = leadingAnswer(entry.weights)
        if (currentBest !== '' && currentBest !== answer && entry.consecutiveCount >= CHANGE_STREAK_THRESHOLD) {
          entry.weights = {}
        }
        entry.lastAnswer = answer
        entry.weights[answer] = (entry.weights[answer] ?? 0) + voteWeight(marker.hammingDistance)
      }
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
    const markers: DetectedMarker[] = detector.detect(imageData)
    if (this._sessionActive) {
      this._accumulate(markers)
    }
    this.drawMarkers(markers)
    return this.getResults()
  }
}

export { detection as default }
export type { Answer }
