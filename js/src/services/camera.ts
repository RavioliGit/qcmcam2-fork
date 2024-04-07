const camera = {
  videoSources: [],
  selectedSource: 0,
  resolution: 1280,
  /*
  * affiche l'erreur rencontrée passée en paramètre
  */
  handleError: function (error: any): string {
    console.log('navigator.getUserMedia error: ', error)
    return error
  },
  getVideoDevices (deviceInfos: MediaDeviceInfo[]): [] {
    camera.videoSources = []
    for (let i = 0; i !== deviceInfos.length; ++i) {
      const deviceInfo = deviceInfos[i]
      if (deviceInfo.kind === 'videoinput') {
        let leLabel = ''
        if (deviceInfo.label !== '') leLabel = deviceInfo.label
        else leLabel = 'camera ' + String(camera.videoSources.length + 1)
        const source: [string, string, number] = [ deviceInfo.deviceId, leLabel, i ]
        camera.videoSources.push(source)
      }
    }
    if (camera.videoSources.length === 1) {
      camera.selectedSource = 0
      if (localStorage !== undefined) {
        localStorage.camera = camera.selectedSource
      }
    } else if (camera.videoSources.length === 0) {
      alert('Pas de caméra détectée')
      if (localStorage !== undefined) {
        delete localStorage.camera
      }
    } else {
      camera.selectedSource = 1 // 2nd camera
      // Add buttons to change cameras input
    }
    return camera.videoSources
  },
  detect (): PromiseLike<string | []> {
    return navigator.mediaDevices.enumerateDevices().then(this.getVideoDevices).catch(this.handleError)
  },
  setSource (id: number) {
    this.selectedSource = id
  },
  change () {
    if (this.videoSources.length === 1) return false
    if (this.videoSources.length > 1) {
      this.selectedSource = (this.selectedSource + 1) % this.videoSources.length
    }
    if (localStorage !== undefined) {
      localStorage.camera = this.selectedSource
    }
  },
  start (videoElement: HTMLVideoElement) {
    const videoSource = camera.videoSources[this.selectedSource][0]
    videoElement.classList.remove('is-hidden')
    const constraints = {
      video: {
        width: {
          min: 640,
          ideal: camera.resolution
        },
        deviceId: videoSource ? { exact: videoSource } : undefined
      },
      audio: false
    }
    console.log(constraints)
    if (window.stream) {
      window.stream.getTracks().forEach(function (track) {
        track.stop()
      })
    }
    videoElement.onerror = () => {
      if (camera.videoSources.length > 1) {
        console.log('Erreur with video start')
      }
    }
    navigator.mediaDevices.getUserMedia(constraints).then((stream) => {
      window.stream = stream
      if ("srcObject" in videoElement) {
        videoElement.srcObject = stream
      } else {
        videoElement.src = window.URL.createObjectURL(stream)
      }
      videoElement.onloadedmetadata = () => { void videoElement.play() }
    }).catch((err) => {
      console.log(String(err.name) + ': ' + String(err.message))
      if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        // required track is missing
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        // webcam or mic are already in use
      } else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
        // constraints can not be satisfied by avb. devices
      } else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        // permission denied in browser
      } else if (err.name === 'TypeError' || err.name === 'TypeError') {
        // empty constraints object
      } else {
        // other errors
      }
    })
  }
}
export default camera
