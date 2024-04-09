import utils from './utils.js'
// @ts-expect-error fichier hors compilation
import AR from '../../libs/aruco.js'

const detector = new AR.Detector()
let videoReady = false
const canvas = utils.DOM.getById('cameraCopy') as HTMLCanvasElement
// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
const context = canvas.getContext('2d')!
let tictoc = 0
const markersId: Record<string, Record<number, number>> = {
  p4: {
    106: 1,
    107: 2,
    110: 3,
    111: 4,
    122: 5,
    123: 6,
    126: 7,
    127: 8,
    142: 16,
    154: 9,
    155: 10,
    158: 11,
    159: 12,
    166: 13,
    167: 14,
    169: 15,
    170: 16,
    171: 17,
    173: 18,
    174: 19,
    175: 20,
    182: 21,
    183: 22,
    185: 23,
    186: 24,
    187: 25,
    189: 26,
    190: 27,
    191: 28,
    218: 29,
    219: 30,
    222: 31,
    223: 32,
    230: 33,
    231: 34,
    233: 35,
    234: 36,
    235: 37,
    237: 38,
    238: 39,
    239: 40,
    246: 41,
    247: 42,
    249: 43,
    250: 44,
    251: 45,
    254: 46,
    43: 47,
    46: 48,
    47: 49,
    58: 50,
    59: 51,
    62: 52,
    91: 53,
    94: 54,
    102: 55,
    103: 56,
    105: 57,
    109: 58,
    118: 59,
    121: 60,
    42: 61,
    63:62,
    90:63,
    95:64,
    119:65,
    125:66,
    138:67,
    139:68,
    217:69,
    143:70,
    150:71,
    151:72,
    153:73,
    157:74,
    162:75,
    163:76,
    165:77,
    168:78,
    172:79,
    178:80,
    179:81,
    181:82,
    184:83,
    188:84,
    202:85,
    203:86,
    206:87,
    207:88,
    214:89,
    215:90,
    217:91,
    221:92,
    226:93,
    227:94,
    229:95,
    232:96,
    236:97,
    242:98,
    243:99,
    245:100,
    248:101,
    252:102,
    78:103,
    98:104,
    99:105,
    108:106,
    114:107,
    115:108,
    120:109,
    135:110,
    137:111,
    141:112,
    146:113,
    147:114,
    152:115,
    156:116,
    164:117,
    177:118,
    180:119,
    198:120,
    205:121,
    211:122,
    216:123,
    220:124,
    228:125
  },
  p3: {
    1: 1,
    2: 2,
    4: 3,
    5: 4,
    6: 5,
    7: 6,
    8: 7,
    10: 8,
    11: 9,
    13: 10,
    16: 11,
    17: 12,
    18: 13,
    19: 14,
    20: 15,
    21: 16,
    27: 17,
    28: 18,
    30: 19,
    32: 20,
    33: 21,
    34: 22,
    35: 23,
    36: 24,
    38: 25,
    39: 26,
    40: 27,
    42: 28,
    45: 29,
    49: 30,
    50: 31,
    52: 32,
    54: 33,
    55: 34,
    56: 35,
    57: 36,
    59: 37
  }
}
let markersIdUsed = markersId.p4

const detection = {
  setMarkersType (id: string) {
    if (id in markersId) {
      markersIdUsed = markersId[id]
      if (id === 'p4') detector.setTypeCode(4)
      else detector.setTypeCode(3)
    }
  },
  detect () {
    // detect all makers

  },
  start (videoSource: HTMLVideoElement) {
    this.tick(videoSource)
  },
  stop () {
    if (tictoc > 0) {
      clearTimeout(tictoc)
      tictoc = 0
    }
  },
  drawMarkers (markers) {
    let corners, corner, i, j, x, y, xmax, ymax
    context.strokeStyle = 'red'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    for (i = 0; i !== markers.length; ++i) {
      // answers.affecte(markersIdUsed[markers[i].id], camera.derterminateResponse(markers[i].corners))
      corners = markers[i].corners
      x = Infinity
      y = Infinity
      xmax = -Infinity
      ymax = -Infinity
      context.beginPath()
      context.moveTo(corners[0].x, corners[0].y)
      context.lineWidth = 3
      context.fillStyle = 'rgba(0,0,5,0.6)'
      for (j = 0; j < 4; j++) {
        corner = corners[(j + 1) % 4]
        context.lineTo(corner.x, corner.y)
        x = Math.min(x, corner.x)
        y = Math.min(y, corner.y)
        xmax = Math.max(xmax, corner.x)
        ymax = Math.max(ymax, corner.y)
      }
      context.closePath()
      context.stroke()
      context.fill()
      // id du marker
      context.fillStyle = 'white'
      context.lineWidth = 1
      context.font = String(Math.max((ymax - y) / 2)) + 'px Arial' // defaut : 25 px
      if (markersIdUsed[markers[i].id] !== undefined) {
        context.fillText(String(markersIdUsed[markers[i].id]), (x + xmax) / 2, (y + ymax) / 2)
      } else {
        context.fillText('# ' + String(markers[i].id) + ' #', (x + xmax) / 2, (y + ymax) / 2)
      }
    }
  },
  tick (videoSource: HTMLVideoElement) {
    let ok = false
    // copie la vidéo dans une image.
    if (videoSource.readyState === 4) {
      if (!videoReady && videoSource.videoWidth > 0) {
        videoReady = true
        if (canvas !== null) {
          canvas.width = videoSource.videoWidth
          canvas.height = videoSource.videoHeight
          canvas.style.width = '320px'
          const hauteurImage = Math.round(320 * videoSource.videoHeight / videoSource.videoWidth)
          canvas.style.height = String(hauteurImage) + 'px'
        }
      }
      if (canvas.width > 0) {
        context.drawImage(videoSource, 0, 0, canvas.width, canvas.height)
        ok = true
      }
    }
    if (ok) {
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height)
      const markers = detector.detect(imageData)
      this.drawMarkers(markers)
    }
    tictoc = setTimeout(() => { this.tick(videoSource) }, 100)
  }
}

export { detection as default }
