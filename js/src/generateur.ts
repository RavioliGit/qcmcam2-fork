import utils from './utils.js'
import Group from './groups.js'
import { storage } from './storage.service.js'

function padDigits (number: string, digits: number): string {
  return Array(Math.max(digits - String(number).length + 1, 0)).join('0') + number
}
// 0 = noir
const markersOptions = [
  [ 0, 0, 1, 0 ],
  [ 0, 0, 1, 1 ],
  [ 1, 1, 1, 0 ],
  [ 1, 0, 1, 1 ]
]
/**
 * Correspondances des id choisi par l'auteur avec les id générés par markersOptions
 * Le choix a été fait d'utiliser les markers nécéssitant le moins d'encre,
 * c'est à dire ceux contenant le plus de zones blanches.
 */
const p4: Record<number, number> = {
  106: 1,
  107: 2,
  110: 3,
  111: 4,
  122: 5,
  123: 6,
  126: 7,
  127: 8,
  154: 9,
  155: 10,
  158: 11,
  159: 12,
  166: 13,
  167: 14,
  169: 15,
  142: 16,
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
  63: 62,
  90: 63,
  95: 64,
  119: 65,
  125: 66,
  138: 67,
  139: 68,
  217: 69,
  143: 70,
  150: 71,
  151: 72,
  153: 73,
  157: 74,
  162: 75,
  163: 76,
  165: 77,
  168: 78,
  172: 79,
  178: 80,
  179: 81,
  181: 82,
  184: 83,
  188: 84,
  202: 85,
  203: 86,
  206: 87,
  207: 88,
  214: 89,
  215: 90
}
const correspondances: Record<number, number> = {}
let lettersColor = '#E0E0E0'
let groupsList: Record<string, Group> = { none: new Group('') }
// inversion des correspondances.
for (const i in p4) {
  correspondances[p4[i]] = Number(i)
}
// lecture des groupes dans le localstorage
if (storage.isAvailable()) {
  const QCMCamGroups = storage.get('QCMCamGroups')
  if (QCMCamGroups !== undefined) {
    const result = Group.import(QCMCamGroups)
    if (result.none === undefined) {
      groupsList = result
      peuplerSelectClasses('fromMemory')
    }
  }
}
/**
 * Mise à zéro des données du formulaire
 */
const withname = document.querySelector("[name='withname']") as HTMLInputElement
if (withname !== null) withname.checked = true
const markers = document.querySelector("[name='markers']") as HTMLInputElement
if (markers !== null) markers.checked = true
const markersperpage = document.querySelector("[name='markersperpage']") as HTMLInputElement
if (markersperpage !== null) markersperpage.checked = true

const eltColor: null | HTMLElement = utils.DOM.getById('colorsetter')
if (eltColor !== null) { (eltColor as HTMLInputElement).value = lettersColor }

/**
 * Affectation des fonctions au DOM
 */
// buttons groups import
const wnyes = utils.DOM.getById('wnyes')
if (wnyes !== null) wnyes.oninput = () => { afficheList() }
const whno = utils.DOM.getById('wnno')
if (whno !== null) whno.oninput = () => { afficheList() }
// buttons simple/range of markers
const myes = utils.DOM.getById('myes')
if (myes !== null) myes.oninput = () => { afficheSelector() }
const mno = utils.DOM.getById('mno')
if (mno !== null) mno.oninput = () => { afficheSelector() }
// buttons simple/range of markers
const mppyes = utils.DOM.getById('mppyes')
if (mppyes !== null) mppyes.oninput = () => { setPrintFormat() }
const mppno = utils.DOM.getById('mppno')
if (mppno !== null) mppno.oninput = () => { setPrintFormat() }

// color setter
const colorsetter = utils.DOM.getById('colorsetter')
if (colorsetter !== null) colorsetter.onchange = (evt) => { if (evt.target !== null) setColor((evt.target as HTMLInputElement).value) }
// input of simple marker ID
const mid = utils.DOM.getById('mid')
if (mid !== null) mid.oninput = () => { genereMarker() }
// inputs of range markers ID
const minid = utils.DOM.getById('minid')
if (minid !== null) minid.oninput = () => { generateRange() }
const maxid = utils.DOM.getById('maxid')
if (maxid !== null) maxid.oninput = () => { generateRange() }
// input file import
const file = utils.DOM.getById('file')
if (file !== null) file.onchange = (event) => { openFile(event) }
// select group
const classes = utils.DOM.getById('classes')
if (classes !== null) classes.oninput = () => { generateRange() }

/**
 * Change de caracter's color of the markers
 * @param {String} value String color descriptor
 */
function setColor (value: string): void {
  lettersColor = value
  if (utils.forms.getRadioValue('markers') === 'no') {
    generateRange()
  } else {
    genereMarker()
  }
}

/**
 * Génère plusieurs marqueurs de vote
 */
