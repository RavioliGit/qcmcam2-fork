import { t } from './i18n'

let videoSources: Array<[string, string, number]> = []
let selectedSource = 0
let resolution = 1920
// résolution explicitement choisie par l'utilisateur (cf setPreferredResolution) :
// null = comportement par défaut (résolution native maximale, cf maximizeResolution)
let preferredResolution: { width: number, height: number } | null = null

/**
 * Types pour les capacités caméra non standard (focusMode, focusDistance).
 * Supportés par Chrome/Edge uniquement — absents des types TS officiels.
 */
interface ExtendedCapabilities extends MediaTrackCapabilities {
  focusMode?: string[]
  focusDistance?: { min: number, max: number, step: number }
}

interface ExtendedConstraintSet extends MediaTrackConstraintSet {
  focusMode?: string
  focusDistance?: number
}

export interface ResolutionOption {
  label: string
  width: number
  height: number
}

/** Résolutions courantes testées via testResolutions() pour bâtir la liste des résolutions compatibles */
export const RESOLUTION_PRESETS: ResolutionOption[] = [
  { label: '2160p (4K)', width: 3840, height: 2160 },
  { label: '1440p (2K)', width: 2560, height: 1440 },
  { label: '1080p (Full HD)', width: 1920, height: 1080 },
  { label: '720p (HD)', width: 1280, height: 720 }
]

export interface ResolutionTestResult extends ResolutionOption {
  supported: boolean
}

