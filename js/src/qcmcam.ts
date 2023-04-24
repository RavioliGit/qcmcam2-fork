import affichage from './affichage.js'
import storage from './services/storage.js'
import utils from './services/utils.js'
import Group from './models/group.js'
import language from './services/language.js'

let lang: string = ''
if (navigator.language !== undefined) lang = navigator.language
else lang = 'fr'
lang = lang.substring(0, 2)
language.setLanguage(lang)

let groups: Group[] = []

const QCMCamGroups = storage.get('QCMCamGroups') as Group[]
if (QCMCamGroups !== undefined) {
  groups = Group.remake(QCMCamGroups)
}
/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = [ 'start', 'markers', 'openusage', 'qcm', 'groups' ]
const modals = [ 'import-groups', 'connect', 'newuser' ]
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => { affichage.showTab('qm-' + i) }
    if (i === 'groups') {
      // check group list
      affichage.showGroupList(groups)
    }
  }
}
utils.DOM.addAction('newuserToCreate', 'click', () => { affichage.showTab('qm-newuser') })
for (const modal of modals) {
  utils.DOM.addAction('btn-' + modal, 'click', () => { affichage.showModal('qm-' + modal) })
}
const closeModalButtons = document.querySelectorAll<HTMLElement>('.closebutton')
for (const closeModalButton of closeModalButtons) {
  closeModalButton.onclick = () => { if (closeModalButton.dataset.modal !== undefined) affichage.hideModal(closeModalButton.dataset.modal) }
}