function generateRange (): void {
  if (utils.forms.getRadioValue('markers') !== 'no') {
    genereMarker()
    return
  }
  const pngcont: null | HTMLElement = document.getElementById('png-container')
  if (pngcont !== null) {
    while (pngcont.firstChild !== null) {
      pngcont.removeChild(pngcont.firstChild)
    }
  }
  const minElem = document.getElementById('minid')
  const maxElem = document.getElementById('maxid')
  if ((minElem !== null) && (maxElem !== null)) {
    const min = (minElem as HTMLFormElement).value
    const max = (maxElem as HTMLFormElement).value
    for (const i in correspondances) {
      const NumberI = Number(i)
      if (NumberI >= min && NumberI <= max) { genereMarker(NumberI, true) }
    }
  }
}

function setPrintFormat (): void {
  const pngContainer = utils.DOM.getById('png-container')
  if (pngContainer !== null) {
    if (utils.forms.getRadioValue('markersperpage') === 'one') {
      pngContainer.classList.remove('twoPerPage')
      document.querySelectorAll('#png-container div:nth-of-type(odd)').forEach(el => {
        (el as HTMLElement).style.pageBreakBefore = 'always'
      })
    } else {
      pngContainer.classList.add('twoPerPage')
      document.querySelectorAll('#png-container div:nth-of-type(odd)').forEach(el => {
        (el as HTMLElement).style.pageBreakBefore = 'auto'
      })
    }
  }
}
/**
 * set values when first load
 * @param {Integer} value max of the markers ids
 */
function majBornes (value: number): void {
  (document.getElementById('mid') as HTMLInputElement).value = '1';
  (document.getElementById('minid') as HTMLInputElement).value = '1';
  (document.getElementById('maxid') as HTMLInputElement).value = String(value)
}
/**
 *
 * @param {Integer} id marker's id to draw
 * @param {Boolean} letsgo used by generate function to tell to insert a breakpage
 * @returns
 */
function genereMarker (id: number | undefined = undefined, letsgo = false): boolean {
  const listeEleves = document.getElementById('listeeleves')
  if (listeEleves !== null) listeEleves.innerHTML = ''
  const selectedOption = utils.forms.getValue('classes')
  let groupOfStudents: null | Group = null
  if (selectedOption !== null && selectedOption !== undefined && selectedOption !== '0') {
    groupOfStudents = groupsList[selectedOption]
  }
  const mid = document.getElementById('mid')
  if (id === undefined && mid !== null) { id = Number((mid as HTMLFormElement).value) }
  if (Number(id) > 90 || Number(id) <= 0) {
    alert('Numéro non valide, il faut un nombre entre 1 et 90')
    return false
  }
  if (typeof id !== 'number') id = 0
  const tid = correspondances[id]
  const width = 600
  const height = 600
  const canvas = makeMarker(String(tid), width, height)
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  // style of the letters A, B, C and D
  ctx.fillStyle = lettersColor
  ctx.save()
  const lettres = [ 'A', 'B', 'C', 'D' ]
  const positionIndice = Math.floor(Math.random() * 4)
  for (let i = 0; i < 4; i++) {
    ctx.textAlign = 'center'
    ctx.font = 'bold 38px sans-serif'
    ctx.fillText(lettres[i], canvas.width / 2, 65)
    if (i === positionIndice) {
      ctx.textAlign = 'end'
      ctx.fillText(String(id), 670, 65)
    }
    if (i === ((positionIndice + 1) % 4) && (groupOfStudents !== null)) {
      const user = groupOfStudents.getStudentById(Number(id))
      const userName = user.name.slice(0, 20)
      ctx.textAlign = 'end'
      ctx.font = 'bold 20px sans-serif'
      ctx.fillText(userName, 670, 65)
    }
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate(Math.PI / 2)
    ctx.translate(-canvas.width / 2, -canvas.height / 2)
  }
  ctx.restore()
  // document.getElementById("markercanvas").innerHTML = canvas;
  const img = document.createElement('IMG');
  (img as HTMLImageElement).src = canvas.toDataURL('image/png')
  const pngcont = document.getElementById('png-container')
  if (pngcont !== null) {
    if (letsgo) {
      pngcont.appendChild(img)
      pngcont.innerHTML += '<DIV STYLE="page-break-before:always"></DIV>'
    } else {
      while (pngcont.firstChild !== null) {
        pngcont.removeChild(pngcont.firstChild)
      }
      pngcont.appendChild(img)
    }
  }
  return true
}
/**
 * Show
 */
function afficheList (): void {
  const withname = document.querySelector("[name='withname']:checked") as HTMLInputElement
  let value = ''
  if (withname !== null) value = withname.value
  const importGroupList = utils.DOM.getById('importGroupList')
  if (importGroupList !== null) {
    if (value === 'no') {
      importGroupList.classList.remove('hidden')
    } else {
      importGroupList.classList.add('hidden')
      const classes = utils.DOM.getById('classes') as HTMLInputElement
      if (classes !== null) classes.value = '0'
    }
  }
  generateRange()
}
/**
 *
 */