const camera = {
  isReady: false,
  /** Infos sur le flux réellement obtenu (à afficher dans l'UI pour diagnostic) */
  streamInfo: { width: 0, height: 0, frameRate: 0, focusMode: '' },
  /** Résultat du dernier testResolutions() : résolutions compatibles avec la caméra active */
  resolutionTestResults: [] as ResolutionTestResult[],
  /** Résolution native maximale réellement obtenue par maximizeResolution() (pour l'affichage "maximale (…)" dans l'UI) */
  maxResolution: null as { width: number, height: number } | null,

  /*
  * affiche l'erreur rencontrée passée en paramètre
  */
  handleError: function (error: any): string {
    console.log('navigator.getUserMedia error: ', error)
    return error
  },

  getVideoDevices (deviceInfos: MediaDeviceInfo[]): Array<[string, string, number]> {
    videoSources = []
    let count = 0
    for (let i = 0; i !== deviceInfos.length; ++i) {
      const deviceInfo = deviceInfos[i]
      if (deviceInfo.kind === 'videoinput') {
        let leLabel = ''
        if (deviceInfo.label !== '') leLabel = deviceInfo.label
        else leLabel = 'camera ' + String(videoSources.length + 1)
        const source: [string, string, number] = [deviceInfo.deviceId, leLabel, count++]
        videoSources.push(source)
      }
    }
    if (videoSources.length === 1) {
      selectedSource = 0
      if (localStorage !== undefined) {
        localStorage.camera = selectedSource
      }
    } else if (videoSources.length === 0) {
      alert(t('show.cameraNotDetected'))
      if (localStorage !== undefined) {
        delete localStorage.camera
      }
    } else {
      // Restaure le choix précédent de l'utilisateur s'il existe et reste valide,
      // sinon 2e caméra par défaut
      const saved = localStorage?.camera !== undefined ? Number(localStorage.camera) : NaN
      if (!Number.isNaN(saved) && saved >= 0 && saved < videoSources.length) {
        selectedSource = saved
      } else {
        selectedSource = 1
      }
      // Add buttons to change cameras input
    }
    return videoSources
  },

  async detect (): Promise<string | Array<[string, string, number]>> {
    try {
      let devices = await navigator.mediaDevices.enumerateDevices()
      // Sans autorisation d'accès à la caméra (jamais accordée, ou réinitialisée), certains
      // navigateurs ne listent aucune caméra, et rien d'autre ne déclenche la demande
      // d'autorisation : on l'ouvre brièvement pour la provoquer, puis on relit la liste.
      if (!devices.some(device => device.kind === 'videoinput')) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
          stream.getTracks().forEach(track => { track.stop() })
          devices = await navigator.mediaDevices.enumerateDevices()
        } catch (e) {
          // Refus ou aucune caméra : la liste reste vide, signalé par getVideoDevices
          console.log('Demande d\'autorisation caméra :', e)
        }
      }
      return this.getVideoDevices(devices)
    } catch (error) {
      return this.handleError(error)
    }
  },

  setSource (id: number) {
    selectedSource = id
    if (localStorage !== undefined) {
      localStorage.camera = selectedSource
    }
  },

  change () {
    if (videoSources.length === 1) return false
    if (videoSources.length > 1) {
      selectedSource = (selectedSource + 1) % videoSources.length
    }
    if (localStorage !== undefined) {
      localStorage.camera = selectedSource
    }
  },

  setResolution (resol: number): void {
    resolution = resol
  },

  /** Fixe une résolution demandée explicitement (choisie dans l'UI, via testResolutions) */
  setPreferredResolution (width: number, height: number): void {
    preferredResolution = { width, height }
  },

  /** Revient au comportement par défaut : résolution native maximale (maximizeResolution) */
  useMaxResolution (): void {
    preferredResolution = null
  },

  getPreferredResolution (): { width: number, height: number } | null {
    return preferredResolution
  },

  stop (videoElement: HTMLVideoElement) {
    if (videoElement.srcObject !== null && videoElement.srcObject instanceof MediaStream) {
      const tracks = videoElement.srcObject.getTracks()
      tracks.forEach((track) => { track.stop() })
      videoElement.srcObject = null
    }
    this.isReady = false
    videoElement.classList.add('is-hidden')
  },

  /**
   * Construit les contraintes vidéo.
   * strict = true  : résolution demandée avec minimum exigé
   * strict = false : contraintes allégées (fallback si OverconstrainedError)
   */
  buildConstraints (videoSource: string, strict: boolean): MediaStreamConstraints {
    const video: MediaTrackConstraints = strict
      ? {
          // ideal volontairement au-delà de toute résolution de webcam courante
          // (8K) : le navigateur négocie alors la résolution native maximale de
          // la caméra plutôt qu'une valeur arbitraire plafonnée. Affiné ensuite
          // par maximizeResolution() une fois les capacités réelles connues.
          // Si l'utilisateur a explicitement choisi une résolution (cf
          // setPreferredResolution), on la demande directement à l'ouverture.
          width: preferredResolution !== null
            ? { min: 320, ideal: preferredResolution.width }
            : { min: 1280, ideal: 7680 },
          height: preferredResolution !== null
            ? { min: 240, ideal: preferredResolution.height }
            : { min: 720, ideal: 4320 }
          // Pas de contrainte frameRate ici, volontairement : la résolution
          // initiale négociée par getUserMedia n'est pas encore connue avec
          // certitude à ce stade (ideal non garanti), et le plafond de 15 fps
          // doit être appliqué dans le MÊME appel applyConstraints que la
          // résolution finale une fois celle-ci fixée (cf maximizeResolution/
          // applyResolution plus bas) — sinon un appel séparé qui ne
          // mentionnerait que frameRate laisse le navigateur libre de
          // renégocier width/height à sa guise et le fait retomber sur la
          // résolution minimale par défaut de la caméra (640×480).
        }
      : {
          width: { ideal: resolution }
        }
    if (videoSource !== '') {
      video.deviceId = { exact: videoSource }
    }
    return { video, audio: false }
  },

  /**
   * Tente de fixer la mise au point (l'autofocus qui "pompe" entre le premier
   * rang et le fond de salle est une cause majeure de frames floues).
   * Chrome/Edge uniquement — sans effet ailleurs, sans erreur.
   */
  async lockFocus (track: MediaStreamTrack): Promise<void> {
    try {
      const caps = track.getCapabilities() as ExtendedCapabilities
      if (caps.focusMode === undefined) return
      if (caps.focusMode.includes('manual') && caps.focusDistance !== undefined) {
        // Mise au point fixée loin : à ces distances, la profondeur de champ
        // d'une webcam couvre toute la salle.
        const constraint: ExtendedConstraintSet = {
          focusMode: 'manual',
          focusDistance: caps.focusDistance.max
        }
        await track.applyConstraints({ advanced: [constraint] })
        this.streamInfo.focusMode = 'manual'
      } else if (caps.focusMode.includes('continuous')) {
        const constraint: ExtendedConstraintSet = { focusMode: 'continuous' }
        await track.applyConstraints({ advanced: [constraint] })
        this.streamInfo.focusMode = 'continuous'
      }
    } catch (e) {
      // Non bloquant : certains navigateurs/caméras refusent applyConstraints
      console.log('Focus non configurable :', e)
    }
  },

  /**
   * Pousse la résolution du flux déjà ouvert à la valeur maximale réellement
   * supportée par la caméra (getCapabilities().width/height.max), plutôt que
   * de se contenter du "ideal" négocié à l'ouverture : certains navigateurs
   * restent en-deçà du maximum réel tant qu'on ne le redemande pas
   * explicitement une fois les capacités du flux connues. Le framerate cible
   * (15 fps) est inclus dans le MÊME appel applyConstraints que la résolution
   * — indispensable : applyConstraints ne fusionne pas avec les contraintes
   * précédentes, donc un appel séparé qui ne mentionnerait que frameRate
   * laisserait le navigateur libre de renégocier width/height à sa guise, ce
   * qui le fait retomber sur la résolution minimale par défaut de la caméra
   * (640×480) au lieu de conserver la résolution déjà obtenue.
   * Chrome/Edge uniquement (getCapabilities peu/pas fiable ailleurs) — non
   * bloquant sinon, le flux ouvert par buildConstraints reste utilisable.
   */
  async maximizeResolution (track: MediaStreamTrack): Promise<void> {
    try {
      const caps = track.getCapabilities()
      if (caps.width?.max === undefined || caps.height?.max === undefined) return
      this.maxResolution = { width: caps.width.max, height: caps.height.max }
      await track.applyConstraints({
        width: { ideal: caps.width.max },
        height: { ideal: caps.height.max },
        frameRate: { ideal: 15, max: 15 }
      })
    } catch (e) {
      console.log('Résolution maximale non applicable :', e)
    }
  },

  /**
   * Applique une résolution donnée (ideal, non exact) sur le flux déjà
   * ouvert, avec le framerate cible dans le même appel — cf maximizeResolution
   * pour la raison (applyConstraints ne fusionne pas avec l'appel précédent).
   */
  async applyResolution (track: MediaStreamTrack, width: number, height: number): Promise<void> {
    try {
      await track.applyConstraints({
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: 15, max: 15 }
      })
    } catch (e) {
      console.log('Résolution demandée non applicable :', e)
    }
  },

  /**
   * Teste séquentiellement chaque résolution de RESOLUTION_PRESETS avec une
   * contrainte "exact" (accepte/refuse net, contrairement à "ideal" qui se
   * contente toujours du plus proche possible) pour bâtir la liste des
   * résolutions réellement supportées par la caméra ouverte sur videoElement.
   * Un applyConstraints refusé (OverconstrainedError) laisse le flux inchangé,
   * donc les essais successifs sont sûrs. La résolution active avant l'appel
   * (préférée, sinon maximale) est restaurée à la fin.
   */
  async testResolutions (videoElement: HTMLVideoElement): Promise<ResolutionTestResult[]> {
    const stream = videoElement.srcObject
    if (!(stream instanceof MediaStream)) {
      this.resolutionTestResults = []
      return []
    }
    const track = stream.getVideoTracks()[0]
    if (track === undefined) {
      this.resolutionTestResults = []
      return []
    }
    const results: ResolutionTestResult[] = []
    for (const preset of RESOLUTION_PRESETS) {
      try {
        await track.applyConstraints({
          width: { exact: preset.width },
          height: { exact: preset.height }
        })
        results.push({ ...preset, supported: true })
      } catch (e) {
        results.push({ ...preset, supported: false })
      }
    }
    if (preferredResolution !== null) {
      await this.applyResolution(track, preferredResolution.width, preferredResolution.height)
    } else {
      await this.maximizeResolution(track)
    }
    this.recordStreamInfo(track)
    this.resolutionTestResults = results
    return results
  },

  /** Mémorise les réglages réellement obtenus, pour affichage/diagnostic dans l'UI */
  recordStreamInfo (track: MediaStreamTrack): void {
    const settings = track.getSettings()
    this.streamInfo.width = settings.width ?? 0
    this.streamInfo.height = settings.height ?? 0
    this.streamInfo.frameRate = Math.round(settings.frameRate ?? 0)
    console.log('Camera infos', this.streamInfo.width, 'x', this.streamInfo.height,
      '@', this.streamInfo.frameRate, 'fps')
  },

  /**
   * async/awaitable (plutôt qu'un .then()/.catch() fire-and-forget) : les
   * appelants qui redémarrent une session juste après en avoir fermé une
   * (camera.stop() a coupé le flux) doivent pouvoir attendre la fin de la
   * (re)connexion avant de lire this.isReady - cf startQCM dans Show.svelte.
   */
  async start (videoElement: HTMLVideoElement, strict = true): Promise<void> {
    // stop all remaining streams
    if (videoElement.srcObject !== null && videoElement.srcObject instanceof MediaStream) {
      const tracks = videoElement.srcObject.getTracks()
      tracks.forEach((track) => { track.stop() })
      videoElement.srcObject = null
    }
    this.isReady = false
    if (selectedSource < 0 || videoSources[selectedSource] === undefined) {
      // pas de caméra choisie, ou liste pas encore/plus disponible (ex.
      // start() rappelé avant tout detect() réussi)
      return
    }
    const videoSource = videoSources[selectedSource][0]
    videoElement.classList.remove('is-hidden')
    const constraints = this.buildConstraints(videoSource, strict)

    if (videoElement.onerror === undefined) {
      videoElement.onerror = () => {
        if (videoSources.length > 1) {
          console.log('Erreur with video start')
        }
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      const track = stream.getVideoTracks()[0]
      if (strict) {
        if (preferredResolution !== null) {
          await this.applyResolution(track, preferredResolution.width, preferredResolution.height)
        } else {
          await this.maximizeResolution(track)
        }
      }
      this.recordStreamInfo(track)
      await this.lockFocus(track)
      videoElement.srcObject = stream
      videoElement.onloadedmetadata = () => { void videoElement.play() }
      this.isReady = true
    } catch (err: any) {
      console.log(String(err.name) + ': ' + String(err.message))
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        // required track is missing
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        // webcam or mic are already in use
        console.log('Problème de lecture du flux :(')
      } else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
        // Contraintes trop exigeantes pour cette caméra :
        // nouvel essai avec des contraintes allégées
        if (strict) {
          console.log('Contraintes non satisfaites, nouvel essai en mode dégradé')
          await this.start(videoElement, false)
        }
      } else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        // permission denied in browser
      } else if (err.name === 'TypeError') {
        // empty constraints object
      } else {
        // other errors
      }
    }
  }
}

export default camera
