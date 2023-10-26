import display from './display.js'
import { storage } from './services/storage.js'
import utils from './services/utils.js'
import Group from './models/group.js'
import language from './services/language.js'
import QcmsList from './models/qcmsList.js'
import Qcm from './models/qcm.js'
import slider from './services/slider.js'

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
const qcms = new QcmsList()

if (storage.isAvailable()) {
  storage.db.get('store_data', 'QCMCamGroups')
    .then((item: { data: Group[] }) => {
      groups = Group.remake(item.data)
    })
    .catch(() => {
      console.log('Pas de groupes')
    })

  storage.db.get('store_data', 'QCMCamQcms')
    .then((item: { data: QcmsList }) => {
      qcms.list = QcmsList.remake(item.data)
    })
    .catch(() => {
      console.error('Pas de Qcms')
    })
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
    elem.onclick = () => {
      display.showTab('qm-' + i)
      document.querySelectorAll('.navbar-item').forEach(el => { el.classList.remove('is-active') }); elem.classList.add('is-active')
      if (i === 'groups') {
        // check group list
        display.showGroupList(groups)
      } else if (i === 'qcm') {
        display.showQCMList(qcms)
      } else if (i === 'openusage') {
        slider.checkUsageButtons()
        display.cameraInterface(slider.params())
      }
    }
  }
}
for (const modal of modals) {
  utils.DOM.addAction('btn-' + modal, 'click', () => { display.showModal('qm-' + modal) })
}
utils.DOM.addAction('newuserToCreate', 'click', () => { display.showTab('qm-newuser') })
utils.DOM.addAction('btn-open-start-qcm', 'click', () => { display.showQCMCamOptions(groups, qcms) })
utils.DOM.addAction('close-show', 'click', () => { display.hideQCMCamShow() })
const importQCMFile = document.getElementById('import-qcm-file')
if (importQCMFile !== null) importQCMFile.onchange = (event) => { openQCMFile(qcms, event) }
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
utils.DOM.addAction('btn-add-qcm', 'click', () => { const qcm = new Qcm('Titre', 'qcmcam2'); qcm.createQuestion('Question 1'); qcms.list.push([ qcm.id, qcm.name, qcm.questions[0] ]); display.showQCMQuestionsList(qcm.name, qcm, qcms) })
utils.DOM.addAction('btn-download-qcms', 'click', () => { qcms.export().then(blob => { utils.file.download(blob, 'qcmcam-liste-des-qcm.txt') }).catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-edit-qcm-name', 'click', display.QCMNameEdit)
utils.DOM.addAction('btn-validate-edit-qcm-name', 'click', () => { display.QCMValidateNameEdit(qcms) })
utils.DOM.addAction('btn-cancel-edit-qcm-name', 'click', display.QCMCancelNameEdit)
utils.DOM.addAction('btn-qcm-delete', 'click', () => { display.QCMDelete(qcms) })

utils.DOM.addAction('btn-add-group', 'click', () => { const group = new Group('Nom'); groups.push(group); display.showGroupStudentsList('Nom', groups) })
utils.DOM.addAction('btn-download-groups', 'click', () => { utils.file.download(new Blob([JSON.stringify(groups, null, 2)], { type: 'application/json' }), 'groupes.txt') })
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
utils.DOM.addAction('btn-tab-form', 'click', () => { display.showQuestionTab('form') })
utils.DOM.addAction('btn-tab-markdown', 'click', () => { display.showQuestionTab('markdown') })
utils.DOM.addAction('btn-question-edit-validate', 'click', () => { display.saveModalQuestion() })

function openFileGroups (event: Event): void {
  // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
  if (event.target !== null) {
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        const result = Group.import(reader.result)
        if (result[0].name !== '' && groups.length > 1) {
          if (confirm('Ok pour ajouter les groupes\nAnnuler pour remplacer les groupes.')) {
            // todo : faire des catégories
            const groupsNames = []
            for (const group of groups) {
              groupsNames.push(group.name)
            }
            for (const group of result) {
              while (groupsNames.includes(group.name)) {
                const newName = group.name + '_1'
                for (const aStudent of group.students) {
                  if (aStudent.groups.includes(group.name)) {
                    for (const [ index, value ] of aStudent.groups.entries()) {
                      if (value === group.name) aStudent.groups[index] = newName
                    }
                  }
                }
                group.name = newName
              }
              groups.push(group)
            }
          } else {
            groups = result
          }
          display.showGroupList(groups)
          if (storage.isAvailable()) {
            storage.db.put('store_data', { uid: 'QCMCamGroups', data: groups })
              .then(() => { console.log('Maj des groupes') })
              .catch(() => { console.error('Erreur d\'enregistrement des groupes') })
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
function openQCMFile (qcms: QcmsList, event: Event): void {
  if (event.target !== null) {
    const importModalFoot = document.querySelector('#qcm-import-qcm .has-text-danger')
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        if (input.files !== null) {
          const qcm = qcms.importQcm(reader.result, input.files[0].name)
          if (qcm !== undefined) {
            display.showQCMList(qcms)
            display.showQCMQuestionsList(qcm.name, qcm, qcms)
            qcms.save()
            utils.DOM.removeClass('qm-import-qcm', 'is-active')
          } else if (importModalFoot !== null) {
            (importModalFoot as HTMLElement).innerText = 'Erreur de format de fichier'
          }
        }
      }
    }
    reader.onerror = function () {
      if (importModalFoot !== null) {
        (importModalFoot as HTMLElement).innerText = 'Erreur de chargement'
      }
      return false
    }
    if (input.files !== null) {
      const file = input.files[0]
      reader.readAsText(file)
    }
  }
}
