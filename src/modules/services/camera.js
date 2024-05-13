let videoSources = [];
let selectedSource = 0;
let resolution = 1280;
const camera = {
    isReady: false,
    /*
    * affiche l'erreur rencontrée passée en paramètre
    */
    handleError: function (error) {
        console.log('navigator.getUserMedia error: ', error);
        return error;
    },
    getVideoDevices(deviceInfos) {
        videoSources = [];
        let count = 0;
        for (let i = 0; i !== deviceInfos.length; ++i) {
            const deviceInfo = deviceInfos[i];
            if (deviceInfo.kind === 'videoinput') {
                let leLabel = '';
                if (deviceInfo.label !== '')
                    leLabel = deviceInfo.label;
                else
                    leLabel = 'camera ' + String(videoSources.length + 1);
                const source = [deviceInfo.deviceId, leLabel, count++];
                videoSources.push(source);
            }
        }
        if (videoSources.length === 1) {
            selectedSource = 0;
            if (localStorage !== undefined) {
                localStorage.camera = selectedSource;
            }
        }
        else if (videoSources.length === 0) {
            alert('Pas de caméra détectée');
            if (localStorage !== undefined) {
                delete localStorage.camera;
            }
        }
        else {
            selectedSource = 1; // 2nd camera
            // Add buttons to change cameras input
        }
        return videoSources;
    },
    detect() {
        return navigator.mediaDevices.enumerateDevices().then(this.getVideoDevices).catch(this.handleError);
    },
    setSource(id) {
        selectedSource = id;
    },
    change() {
        if (videoSources.length === 1)
            return false;
        if (videoSources.length > 1) {
            selectedSource = (selectedSource + 1) % videoSources.length;
        }
        if (localStorage !== undefined) {
            localStorage.camera = selectedSource;
        }
    },
    setResolution(resol) {
        resolution = resol;
    },
    start(videoElement) {
        // stop all remaining streams
        if (videoElement.srcObject !== null) {
            const tracks = videoElement.srcObject.getTracks();
            tracks.forEach((track) => track.stop());
            videoElement.srcObject = null;
        }
        if (selectedSource < 0) {
            return;
        }
        const videoSource = videoSources[selectedSource][0];
        videoElement.classList.remove('is-hidden');
        const constraints = {
            video: {
                width: {
                    min: 640,
                    ideal: resolution
                },
                deviceId: videoSource !== '' ? { exact: videoSource } : undefined
            },
            audio: false
        };
        if (videoElement.onerror === undefined) {
            videoElement.onerror = () => {
                if (videoSources.length > 1) {
                    console.log('Erreur with video start');
                }
            };
        }
        navigator.mediaDevices.getUserMedia(constraints).then((stream) => {
            videoElement.srcObject = stream;
            videoElement.onloadedmetadata = () => { void videoElement.play(); };
            this.isReady = true;
        }).catch((err) => {
            console.log(String(err.name) + ': ' + String(err.message));
            if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
                // required track is missing
            }
            else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
                // webcam or mic are already in use
                console.log('Problème de lecture du flux :(');
            }
            else if (err.name === 'OverconstrainedError' || err.name === 'ConstraintNotSatisfiedError') {
                // constraints can not be satisfied by avb. devices
            }
            else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
                // permission denied in browser
            }
            else if (err.name === 'TypeError' || err.name === 'TypeError') {
                // empty constraints object
            }
            else {
                // other errors
            }
        });
    }
};
export default camera;
