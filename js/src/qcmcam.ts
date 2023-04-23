import affichage from './affichage.js'
import { storage } from './storage.service.js'
import Group from './groups.js'
import utils from './utils.js'
/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = [ 'start', 'markers', 'openusage', 'connect', 'newuser', 'qcm', 'groups' ]
let groupsList: Record<string, Group> = {}
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => { affichage.showTab('qm-' + i) }
    if (i === 'groups') {
      // check group list
      if (storage.isAvailable()) {
        groupsList = Group.import(window.localStorage.QCMCamGroups)
        if (groupsList.none === undefined) {
          const groupListDiv = document.getElementById('group-list')
          if (groupListDiv !== null) groupListDiv.innerHTML = ''
          for (const group in groupsList) {
            const div = document.createElement('div')
            div.className = 'w3-panel w3-round w3-sand w3-border pointer'
            div.innerHTML = group
            if (groupListDiv !== null) groupListDiv.appendChild(div)
          }
        }
      }
    }
  }
}
utils.DOM.affecteAction('newuserToCreate', 'click', () => { affichage.showTab('qm-newuser') })
utils.DOM.affecteAction('group-list', 'click', (evt)=>{})
