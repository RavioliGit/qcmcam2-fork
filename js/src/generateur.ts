import utils from './services/utils.js'
import Group from './models/group.js'
import storage from './services/storage.js'
import { correspondances, generateMarker } from './services/marker.js'

let lettersColor = '#E0E0E0'
let groups: Group[]

getGroupFromStorageIfAny()
initializeForms()
addInteractionsToDom()

function getGroupFromStorageIfAny (): void {
  if (storage.isAvailable()) {
    const QCMCamGroups = storage.get('QCMCamGroups') as Group[]
    if (QCMCamGroups !== undefined) {
      groups = Group.remake(QCMCamGroups)
      populateClassesSelect('fromMemory')
    }
  }
}

/**
 * Populate the HTMLSelectElement 'classes' with the groups found in storage (fromMemory), uploaded (new) or default (basic)
 * @param action 'basic' | 'new' | 'fromMemory'
 */
function populateClassesSelect (action: string): void {
  let log = importationStartMessage(action)
  const classesSelectElement = document.getElementById('classes') as HTMLSelectElement
  if (classesSelectElement !== null) {
    emptyClassesSelectElement()
    addFirstOptionAsTitle(classesSelectElement)
    log += populateWithGroupsOptions(classesSelectElement, action)
    if (action === 'new') displayLog(log)
  }
}

function importationStartMessage (action: string): string {
  if (action === 'new') {
    return 'Import des groupes '
  } else if (action === 'fromMemory') {
    return 'Récupération des groupes en mémoire '
  } else {
    return ''
  }
}

function emptyClassesSelectElement (): void {
  const classesSelectElement = document.getElementById('classes') as HTMLSelectElement
  if (classesSelectElement !== null) {
    classesSelectElement.classList.remove('hidden')
    const classesOptionsElements = classesSelectElement.getElementsByTagName('option')
    while (classesOptionsElements[0] !== null && typeof classesOptionsElements[0] === 'object') {
      classesSelectElement.removeChild(classesOptionsElements[0])
    }
  }
}

function addFirstOptionAsTitle (classesSelectElement: HTMLSelectElement): void {
  const optionElement = document.createElement('option')
  optionElement.value = '0'
  optionElement.text = 'Sélectionner la classe pour attribuer les noms'
  classesSelectElement.add(optionElement)
}

function populateWithGroupsOptions (classesSelectElement: HTMLSelectElement, action: string): string {
  let log = ''
  if (groups !== undefined) {
    for (const group of groups) {
      if ((action === 'new' || action === 'fromMemory') || (action === 'basic' && group.name !== 'uploaded')) {
        const option = document.createElement('option')
        option.text = group.name
        option.value = group.name
        classesSelectElement.add(option)
        log += '<li>' + group.name + '</li>'
      }
    }
  }
  return log
}

function displayLog (log: string): void {
  const logDiv = document.getElementById('log')
  if (logDiv !== null) logDiv.innerHTML = log + '</ul>'
}

function initializeForms (): void {
  const withname = document.querySelector("[name='withname']") as HTMLInputElement
  if (withname !== null) withname.checked = true
  const markersInputElement = document.querySelector("[name='markers']") as HTMLInputElement
  if (markersInputElement !== null) markersInputElement.checked = true
  const markersperpage = document.querySelector("[name='markersperpage']") as HTMLInputElement
  if (markersperpage !== null) markersperpage.checked = true
  const eltColor: null | HTMLElement = utils.DOM.getById('colorsetter')
  if (eltColor !== null) { (eltColor as HTMLInputElement).value = lettersColor }
}

function addInteractionsToDom (): void {
  // buttons groups import
  const wnyes = utils.DOM.getById('wnyes')
  if (wnyes !== null) wnyes.oninput = () => { displayList() }
  const whno = utils.DOM.getById('wnno')
  if (whno !== null) whno.oninput = () => { displayList() }
  // buttons simple/range of markers
  const myes = utils.DOM.getById('myes')
  if (myes !== null) myes.oninput = () => { displaySelector() }
  const mno = utils.DOM.getById('mno')
  if (mno !== null) mno.oninput = () => { displaySelector() }
  // buttons simple/range of markers
  const mppyes = utils.DOM.getById('mppyes')
  if (mppyes !== null) mppyes.oninput = () => { setPrintFormat() }
  const mppno = utils.DOM.getById('mppno')
  if (mppno !== null) mppno.oninput = () => { setPrintFormat() }
  // color setter
  const colorsetter = utils.DOM.getById('colorsetter')
  if (colorsetter !== null) colorsetter.onchange = (evt) => { if (evt.target !== null) setLettersColor((evt.target as HTMLInputElement).value) }
  // input of simple marker ID
  const mid = utils.DOM.getById('mid')
  if (mid !== null) mid.oninput = () => { generateMarker(groups, lettersColor) }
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
}

function displayList (): void {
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

function displaySelector (): void {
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
      generateMarker(groups, lettersColor)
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

function setLettersColor (HTMLHexColor: string): void {
  lettersColor = HTMLHexColor
  if (utils.forms.getRadioValue('markers') === 'no') {
    generateRange()
  } else {
    generateMarker(groups, lettersColor)
  }
}

function generateRange (): void {
  if (utils.forms.getRadioValue('markers') !== 'no') {
    generateMarker(groups, lettersColor)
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
      if (NumberI >= min && NumberI <= max) { generateMarker(groups, lettersColor, NumberI, true) }
    }
  }
}

function openFile (event: Event): void {
  // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
  if (event.target !== null) {
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        const result = Group.import(reader.result)
        if (result[0].name !== '') {
          groups = result
          populateClassesSelect('new')
          if (storage.isAvailable()) {
            storage.set('QCMCamGroups', result)
          }
        }
        if (groups[0].name !== 'uploaded') {
          updateMinMax(groups[0].size)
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

function updateMinMax (max: number): void {
  (document.getElementById('minid') as HTMLInputElement).value = '1';
  (document.getElementById('mid') as HTMLInputElement).value = String(max);
  (document.getElementById('maxid') as HTMLInputElement).value = String(max)
}