function afficheSelector (): void {
  const value = utils.forms.getRadioValue('markers')
  const simple: HTMLElement | null = utils.DOM.getById('generateOne')
  const multi: HTMLElement | null = utils.DOM.getById('generateMulti')
  if (simple !== null && multi !== null) {
    if (value === 'no') {
      simple.classList.add('hidden')
      multi.classList.remove('hidden')
      generateRange()
    } else {
      simple.classList.remove('hidden')
      multi.classList.add('hidden')
      genereMarker()
    }
  }
}
/**
 *
 * @param {Integer} id Id of the marker
 * @param {Integer} width width in px of the marker
 * @param {Integer} height height in px of the marker
 * @returns
 */
function makeMarker (id: string, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.dataset.pad = '80'
  canvas.height = height + Number(canvas.dataset.pad) * 2
  canvas.width = width + Number(canvas.dataset.pad) * 2
  return drawMarker(canvas, id)
}
/**
 *
 * @param {domElement} canvas canvas element where to draw the marker
 * @param {Integer} id Id of the marker
 * @returns
 */
function drawMarker (canvas: HTMLCanvasElement, id: string): HTMLCanvasElement {
  const val = padDigits(Number(id).toString(4), 4)
  const recherche = /(\d)(\d)(\d)(\d)/.exec(val)
  let rows: string[] | undefined
  if (recherche !== null) rows = recherche.slice(1, 5)
  const ctx: CanvasRenderingContext2D | null = canvas.getContext('2d')
  const pad = Number(canvas.dataset.pad)
  const sw = (canvas.width - (pad * 2)) / 6
  const sh = (canvas.height - (pad * 2)) / 6

  if (ctx !== null && rows !== undefined) {
    ctx.beginPath()
    ctx.fillStyle = 'white'
    ctx.strokeStyle = 'white'
    ctx.rect(0, 0, canvas.height, canvas.width)
    ctx.stroke()
    ctx.fill()
    // let blancs = 0
    for (let h = 0; h < 6; h++) {
      for (let w = 0; w < 6; w++) {
        ctx.beginPath()
        if (w === 0 || h === 0 || h === 5 || w === 5) {
          ctx.fillStyle = 'black'
          ctx.strokeStyle = 'black'
        } else if (markersOptions[Number(rows[h - 1])][w - 1] === 0) {
          ctx.fillStyle = 'black'
          ctx.strokeStyle = 'black'
        } else {
          ctx.fillStyle = 'white'
          ctx.strokeStyle = 'white'
          // blancs++
        }
        ctx.rect(w * sw + Number(canvas.dataset.pad), h * sh + Number(canvas.dataset.pad), sw, sh)
        ctx.stroke()
        ctx.fill()
      }
    }
  }
  return canvas
}
/*
    * Création du select des groupes d'utilisateurs
    * @param (String) action : "new" -> charge les classes qui ne sont pas celles par défaut
    *                          "basic" -> charge les classes par défaut
    */
function peuplerSelectClasses (action: string): void {
  const classes = document.getElementById('classes') as HTMLSelectElement
  if (classes !== null) {
    classes.classList.remove('hidden')
    let message = ''
    if (action === 'new') {
      message = 'Import des groupes '
    } else if (action === 'fromMemory') {
      message = 'Récupération des groupes en mémoire '
    }
    const x = classes
    let option; let nomClasse
    const opts = x.getElementsByTagName('option')
    // on vide le select
    while (opts[0] !== null && typeof opts[0] === 'object') {
      x.removeChild(opts[0])
    }
    const opt = document.createElement('option')
    opt.value = '0'
    opt.text = 'Sélectionner la classe pour attribuer les noms'
    x.add(opt)
    // on remplit avec les noms de classes
    if (groupsList !== undefined) {
      for (nomClasse in groupsList) {
        if ((action === 'new' || action === 'fromMemory') || (action === 'basic' && nomClasse !== 'uploaded')) {
          option = document.createElement('option')
          option.text = nomClasse
          option.value = nomClasse
          x.add(option)
          message += '<li>' + nomClasse + '</li>'
        }
      }
    }
    // on prévient que l'opération est terminée.
    if (action === 'new') {
      message += '</ul>'
      const listeEleves = document.getElementById('listeeleves')
      if (listeEleves !== null) listeEleves.innerHTML = message
      // utils.afficheAccueil(false);
    }
  }
}
/*
 * charge le fichier donné en paramètre du champ input (event)
 */
function openFile (event: Event): void {
  // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
  if (event.target !== null) {
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        const result = Group.import(reader.result)
        if (result.none !== undefined) {
          groupsList = result
          peuplerSelectClasses('new')
          if (storage.isAvailable()) {
            storage.set('QCMCamGroups', reader.result)
          }
        }
        if (groupsList.uploaded !== undefined) {
          majBornes(groupsList.uploaded.size)
          generateRange()
        }
      }
    }
    if (input.files !== null) {
      const file = input.files[0]
      reader.readAsText(file)
    }
  }
}
