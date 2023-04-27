import utils from './services/utils.js'
// import language from './services/language.js'
import type Student from './models/student.js'
import Group from './models/group.js'
import Qcm from './models/qcm.js'
import { storageSession } from './services/storage.js'

const display = {
  showTab: function (id: string) {
    if (id === undefined) return
    // hide all tabs
    document.querySelectorAll('.tab').forEach(el => {
      el.classList.add('is-hidden')
    })
    const elem = document.getElementById(id)
    if (elem !== null) elem.classList.remove('is-hidden')
  },
  showModal: function (id: string) {
    utils.DOM.addClass(id, 'is-active')
  },
  hideModal: function (domEl: Element) {
    domEl.classList.remove('is-active')
  },
  showGroupList (groups: Group[]): void {
    if (groups.length > 0) {
      const dom = utils.DOM.getById('groups-list')
      if (dom !== null) dom.innerHTML = ''
      for (const group of groups) {
        const li = utils.DOM.create('li')
        const anchor = utils.DOM.create('a', { text: group.name })
        anchor.dataset.id = group.name
        anchor.onclick = () => {
          storageSession.set('latestSelectedGroup', group.name)
          display.showGroupStudentsList(group.name, groups)
          this.unActiveGroupList()
          anchor.classList.add('is-active')
        }
        li.appendChild(anchor)
        if (dom !== null) dom.appendChild(li)
      }
    }
  },
  unActiveGroupList () {
    document.querySelectorAll('#groups-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active') })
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
          const header = utils.DOM.create('header', { class: 'column is-5', text: student.name })
          divContainerStudent.appendChild(header)
          const divMarker = utils.DOM.create('div', { class: 'column is-2', text: 'n° marker : ' })
          const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) })
          divMarker.appendChild(spanNumeroMarker)
          divContainerStudent.appendChild(divMarker)
          const divGroup = utils.DOM.create('div', { class: 'column is-2', text: 'groupes : ' + student.groups.join(', ') })
          divContainerStudent.appendChild(divGroup)
          const divContainerActions = utils.DOM.create('div', { class: 'column' })
          const divDropDownActions = utils.DOM.create('div', { class: 'dropdown' })
          divContainerActions.appendChild(divDropDownActions)
          const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' })
          divDropDownActions.appendChild(divDropDownTrigger)
          const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' })
          buttonDropDownTrigger.setAttribute('aria-haspopup', 'true')
          buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu')
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: 'Actions' }))
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })))
          buttonDropDownTrigger.onclick = () => { divDropDownActions.classList.toggle('is-active') }
          divDropDownTrigger.appendChild(buttonDropDownTrigger)
          const divDropDownMenu = utils.DOM.create('div', { class: 'dropdown-menu', id: 'userEdit-' + String(student.markerId) })
          divDropDownMenu.setAttribute('role', 'menu')
          divDropDownActions.appendChild(divDropDownMenu)
          const divDropDownContent = utils.DOM.create('div', { class: 'dropdown-content' })
          divDropDownMenu.appendChild(divDropDownContent)
          const buttonPrintMarker = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const iPrint = utils.DOM.create('i', { class: 'ri-printer-line' })
          buttonPrintMarker.appendChild(iPrint)
          buttonPrintMarker.appendChild(document.createTextNode(' Marqueur'))
          buttonPrintMarker.onclick = () => {
            divDropDownActions.classList.toggle('is-active')
            const fenetre = window.open('generator.html?id=' + String(student.markerId) + '&name=' + student.name)
            if (fenetre !== null) fenetre.onclose = () => { return false }
          }
          divDropDownContent.appendChild(buttonPrintMarker)
          const buttonEdit = utils.DOM.create('a', { class: 'dropdown-item' })
          const i = utils.DOM.create('i', { class: 'ri-edit-line' })
          buttonEdit.appendChild(i)
          buttonEdit.appendChild(document.createTextNode(' Éditer'))
          buttonEdit.onclick = () => {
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
          divDropDownContent.appendChild(buttonEdit)
          const buttonRemove = utils.DOM.create('a', { class: 'dropdown-item' })
          const i2 = utils.DOM.create('i', { class: 'ri-user-unfollow-line' })
          buttonRemove.appendChild(i2)
          buttonRemove.appendChild(document.createTextNode(' Supprimer'))
          buttonRemove.onclick = () => {
            student.removeFromGroup(group.name)
            group.removeStudent(studentId)
            this.showGroupStudentsList(id, groups)
          }
          divDropDownContent.appendChild(buttonRemove)
          divContainerStudent.appendChild(divContainerActions)
          if (dom !== null) {
            dom.appendChild(divContainerStudent)
          }
        }
      }
    }
  },
  showQCMList (qcms: Qcm[]): void {
    if (qcms.length > 0) {
      const dom = utils.DOM.getById('qcm-list')
      if (dom !== null) dom.innerHTML = ''
      for (const qcm of qcms) {
        const li = utils.DOM.create('li')
        const anchor = utils.DOM.create('a', { text: qcm.name })
        anchor.dataset.id = qcm.id
        anchor.onclick = () => {
          storageSession.set('latestSelectedQCM', qcm.id)
          display.showQCMQuestionsList(qcm.name, Qcm.getById(qcms, qcm.id))
          this.unActiveQCMList(); anchor.classList.add('is-active')
        }
        li.appendChild(anchor)
        if (dom !== null) dom.appendChild(li)
      }
    }
  },
  unActiveQCMList () {
    document.querySelectorAll('#qcm-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active') })
  },
  showQCMQuestionsList (name: string, qcm: Qcm | undefined): void {
    const dom = utils.DOM.getById('questions-list')
    if (dom !== null) {
      dom.innerHTML = ''
      const groupNameH4 = document.createElement('h4')
      groupNameH4.className = 'title has-background-grey-lighter p-3'
      groupNameH4.innerText = 'QCM "' + name + '"'
      dom.appendChild(groupNameH4)
      if (qcm !== undefined) dom.appendChild(qcm.getHTML())
      else dom.appendChild(document.createTextNode('?! Questionnaire non trouvé !?'))
    }
    this.renderLatex('questions-list')
  },
  showQCMCamShow (groups: Group[], qcms: Qcm[]): void {
    console.log(groups, qcms)
    utils.DOM.removeClass('QCMCamShow', 'is-hidden')
    utils.DOM.addClass('qm-diaporama-selection', 'is-active')
    const latestSelectedGroup = storageSession.get('latestSelectedGroup')
    const latestSelectedQCM = storageSession.get('latestSelectedQCM')
    const selectGroup = utils.DOM.getById('select-group-choice')
    const selectQCM = utils.DOM.getById('select-qcm-choice')
    if (selectGroup !== null && selectQCM !== null) {
      selectGroup.innerHTML = ''
      selectQCM.innerHTML = ''
      for (const group of groups) {
        const option = utils.DOM.createOption({ value: group.name, text: group.name })
        if (latestSelectedGroup === group.name) option.selected = true
        selectGroup.appendChild(option)
      }
      for (const qcm of qcms) {
        const option = utils.DOM.createOption({ value: qcm.id, text: qcm.name })
        if (latestSelectedQCM === qcm.id) option.selected = true
        selectQCM.appendChild(option)
      }
    }
  },
  hideQCMCamShow () {
    utils.DOM.addClass('QCMCamShow', 'is-hidden')
  },
  renderLatex (eltId: string) {
    const elTex = document.querySelectorAll('#' + eltId + ' .math-tex')
    let Tex = ''
    for (let i = 0; i < elTex.length; i++) {
      if (elTex[i].querySelector('span.katex') !== null) {
        const annotation = elTex[i].querySelector('annotation')
        if (annotation !== null) Tex = utils.text.decodeHtmlEntity(annotation.innerHTML.trim())
      } else {
        Tex = utils.text.decodeHtmlEntity(elTex[i].innerHTML.trim())
      }
      Tex = Tex.replace(/\\[()]/g, '')
      try {
        katex.render(Tex, elTex[i], {
          throwOnError: false,
          errorColor: '#FFF'
        })
      } catch (err) {
        elTex[i].innerHTML = err + ' erreur de rendu avec ' + Tex
      }
    }
  }/* ,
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
  }*/
}

export { display as default }
