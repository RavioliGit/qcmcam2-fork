import affichage from './affichage.js'
import storage from './services/storage.js'
import utils from './services/utils.js'
import Group from './models/group.js'
import type Student from './models/student.js'

let groups: Group[] = []

const QCMCamGroups = storage.get('QCMCamGroups') as Group[]
if (QCMCamGroups !== undefined) {
  groups = Group.remake(QCMCamGroups)
}
/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = [ 'start', 'markers', 'openusage', 'connect', 'newuser', 'qcm', 'groups', 'import-groups' ]

for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => { affichage.showTab('qm-' + i) }
    if (i === 'groups') {
      // check group list
      if (groups.length > 0) {
        const dom = utils.DOM.getById('groups-list')
        if (dom !== null) dom.innerHTML = ''
        for (const group of groups) {
          const button = document.createElement('button')
          button.className = 'w3-sand w3-border pointer w3-hover-green'
          button.innerHTML = group.name
          button.dataset.id = group.name
          button.onclick = () => { showGroupStudentsList(group.name) }
          if (dom !== null) dom.appendChild(button)
        }
      }
    }
  }
}
utils.DOM.affecteAction('newuserToCreate', 'click', () => { affichage.showTab('qm-newuser') })

function showGroupStudentsList (id: string): void {
  if (id !== undefined) {
    const dom = utils.DOM.getById('students-list')
    let students: Student[] = []
    const group = Group.getGroupByName(id, groups)
    if (group !== undefined) {
      students = group.students
      if (dom !== null) dom.innerHTML = ''
    }
    for (const student of students) {
      const divContainerStudent = document.createElement('div')
      divContainerStudent.className = 'w3-bar student w3-animate-zoom w3-padding'
      const header = document.createElement('header')
      header.className = 'w3-light-grey w3-quarter w3-bar-item'
      header.innerText = student.name
      divContainerStudent.appendChild(header)
      const divMarker = document.createElement('div')
      divMarker.className = 'w3-bar-item w3-quarter'
      divMarker.innerHTML = 'n° marker : ' + String(student.markerId)
      divContainerStudent.appendChild(divMarker)
      const divGroup = document.createElement('div')
      divGroup.className = 'w3-bar-item w3-quarter'
      divGroup.innerHTML = 'groupes : ' + student.groups.join(', ')
      divContainerStudent.appendChild(divGroup)
      const button = document.createElement('button')
      button.className = 'w3-button w3-block w3-dark-grey w3-bar-item w3-quarter'
      const i = document.createElement('i')
      i.className = 'ri-edit-line'
      button.appendChild(i)
      button.innerHTML += ' Éditer'
      divContainerStudent.appendChild(button)
      if (dom !== null) {
        dom.appendChild(divContainerStudent)
      }
    }
  }
}
