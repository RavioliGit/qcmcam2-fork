import utils from './services/utils.js'
import Group from './models/group.js'
import storage from './services/storage.js'
import { correspondances, generateMarker, changeMarkers } from './services/marker.js'

let lettersColor = '#E0E0E0'
let groups: Group[]
let markersIdType = 'p4'

if (storage.isAvailable()) {
  const result = await storage.db.get('store_settings', 'markertype')
  if (result !== undefined && markersIdType !== result.data) {
    markersIdType = result.data
    if (markersIdType === 'p4') document.getElementById('model0').checked = true
    else if (markersIdType === 'p3') document.getElementById('model1').checked = true
    else if (markersIdType === 'p4n') document.getElementById('model2').checked = true
    // on récupère le type de carte
    changeMarkers(result.data)
  } else {
    // on enregistre le type de carte
    setMarkersType(String(markersIdType))
  }
}

getGroupFromStorageIfAny()
initializeForms()
addInteractionsToDom()
checkURLIfPrintOneUser()

function setMarkersType (type: string): void {
  if (type === undefined) return
  if (type === '') return
  markersIdType = type
  changeMarkers(type)
  if (storage.isAvailable()) {
    storage.db.put('store_settings', 'markertype', type)
  }
}

function getGroupFromStorageIfAny (): void {
  if (storage.isAvailable()) {
    storage.db.get('store_data', 'QCMCamGroups')
      .then((item: { data: Group[] }) => {
        groups = Group.remake(item.data)
        populateGroupsSelect('fromMemory')
      })
      .catch(() => {
        console.log('Pas de groupes')
      })
  }
}
/**
 * Populate the HTMLSelectElement 'classes' with the groups found in storage (fromMemory), uploaded (new) or default (basic)
 * @param action 'basic' | 'new' | 'fromMemory'
 */
function populateGroupsSelect (action: string): void {
  let log = importationStartMessage(action)
  const classesSelectElement = document.getElementById('classes') as HTMLSelectElement
  if (classesSelectElement !== null) {
    emptyGroupsSelectElement()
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

function emptyGroupsSelectElement (): void {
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
  utils.DOM.addAction('wnyes', 'input', () => { displayList() })
  utils.DOM.addAction('wnno', 'input', () => { displayList() })
  // buttons simple/range of markers
  utils.DOM.addAction('myes', 'input', () => {
    utils.DOM.getById('mppyes')?.click()
    displaySelector()
  })
  utils.DOM.addAction('mno', 'input', () => { displaySelector() })
  // buttons size of markers
  utils.DOM.addAction('mppyes', 'input', () => {
    setPrintFormat()
  })
  utils.DOM.addAction('mppno', 'input', () => {
    utils.DOM.getById('mno')?.click()
    setPrintFormat()
  })
  // color setter
  const colorsetter = utils.DOM.getById('colorsetter')
  if (colorsetter !== null) colorsetter.onchange = (evt) => { if (evt.target !== null) setLettersColor((evt.target as HTMLInputElement).value) }
  // input of simple marker ID
  utils.DOM.addAction('mid', 'input', () => { generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid'))) })
  // inputs of range markers ID
  utils.DOM.addAction('minid', 'input', () => { generateRange() })
  utils.DOM.addAction('maxid', 'input', () => { generateRange() })
  // input file import
  const file = utils.DOM.getById('file')
  if (file !== null) file.onchange = (event) => { openFile(event) }
  // select group
  utils.DOM.addAction('classes', 'input', () => {
    if (utils.forms.getRadioValue('markers') === 'no') {
      generateRange()
    } else {
      generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid')))
    }
  })
  // change markersType
  utils.DOM.addAction('model0', 'click', () => { changeMarkers('p4'); setMarkersType('p4'); generateRange() })
  utils.DOM.addAction('model1', 'click', () => { changeMarkers('p3'); setMarkersType('p3'); generateRange() })
  utils.DOM.addAction('model2', 'click', () => { changeMarkers('p4n'); setMarkersType('p4n'); generateRange() })
}

function checkURLIfPrintOneUser (): void {
  const urlParams = new URL(window.location.toLocaleString()).searchParams
  const id = urlParams.get('id')
  const name = urlParams.get('name')
  if (id !== null && name !== null) {
    const instantGroup = new Group('instant')
    instantGroup.addStudent(name, '', Number(id))
    generateMarker([instantGroup], lettersColor, Number(id), false, true)
  } else {
    generateRange()
  }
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
      generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid')))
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
  generateRange()
}

function generateRange (): void {
  if (utils.forms.getRadioValue('markers') !== 'no') {
    generateMarker(groups, lettersColor, Number(utils.forms.getValue('mid')))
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
        const result = Group.import(reader.result, [])
        if (result[1]) {
          groups = result[0]
          populateGroupsSelect('new')
          if (storage.isAvailable()) {
            storage.db.put('store_data', { uid: 'QCMCamGroups', data: result })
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
