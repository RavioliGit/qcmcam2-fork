import AR from '../libs/aruco.min.js'

const detection = {
    detector: new AR.Detector(),
    markers: [],
    detect: this.detector.detect()
}

export { detection as default }