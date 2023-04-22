import affichage from './affichage.js'
import { storage } from './localstorage.js'
import Group from './groups.js'
import utils from './utils.js'
/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = [ 'start', 'markers', 'openusage', 'connect', 'newuser', 'qcm', 'groups' ]
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => { affichage.showTab('qm-' + i) }
    if (i === 'groups') {
      // check group list
      if (storage.storageAvailable() === true) {
        const groupsList = Group.import(window.localStorage.QCMCamGroups)
        if (groupsList.none !== undefined) {
          const dom = document.createElement('ul')
          for (const group in groupsList) {
            const li = document.createElement('li')
            li.innerHTML = group
            dom.appendChild(li)
          }
          const groupListDiv = document.getElementById('group-list')
          if (groupListDiv !== null) groupListDiv.appendChild(dom)
        }
      }
    }
  }
}
utils.DOM.affecteAction('newuserToCreate', 'click', () => { affichage.showTab('qm-newuser') })
