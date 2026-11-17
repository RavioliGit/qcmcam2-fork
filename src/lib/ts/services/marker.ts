import Group from '../models/group.js'
import utils from './utils.js'
import AR from '../../js/aruco.js'
import { t } from './i18n.js'

import { ARUCO_DICTIONARY_NAMES, generationSet, getArucoSet } from './arucoSet'

/**
 * Dictionnaire des cartes que l'appli génère : celui du jeu choisi dans les réglages, ou celui de
 * QCMCam si ce jeu n'est pas imprimable par l'appli (cf. generationSet). Lu à chaque appel : le
 * réglage peut changer sans recharger.
 */
function currentDictionary () {
  return new AR.Dictionary(ARUCO_DICTIONARY_NAMES[generationSet(getArucoSet())])
}

/** Nombre de cartes du jeu courant */
export function getDicLength (): number {
  return currentDictionary().codeList.length
}

export function generateMarker (groups: Group[], lettersColor: string, markerId: number | undefined = undefined, forceGroup: boolean = false): HTMLCanvasElement {
  emptyLog()
  markerId = formatMarkerId(markerId)
  const canvas = currentDictionary().generateCANVAS(markerId - 1, 720)
  if (markerId === 0) return canvas
  addLettersAndStudentsNames(canvas, markerId, lettersColor, groups, forceGroup)
  return canvas
}

function emptyLog (): void {
  const logDiv = document.getElementById('log')
  if (logDiv !== null) logDiv.innerHTML = ''
}

function formatMarkerId (markerId: number | undefined): number {
  const mid = document.getElementById('mid') as HTMLFormElement
  if (typeof markerId !== 'number') return 0
  if (markerId === undefined && mid !== null) markerId = Number(mid.value)
  const dicLength = getDicLength()
  if (Number(markerId) > dicLength || Number(markerId) <= 0) {
    alert(t('marker.invalidNumber', { max: dicLength }))
    return 0
  } else {
    return markerId
  }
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
    ctx.font = 'bold 42px sans-serif'
    ctx.fillText(lettres[i], canvas.width / 2, 80)
    if (i === positionIndice) {
      ctx.textAlign = 'end'
      ctx.fillText(String(markerId), 620, 80)
    }
    if (i === ((positionIndice + 1) % 4) && (group !== undefined)) {
      const user = group.getStudentById(markerId)
      if (user !== undefined) {
        const userName = ((user.firstname ?? '') + ' ' + (user.name ?? '')).trim().slice(0, 17)
        ctx.textAlign = 'end'
        ctx.font = 'bold 24px sans-serif'
        ctx.fillText(userName, 620, 80)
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
    return Group.getGroupById(Number(selectedOption), groups)
  }
}
