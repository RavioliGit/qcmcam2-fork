const camera = {
  videoSources: [],
  selectedSource: 0,
  /*
  * affiche l'erreur rencontrée passée en paramètre
  */
  handleError: function (error: any) {
    console.log('navigator.getUserMedia error: ', error)
  },
  getVideoDevices (deviceInfos: MediaDeviceInfo[]): void | PromiseLike<void> {
    this.videoSources = []
    for (let i = 0; i !== deviceInfos.length; ++i) {
      const deviceInfo = deviceInfos[i]
      if (deviceInfo.kind === 'videoinput') {
        let leLabel = ''
        if (deviceInfo.label !== '') leLabel = deviceInfo.label
        else leLabel = 'camera ' + String(camera.videoSources.length + 1)
        this.videoSources.push([ deviceInfo.deviceId, leLabel ])
      }
    }
    if (this.videoSources.length === 1) {
      this.selectedSource = 0
      if (localStorage !== undefined) {
        localStorage.camera = this.selectedSource
      }
    } else if (camera.videoSources.length === 0) {
      alert('Pas de caméra détectée')
      if (localStorage !== undefined) {
        delete localStorage.camera
      }
    } else {
      this.selectedSource = 1 // 2nd camera
      // Add buttons to change cameras input
    }
  },
  detect () {
    navigator.mediaDevices.enumerateDevices().then(this.getVideoDevices).catch(this.handleError)
  },
  change () {
    if (this.videoSources.length === 1) return false
    if (this.videoSources.length > 1) {
      this.selectedSource = (this.selectedSource + 1) % this.videoSources.length
    }
    if (localStorage !== undefined) {
      localStorage.camera = this.selectedSource
    }
  }
}
