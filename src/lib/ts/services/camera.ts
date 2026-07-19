let videoSources: Array<[string, string, number]> = []
let selectedSource = 0
let resolution = 1920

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

const camera = {
  isReady: false,
  /** Infos sur le flux réellement obtenu (à afficher dans l'UI pour diagnostic) */
  streamInfo: { width: 0, height: 0, frameRate: 0, focusMode: '' },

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
      alert('Pas de caméra détectée')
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
      const devices = await navigator.mediaDevices.enumerateDevices()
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
          width: { min: 1280, ideal: 7680 },
          height: { min: 720, ideal: 4320 },
          // Framerate bas demandé volontairement : beaucoup de webcams sacrifient
          // la résolution pour tenir 30 fps. 15 fps suffit pour la détection
          // ArUco avec agrégation multi-frames, et allonge le temps d'exposition
          // (image moins bruitée en salle peu lumineuse).
          frameRate: { ideal: 15 }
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
   * explicitement une fois les capacités du flux connues.
   * Chrome/Edge uniquement (getCapabilities peu/pas fiable ailleurs) — non
   * bloquant sinon, le flux ouvert par buildConstraints reste utilisable.
   */
  async maximizeResolution (track: MediaStreamTrack): Promise<void> {
    try {
      const caps = track.getCapabilities()
      if (caps.width?.max === undefined || caps.height?.max === undefined) return
      await track.applyConstraints({
        width: { ideal: caps.width.max },
        height: { ideal: caps.height.max }
      })
    } catch (e) {
      console.log('Résolution maximale non applicable :', e)
    }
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
      if (strict) await this.maximizeResolution(track)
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
