import display from './display.js'
import { storage } from './services/storage.js'
import utils from './services/utils.js'
import Group from './models/group.js'
import language from './services/language.js'
import Qcm from './models/qcm.js'

/* TODO :
  [] gérer les boutons d'édition d'un participant
  [] gérer les boutons de gestion de groupes
  [] gérer les boutons de gestion de QCM
  [] ajout manuel d'un participant
  [] suppression d'un QCM
  [] suppression d'un groupe
  [] permettre d'ajouter des QCM manuellement
  [] réfléchir à l'utilité du bouton save (on peut enregistrer automatiquement)
  [] permettre de télécharger en un seul fichier QCMs et Utilisateurs
  [] permettre de faire des catégories dans le menu des QCM
  [x] Intégrer Katex
  ...
*/

language.getNavigatorLanguage()

let groups: Group[] = []
let qcms: string[][] = []

const QCMCamGroups = storage.get('QCMCamGroups') as Group[]
if (QCMCamGroups !== undefined) {
  groups = Group.remake(QCMCamGroups)
}
{
  const loadedQCM = storage.get('QCMCamQcms') as string[][]
  if (loadedQCM !== undefined) qcms = loadedQCM
}

window.onresize = () => { display.setQuestionFontSize(); display.setQCMQuestionFontSize() }

/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = [ 'start', 'markers', 'openusage', 'qcm', 'groups' ]
const modals = [ 'import-groups', 'connect', 'newuser', 'import-qcm' ]
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => { display.showTab('qm-' + i); document.querySelectorAll('.navbar-item').forEach(el => { el.classList.remove('is-active') }); elem.classList.add('is-active') }
    if (i === 'groups') {
      // check group list
      display.showGroupList(groups)
    } else if (i === 'qcm') {
      display.showQCMList(qcms)
    }
  }
}
for (const modal of modals) {
  utils.DOM.addAction('btn-' + modal, 'click', () => { display.showModal('qm-' + modal) })
}
utils.DOM.addAction('newuserToCreate', 'click', () => { display.showTab('qm-newuser') })
utils.DOM.addAction('btn-open-start-qcm', 'click', () => { display.showQCMCamOptions(groups, qcms) })
utils.DOM.addAction('close-show', 'click', () => { display.hideQCMCamOptions() })
const importQCMFile = document.getElementById('import-qcm-file')
if (importQCMFile !== null) importQCMFile.onchange = (event) => { openFileQCM(event) }
const switchShowCorrectAnswers = utils.DOM.getById('switchShowCorrectAnswers') as HTMLInputElement
if (switchShowCorrectAnswers !== null) {
  switchShowCorrectAnswers.checked = false
  switchShowCorrectAnswers.onclick = () => { utils.DOM.toggleClass('questions-list', 'showCorrectAnswers') }
}
const switchIsQCMColored = utils.DOM.getById('switchIsQCMColored') as HTMLInputElement
if (switchIsQCMColored !== null) {
  switchIsQCMColored.onclick = () => {
    if (switchIsQCMColored.checked) document.querySelectorAll('.question').forEach(element => { element.classList.add('colored') })
    else document.querySelectorAll('.question').forEach(element => { element.classList.remove('colored') })
  }
}
utils.DOM.addAction('btn-edit-qcm-name', 'click', display.QCMNameEdit)

utils.DOM.addAction('btn-validate-edit-qcm-name', 'click', display.QCMValidateNameEdit)
utils.DOM.addAction('btn-cancel-edit-qcm-name', 'click', display.QCMCancelNameEdit)

const importGroupFile = document.getElementById('import-groups-file')
if (importGroupFile !== null) importGroupFile.onchange = (event) => { openFileGroups(event) }

const closeModalElements = document.querySelectorAll<HTMLElement>('.closebutton, .modal-background')
for (const $close of closeModalElements) {
  const $target = $close.closest('.modal')
  if ($target !== null) $close.onclick = () => { display.hideModal($target) }
}

utils.DOM.addAction('btn-start-qcm', 'click', () => { display.startQCM(groups) })
utils.DOM.addAction('btn-slide-next', 'click', () => { display.nextQuestion() })
utils.DOM.addAction('btn-slide-goodAnswer', 'click', () => { display.showGoodAnswer() })

function openFileQCM (event: Event): void {
  // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
  if (event.target !== null) {
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        if (input.files !== null) {
          const result = Qcm.import(reader.result, input.files[0].name)
          if (result !== undefined) {
            result.save()
            qcms.push([ result.id, result.name ])
            display.showQCMList(qcms)
            display.showQCMQuestionsList(result.name, result)
            if (storage.isAvailable()) {
              storage.set('QCMCamQcms', qcms)
            }
          }
        }
      }
      display.hideModal(document.getElementById('qm-import-qcm') as Element)
    }
    if (input.files !== null) {
      const file = input.files[0]
      reader.readAsText(file)
    }
  }
}
function openFileGroups (event: Event): void {
  // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
  if (event.target !== null) {
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        const result = Group.import(reader.result)
        if (result[0].name !== '') {
          groups = result
          if (confirm('Voulez-vous ajouter les groupes ou remplacer l\'existant ?')) {
            // todo : renommer les noms en double
            // todo : faire des catégories
            groups = groups.concat(result)
          } else {
            groups = result
          }
          display.showGroupList(groups)
          if (storage.isAvailable()) {
            storage.set('QCMCamGroups', result)
          }
        }
      }
      display.hideModal(document.getElementById('qm-import-groups') as Element)
    }
    if (input.files !== null) {
      const file = input.files[0]
      reader.readAsText(file)
    }
  }
}
