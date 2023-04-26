import display from './display.js'
import storage from './services/storage.js'
import utils from './services/utils.js'
import Group from './models/group.js'
import language from './services/language.js'
import Qcm from './models/qcm.js'

/* TODO :
  [] gérer les boutons d'édition d'un participant
  [] gérer les boutons de gestion de groupes
  [] gérer les boutons de gestion de QCM
  [] ajout manuel d'un participant
  [] suppression d'un groupe
  [] permettre d'ajouter des QCM
  [] réfléchir à l'utilité du bouton save (on peut enregistrer automatiquement)
  [] permettre de télécharger en un seul fichier QCMs et Utilisateurs
  ...
*/

language.getNavigatorLanguage()

let groups: Group[] = []
let qcms: Qcm[] = []
let latestSelectedGroup: Group
let latestSelectedQCM: Qcm

const QCMCamGroups = storage.get('QCMCamGroups') as Group[]
if (QCMCamGroups !== undefined) {
  groups = Group.remake(QCMCamGroups)
}
const QCMCamQcms = storage.get('QCMCamQcms') as Qcm[]
if (QCMCamQcms !== undefined) {
  qcms = Qcm.remake(QCMCamQcms)
}
/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = [ 'start', 'markers', 'openusage', 'qcm', 'groups' ]
const modals = [ 'import-groups', 'connect', 'newuser', 'import-qcm' ]
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => { display.showTab('qm-' + i) }
    if (i === 'groups') {
      // check group list
      display.showGroupList(groups)
    } else if (i === 'qcm') {
      display.showQCMList(qcms)
    }
  }
}
utils.DOM.addAction('newuserToCreate', 'click', () => { display.showTab('qm-newuser') })
const importQCMFile = document.getElementById('import-qcm-file')
if (importQCMFile !== null) importQCMFile.onchange = (event) => { openFileQCM(event) }
const importGroupFile = document.getElementById('import-groups-file')
if (importGroupFile !== null) importGroupFile.onchange = (event) => { openFileGroups(event) }
for (const modal of modals) {
  utils.DOM.addAction('btn-' + modal, 'click', () => { display.showModal('qm-' + modal) })
}
const closeModalButtons = document.querySelectorAll<HTMLElement>('.closebutton')
for (const closeModalButton of closeModalButtons) {
  closeModalButton.onclick = () => { if (closeModalButton.dataset.modal !== undefined) display.hideModal(closeModalButton.dataset.modal) }
}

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
            qcms.push(result)
            display.showQCMList(qcms)
            if (storage.isAvailable()) {
              storage.set('QCMCamQcms', qcms)
            }
          }
        }
      }
      display.hideModal('qm-import-qcm')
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
      display.hideModal('qm-import-groups')
    }
    if (input.files !== null) {
      const file = input.files[0]
      reader.readAsText(file)
    }
  }
}
