import AR from './aruco.js'

const dicoName = 'QCMCAM_4X4_157h3'
const detector = new AR.Detector({ dictionaryName: dicoName })
const dictionary = new AR.Dictionary(dicoName)
const container = document.getElementById('markers')
const valides = [[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[]]
const validCodes = [[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[],[]]
let total = 0

for (let i = 0; i < dictionary.codeList.length; i++) {
  const [canvas, blancs] = dictionary.generateCANVAS(i, 240)
  container.appendChild(canvas)
  const ctx = canvas.getContext('2d')
  const markers0 = detector.detect(ctx.getImageData(0, 0, canvas.width, canvas.height))
  const cr1 = document.createElement('canvas')
  cr1.setAttribute('width', canvas.width)
  cr1.setAttribute('height', canvas.height)
  const ctxcr1 = cr1.getContext('2d')
  ctxcr1.save()
  ctxcr1.translate(canvas.width / 2, canvas.height / 2)
  ctxcr1.rotate(Math.PI / 2)
  ctxcr1.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)
  ctxcr1.restore()
  const markers1 = detector.detect(ctxcr1.getImageData(0, 0, canvas.width, canvas.height))
  container.appendChild(cr1)
  const cr2 = document.createElement('canvas')
  cr2.setAttribute('width', canvas.width)
  cr2.setAttribute('height', canvas.height)
  const ctxcr2 = cr2.getContext('2d')
  ctxcr2.save()
  ctxcr2.translate(canvas.width / 2, canvas.height / 2)
  ctxcr2.rotate(Math.PI)
  ctxcr2.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)
  ctxcr2.restore()
  const markers2 = detector.detect(ctxcr2.getImageData(0, 0, canvas.width, canvas.height))
  container.appendChild(cr2)
  const cr3 = document.createElement('canvas')
  cr3.setAttribute('width', canvas.width)
  cr3.setAttribute('height', canvas.height)
  const ctxcr3 = cr3.getContext('2d')
  ctxcr3.save()
  ctxcr3.translate(canvas.width / 2, canvas.height / 2)
  ctxcr3.rotate(-Math.PI / 2)
  ctxcr3.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)
  ctxcr3.restore()
  const markers3 = detector.detect(ctxcr3.getImageData(0, 0, canvas.width, canvas.height))
  container.appendChild(cr3)
  container.appendChild(document.createElement('br'))
  let detectedId; let ok = true; const toutok = []
  if (markers0[0] !== undefined) {
    ctx.font = 'bold 10px sans-serif'
    ctx.fillStyle = 'green'
    detectedId = markers0[0].id
    ctx.fillText('id: ' + markers0[0].id, 10, 10)
    drawCorner(ctx, markers0[0], 0)
    ctx.font = 'bold 40px arial'
    if (blancs >= 11)ctx.fillStyle = 'orange'
    else ctx.fillStyle = 'blue'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(blancs, 120, 120)
  }
  if (markers1[0] !== undefined) {
    ctxcr1.font = 'bold 10px sans-serif'
    if (markers1[0].id !== detectedId) {
      ok = false
      toutok[1] = 0
    } else if (!compareCornerPosition(1, markers1[0].corners[0])) {
      toutok[1] = 0
      ok = false
    }
    if (ok) { ctxcr1.fillStyle = 'green' } else { ctxcr1.fillStyle = 'red' }
    ctxcr1.fillText('id: ' + markers1[0].id, 10, 10)
    drawCorner(ctxcr1, markers1[0], 1)
  }
  if (markers2[0] !== undefined) {
    ctxcr2.font = 'bold 10px sans-serif'
    if (markers2[0].id !== detectedId) {
      ok = false
      toutok[2] = 0
    } else if (!compareCornerPosition(2, markers2[0].corners[0])) {
      toutok[2] = 0
      ok = false
    }
    if (ok) { ctxcr2.fillStyle = 'green' } else { ctxcr2.fillStyle = 'red' }
    ctxcr2.fillText('id: ' + markers2[0].id, 10, 10)
    drawCorner(ctxcr2, markers2[0], 2)
  }
  if (markers3[0] !== undefined) {
    ctxcr3.font = 'bold 10px sans-serif'
    if (markers3[0].id !== detectedId) {
      ok = false
      toutok[3] = 0
    } else if (!compareCornerPosition(3, markers3[0].corners[0])) {
      toutok[3] = 0
      ok = false
    }
    if (ok) { ctxcr3.fillStyle = 'green' } else { ctxcr3.fillStyle = 'red' }
    ctxcr3.fillText('id: ' + markers3[0].id, 10, 10)
    drawCorner(ctxcr3, markers3[0], 3)
  }
  // on compte les marqueurs avec au moins 11 blancs
  if (toutok.indexOf(0) < 0) {
    valides[blancs].push(detectedId)
    validCodes[blancs].push(AR.DICTIONARIES[dicoName].codeList[detectedId])
  } else {
    console.log('invalid', toutok, detectedId)
  }
  if (ok) {
    total++
  } else {
    console.log('invalid', toutok, detectedId)
  }
}
const content = document.getElementById('statistiques')
content.innerHTML = '<h1>Total : ' + total + ' marqueurs valides</h1>'
content.innerHTML += 'sur <b>' + dictionary.codeList.length + '</b> markers testés.'
// pour json
const ul = document.createElement('ul')
ul.innerHTML = 'Pour copier/coller dans un json'
content.appendChild(ul)
let assocs = []
let totalCarresBlancs = 0
let totalMarqueurs = 0
for (let j = validCodes.length - 1; j >= 0; j--) {
  const len = validCodes[j].length
  if (len > 0) {
    for (let k = 0; k < len; k++) {
      if (Array.isArray(validCodes[j][k])) {
        assocs.push('[' + validCodes[j][k] + ']')
      } else {
        assocs.push(validCodes[j][k])
      }
    }
    const li = document.createElement('li')
    li.innerHTML = j + ' blancs ×<b>' + len + '</b> marqueurs (total=' + (totalMarqueurs += len) + ') ' + assocs.join(',') + '</li>'
    ul.appendChild(li)
    totalCarresBlancs += j * len
    assocs = []
  }
}
content.innerHTML += '<b>' + totalCarresBlancs + '</b> blancs (non imprimés)'
function drawCorner (ctx, marker, numero) {
  // dessine le coin supérieur gauche du marqueur
  const corner = marker.corners[0]
  if (numero === 0 && (corner.x !== 30 || corner.y !== 30)) { ctx.fillStyle = 'red' }
  if (numero === 1 && (corner.x !== 209 || corner.y !== 30)) { ctx.fillStyle = 'red' }
  if (numero === 2 && (corner.x !== 209 || corner.y !== 209)) { ctx.fillStyle = 'red' }
  if (numero === 3 && (corner.x !== 30 || corner.y !== 209)) { ctx.fillStyle = 'red' }
  ctx.fillRect(corner.x - 3, corner.y - 3, corner.x + 3, corner.y + 3)
}
function compareCornerPosition (position, corner) {
  let ret = true
  if (position === 1) {
    if (corner.x !== 209 || corner.y !== 30) ret = false
  } else if (position === 2) {
    if (corner.x !== 209 || corner.y !== 209) ret = false
  } else if (position === 3) {
    if (corner.x !== 30 || corner.y !== 209) ret = false
  }
  return ret
}
