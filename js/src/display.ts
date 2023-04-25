import utils from './services/utils.js'
import language from './services/language.js'
import type Student from './models/student.js'
import Group from './models/group.js'

const display = {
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
        button.onclick = () => { display.showGroupStudentsList(group.name, groups) }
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
          const divContainerStudent = utils.DOM.create('div', { class: 'columns student p-1' })
          const header = utils.DOM.create('header', { class: 'column', text: student.name })
          divContainerStudent.appendChild(header)
          const divMarker = utils.DOM.create('div', { class: 'column is-one-quarter', text: 'n° marker : ' })
          const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) })
          divMarker.appendChild(spanNumeroMarker)
          divContainerStudent.appendChild(divMarker)
          const divGroup = utils.DOM.create('div', { class: 'column is-one-quarter', text: 'groupes : ' + student.groups.join(', ') })
          divContainerStudent.appendChild(divGroup)
          const buttonPrintMarker = utils.DOM.create('button', { class: 'button' })
          const iPrint = utils.DOM.create('i', { class: 'ri-printer-line' })
          buttonPrintMarker.appendChild(iPrint)
          buttonPrintMarker.appendChild(document.createTextNode(' Marqueur'))
          buttonPrintMarker.onclick = () => {
            const fenetre = window.open('generator.html?id=' + String(student.markerId) + '&name=' + student.name)
            if (fenetre !== null) fenetre.onclose = () => { return false }
          }
          divContainerStudent.appendChild(buttonPrintMarker)
          const button = utils.DOM.create('button', { class: 'button' })
          const i = utils.DOM.create('i', { class: 'ri-edit-line' })
          button.appendChild(i)
          button.appendChild(document.createTextNode(' Éditer'))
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
          const buttonRemove = utils.DOM.create('button', { class: 'button', value: String(student.markerId) })
          const i2 = utils.DOM.create('i', { class: 'ri-user-unfollow-line' })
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
    utils.DOM.text('cameras-list', language.dictionary.messages.connexionestablished)
    utils.DOM.removeClass('qrious', 'montre')
    utils.DOM.addClass('qrious', 'cache')
    // on enlève le cache gris des question si présent
    // diaporama.toggleCacheQuestions(true)
  },
  showQRCode: function (peerId: string): void {
    // do nothing now
  }
}

export { display as default }
