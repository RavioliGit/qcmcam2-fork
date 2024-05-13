import utils from './utils.js';
import storage from './storage.js';
import { markerOptions, associations } from './marker.js';
// @ts-expect-error fichier hors compilation
import AR from '../../../public/js/libs/aruco.js';
let markersIdType = 'p4';
let markersId = associations.p4n;
const detector = new AR.Detector(markerOptions.p4n);
let videoReady = false;
let videoSource;
const canvas = utils.DOM.getById('cameraCopy');
// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
const context = canvas.getContext('2d');
if (storage.isAvailable()) {
    const result = await storage.db.get('store_settings', 'markertype');
    if (result !== undefined && markersIdType !== result.data) {
        markersIdType = result.data;
        // on récupère le type de carte
        markersId = associations[result.data];
        detector.setCode(markerOptions[result.data]);
    }
    else {
        // on enregistre le type de carte
        storage.db.put('store_settings', 'markertype', String(markersIdType));
    }
}
const detection = {
    setMarkersType(id) {
        if (id in markerOptions) { // p4, p3, p4n
            markersId = markerOptions[id];
            detector.setCode(markersId);
        }
        if (storage.isAvailable())
            storage.db.put('store_settings', { data: id, uid: 'markertype' });
    },
    start(source) {
        if (source === undefined)
            return false;
        videoSource = source;
        return true;
    },
    stop() {
        videoReady = false;
    },
    detectAnswers(markers) {
        const answers = {};
        for (let i = 0; i < markers.length; i++) {
            const corners = markers[i].corners;
            let reponse = '';
            const dx = corners[0].x - corners[2].x;
            const dy = corners[0].y - corners[2].y;
            if (dx > 0) {
                if (dy > 0) {
                    reponse = 'C';
                }
                else if (dy < 0) {
                    reponse = 'D';
                }
            }
            else if (dx < 0) {
                if (dy > 0) {
                    reponse = 'B';
                }
                else if (dy < 0) {
                    reponse = 'A';
                }
            }
            answers[markersId[markers[i].id]] = reponse;
        }
        return answers;
    },
    drawMarkers(markers) {
        let corners, corner, i, j, x, y, xmax, ymax;
        context.strokeStyle = 'red';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        for (i = 0; i !== markers.length; ++i) {
            // answers.affecte(markersIdUsed[markers[i].id], camera.derterminateResponse(markers[i].corners))
            corners = markers[i].corners;
            x = Infinity;
            y = Infinity;
            xmax = -Infinity;
            ymax = -Infinity;
            context.beginPath();
            context.moveTo(corners[0].x, corners[0].y);
            context.lineWidth = 3;
            context.fillStyle = 'rgba(0,0,5,0.6)';
            for (j = 0; j < 4; j++) {
                corner = corners[(j + 1) % 4];
                context.lineTo(corner.x, corner.y);
                x = Math.min(x, corner.x);
                y = Math.min(y, corner.y);
                xmax = Math.max(xmax, corner.x);
                ymax = Math.max(ymax, corner.y);
            }
            context.closePath();
            context.stroke();
            context.fill();
            // id du marker
            context.fillStyle = 'white';
            context.lineWidth = 1;
            context.font = String(Math.max((ymax - y) / 2)) + 'px Arial'; // defaut : 25 px
            if (markersId[markers[i].id] !== undefined) {
                context.fillText(String(markersId[markers[i].id]), (x + xmax) / 2, (y + ymax) / 2);
            }
            else {
                context.fillText('# ' + String(markers[i].id) + ' #', (x + xmax) / 2, (y + ymax) / 2);
            }
        }
    },
    detect() {
        let ok = false;
        // copie la vidéo dans une image.
        if (videoSource.readyState === 4) {
            if (!videoReady && videoSource.videoWidth > 0) {
                videoReady = true;
                if (canvas !== null) {
                    canvas.width = videoSource.videoWidth;
                    canvas.height = videoSource.videoHeight;
                    canvas.style.aspectRatio = utils.image.getAspectRatio(Number(canvas.width), Number(canvas.height));
                    canvas.style.height = '100%';
                }
            }
            if (canvas.width > 0) {
                context.drawImage(videoSource, 0, 0, canvas.width, canvas.height);
                ok = true;
            }
        }
        if (ok) {
            const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
            const markers = detector.detect(imageData);
            this.drawMarkers(markers);
            return this.detectAnswers(markers);
        }
    }
};
export { detection as default };
