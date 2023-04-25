import Group from '../models/group.js'
import utils from './utils.js'

export const markerOptions = [
  [ 0, 0, 1, 0 ],
  [ 0, 0, 1, 1 ],
  [ 1, 1, 1, 0 ],
  [ 1, 0, 1, 1 ]
]

export function generateMarker (groups: Group[], lettersColor: string, markerId: number | undefined = undefined, pageBreak = false, forceGroup: boolean = false): boolean {
  emptyLog()
  markerId = formatMarkerId(markerId)
  if (markerId === 0) return false
  const canvas = makeMarker(markerId)
  addLettersAndStudentsNames(canvas, markerId, lettersColor, groups, forceGroup)
  appendPNG(canvas, pageBreak)
  return true
}

function emptyLog (): void {
  const logDiv = document.getElementById('log')
  if (logDiv !== null) logDiv.innerHTML = ''
}

function formatMarkerId (markerId: number | undefined): number {
  const mid = document.getElementById('mid') as HTMLFormElement
  if (typeof markerId !== 'number') return 0
  if (markerId === undefined && mid !== null) markerId = Number(mid.value)
  if (Number(markerId) > 90 || Number(markerId) <= 0) {
    alert('Numéro non valide, il faut un nombre entre 1 et 90')
    return 0
  } else {
    return markerId
  }
}

/**
 *
 * @param {Integer} markerId Id of the marker
 * @param {Integer} width width in px of the marker
 * @param {Integer} height height in px of the marker
 * @returns
 */
function makeMarker (markerId: number): HTMLCanvasElement {
  markerId = correspondances[markerId]
  const width = 600
  const height = 600
  const canvas = document.createElement('canvas')
  canvas.dataset.pad = '80'
  canvas.height = height + Number(canvas.dataset.pad) * 2
  canvas.width = width + Number(canvas.dataset.pad) * 2
  const val = padDigits(Number(markerId).toString(4), 4)
  const search = /(\d)(\d)(\d)(\d)/.exec(val)
  let rows: string[] | undefined
  if (search !== null) rows = search.slice(1, 5)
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
    for (let h = 0; h < 6; h++) {
      for (let w = 0; w < 6; w++) {
        ctx.beginPath()
        if (w === 0 || h === 0 || h === 5 || w === 5) {
          ctx.fillStyle = 'black'
          ctx.strokeStyle = 'black'
        } else if (markerOptions[Number(rows[h - 1])][w - 1] === 0) {
          ctx.fillStyle = 'black'
          ctx.strokeStyle = 'black'
        } else {
          ctx.fillStyle = 'white'
          ctx.strokeStyle = 'white'
        }
        ctx.rect(w * sw + Number(canvas.dataset.pad), h * sh + Number(canvas.dataset.pad), sw, sh)
        ctx.stroke()
        ctx.fill()
      }
    }
  }
  return canvas
}

function padDigits (number: string, digits: number): string {
  return Array(Math.max(digits - String(number).length + 1, 0)).join('0') + number
}

function addLettersAndStudentsNames (canvas: HTMLCanvasElement, markerId: number, lettersColor: string, groups: Group[], forceGroup: boolean = false): void {
  let group: Group | undefined
  if (forceGroup) group = groups[0]
  else group = getSelectedGroup(groups)
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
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
      ctx.fillText(String(markerId), 670, 65)
    }
    if (i === ((positionIndice + 1) % 4) && (group !== undefined)) {
      const user = group.getStudentById(markerId)
      if (user !== undefined) {
        const userName = user.name.slice(0, 20)
        ctx.textAlign = 'end'
        ctx.font = 'bold 20px sans-serif'
        ctx.fillText(userName, 670, 65)
      }
    }
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate(Math.PI / 2)
    ctx.translate(-canvas.width / 2, -canvas.height / 2)
  }
  ctx.restore()
}

function getSelectedGroup (groups: Group[]): Group | undefined {
  const selectedOption = utils.forms.getValue('classes')
  if (selectedOption !== null && selectedOption !== undefined && selectedOption !== '0') {
    return Group.getGroupByName(selectedOption, groups)
  }
}

function appendPNG (canvas: HTMLCanvasElement, pageBreak: boolean): void {
  const img = document.createElement('IMG') as HTMLImageElement
  img.src = canvas.toDataURL('image/png')
  const pngContainer = document.getElementById('png-container')
  if (pngContainer !== null) {
    if (pageBreak) {
      pngContainer.appendChild(img)
      pngContainer.innerHTML += '<DIV STYLE="page-break-before:always"></DIV>'
    } else {
      while (pngContainer.firstChild !== null) {
        pngContainer.removeChild(pngContainer.firstChild)
      }
      pngContainer.appendChild(img)
    }
  }
}

/**
 * List of id generated by markerOptions minimizing the ink required for printing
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

/**
 * inversion of p4 correspondances
 * @returns correspondances
 */
function getCorrespondances (): Record<number, number> {
  const correspondances: Record<number, number> = {}
  for (const i in p4) {
    correspondances[p4[i]] = Number(i)
  }
  return correspondances
}

export const correspondances = getCorrespondances()
