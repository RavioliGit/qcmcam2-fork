import utils from './services/utils.js'
import language from './services/language.js'
import type Student from './models/student.js'
import Group from './models/group.js'

const affichage = {
  showTab: function (id: string) {
    if (id === undefined) return
    // hide all tabs
    document.querySelectorAll('.tab').forEach(el => {
      el.classList.add('is-hidden')
    })
    const elem = document.getElementById(id)
    if (elem !== null)elem.classList.remove('is-hidden')
  },
  showModal: function (id: string) {
    utils.DOM.addClass(id, 'is-active')
  },
  hideModal: function (id: string) {
    utils.DOM.removeClass(id, 'is-active')
  },
  showGroupList (groups: Group[]): void {
    if (groups.length > 0) {
      const dom = utils.DOM.getById('groups-list')
      if (dom !== null) dom.innerHTML = ''
      for (const group of groups) {
        const button = document.createElement('button')
        button.className = 'button pointer'
        button.innerHTML = group.name
        button.dataset.id = group.name
        button.onclick = () => { affichage.showGroupStudentsList(group.name, groups) }
        if (dom !== null) dom.appendChild(button)
      }
    }
  },
  showGroupStudentsList (id: string, groups: Group[]): void {
    if (id !== undefined) {
      const dom = utils.DOM.getById('students-list')
      let students: Student[] = []
      const group = Group.getGroupByName(id, groups)
      if (group !== undefined) {
        students = group.students
        if (dom !== null) {
          dom.innerHTML = ''
          const groupNameH4 = document.createElement('h4')
          groupNameH4.className = 'title has-background-grey-lighter p-3'
          groupNameH4.innerText = 'Groupe "' + group.name + '"'
          dom.appendChild(groupNameH4)
        }
        for (let studentId: number = 0, len = students.length; studentId < len; studentId++) {
          const student = students[studentId]
          const divContainerStudent = document.createElement('div')
          divContainerStudent.className = 'columns student p-1'
          const header = document.createElement('header')
          header.className = 'column'
          header.innerText = student.name
          divContainerStudent.appendChild(header)
          const divMarker = document.createElement('div')
          divMarker.className = 'column is-one-quarter'
          divMarker.innerHTML = 'n° marker : '
          const spanNumeroMarker = document.createElement('span')
          spanNumeroMarker.innerHTML = String(student.markerId)
          divMarker.appendChild(spanNumeroMarker)
          divContainerStudent.appendChild(divMarker)
          const divGroup = document.createElement('div')
          divGroup.className = 'column is-one-quarter'
          divGroup.innerHTML = 'groupes : ' + student.groups.join(', ')
          divContainerStudent.appendChild(divGroup)
          const button = document.createElement('button')
          button.className = 'button'
          const i = document.createElement('i')
          i.className = 'ri-edit-line'
          button.appendChild(i)
          button.innerHTML += ' Éditer'
          button.onclick = () => {
            if (header.contentEditable === 'true') {
              header.contentEditable = 'false'
              spanNumeroMarker.contentEditable = 'false'
              header.classList.remove('has-background-link-light')
              spanNumeroMarker.classList.remove('has-background-link-light')
              // todo : tester si le marker n'est pas déjà pris !
              if (header.innerText !== '') student.name = header.innerText
              if (spanNumeroMarker.innerText !== '') student.markerId = Number(spanNumeroMarker.innerText)
            } else {
              header.contentEditable = 'true'
              spanNumeroMarker.contentEditable = 'true'
              header.classList.add('has-background-link-light')
              spanNumeroMarker.classList.add('has-background-link-light')
            }
          }
          divContainerStudent.appendChild(button)
          const buttonRemove = document.createElement('button')
          buttonRemove.className = 'button'
          buttonRemove.value = String(student.markerId)
          const i2 = document.createElement('i')
          i2.className = 'ri-user-unfollow-line'
          buttonRemove.appendChild(i2)
          buttonRemove.innerHTML += ' Supprimer'
          buttonRemove.onclick = () => {
            student.removeFromGroup(group.name)
            group.removeStudent(studentId)
            this.showGroupStudentsList(id, groups)
          }
          divContainerStudent.appendChild(buttonRemove)
          if (dom !== null) {
            dom.appendChild(divContainerStudent)
          }
        }
      }
    }
  },
  peerConnected: function () {
    utils.DOM.addClass('btnportable', 'is-hidden')
    utils.DOM.removeClass('btnstopportable', 'is-hidden')
  },
  connectedMessage: function () {
    utils.DOM.html('cameras-list', language.dictionary.messages.connexionestablished)
    utils.DOM.removeClass('qrious', 'montre')
    utils.DOM.addClass('qrious', 'cache')
    // on enlève le cache gris des question si présent
    // diaporama.toggleCacheQuestions(true)
  },
  showQRCode: function (peerId: string): void {
    // do nothing now
  }
}

export { affichage as default }
