import utils from './services/utils.js'
// import language from './services/language.js'
import type Student from './models/student.js'
import Group from './models/group.js'
import Qcm from './models/qcm.js'
import storage from './services/storage.js'
import katex from '../libs/katex/katex.js'

let currentQcm: Qcm | undefined
let currentQuestion: number = 1
const textToQuestionWidthFactor = 27.302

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
        const anchor = utils.DOM.createAnchor({ text: group.name })
        anchor.dataset.id = group.name
        anchor.onclick = () => {
          storage.set('QCMCamlatestSelectedGroup', group.name)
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
          const divContainerStudent = utils.DOM.create('div', { class: 'columns student p-1 is-vcentered' })
          const header = utils.DOM.create('header', { class: 'column is-5', text: student.name })
          divContainerStudent.appendChild(header)
          const divMarker = utils.DOM.create('div', { class: 'column is-2', text: 'Carte n° ' })
          const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) })
          divMarker.appendChild(spanNumeroMarker)
          divContainerStudent.appendChild(divMarker)
          const divGroup = utils.DOM.create('div', { class: 'column is-2 is-relative', text: 'groupes : ' + student.groups.join(', ') })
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
          buttonDropDownTrigger.onclick = () => {
            const hisClass = divDropDownActions.classList
            const isActive = hisClass.contains('is-active')
            document.querySelectorAll('.student .dropdown.is-active').forEach(el => { el.classList.remove('is-active') })
            if (!isActive) divDropDownActions.classList.add('is-active')
          }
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
            divDropDownActions.classList.remove('is-active')
            const fenetre = window.open('generator.html?id=' + String(student.markerId) + '&name=' + student.name)
            if (fenetre !== null) fenetre.onclose = () => { return false }
          }
          divDropDownContent.appendChild(buttonPrintMarker)
          const buttonEdit = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const i = utils.DOM.create('i', { class: 'ri-edit-line' })
          buttonEdit.appendChild(i)
          buttonEdit.appendChild(document.createTextNode(' Éditer'))
          buttonEdit.onclick = () => {
            const name = student.name
            const markerId = student.markerId
            const groupList = student.groups
            divDropDownActions.classList.remove('is-active')
            header.contentEditable = 'true'
            spanNumeroMarker.innerHTML = ''
            const listOfDisponibleMarkers = group.getListOfDisponibleMarkers()
            listOfDisponibleMarkers.unshift(0, student.markerId)
            const selectMarkerId = this.createSelect(listOfDisponibleMarkers, student.markerId)
            selectMarkerId.classList.add('select')
            selectMarkerId.onchange = () => { student.markerId = Number(selectMarkerId.value) }
            spanNumeroMarker.appendChild(selectMarkerId)
            header.classList.add('has-background-link-light')
            const editGroupsButton = utils.DOM.createButton({ html: '<i class="ri-user-follow-line"></i>', class: 'button is-small' })
            divGroup.appendChild(editGroupsButton)
            const modal = this.createGroupCheckList(student, groups)
            modal.classList.add('is-hidden', 'modal-select-student-groups')
            divGroup.appendChild(modal)
            editGroupsButton.onclick = () => {
              modal.classList.toggle('is-hidden')
            }
            const confirmButton = utils.DOM.createButton({ html: '<i class="ri-checkbox-circle-line"></i>', class: 'is-success button ml-3 is-outlined is-small', title: 'Valider les modifications' })
            divContainerActions.appendChild(confirmButton)
            confirmButton.onclick = () => {
              header.contentEditable = 'false'
              header.classList.remove('has-background-link-light')
              spanNumeroMarker.innerText = String(student.markerId)
              if (header.innerText !== '') student.name = header.innerText
              divGroup.innerText = 'groupes : ' + student.groups.join((', '))
              divContainerActions.removeChild(confirmButton)
              divContainerActions.removeChild(cancelButton)
              divGroup.removeChild(editGroupsButton)
              divGroup.removeChild(modal)
              // sauvegarde
              /* if (storage.isAvailable()) {
                storage.set('QCMCamGroups', groups)
              }*/
            }
            const cancelButton = utils.DOM.createButton({ html: '<i class="ri-close-circle-line"></i>', class: 'is-danger button ml-3 is-outlined is-small', title: 'Annuler les modifications' })
            divContainerActions.appendChild(cancelButton)
            cancelButton.onclick = () => {
              header.contentEditable = 'false'
              header.classList.remove('has-background-link-light')
              spanNumeroMarker.innerText = String(markerId)
              header.innerText = name
              divGroup.innerText = 'groupes :' + groupList.join(', ')
              student.groups = groupList
              divContainerActions.removeChild(cancelButton)
              divContainerActions.removeChild(confirmButton)
              divGroup.removeChild(editGroupsButton)
              divGroup.removeChild(modal)
            }
          }
          divDropDownContent.appendChild(buttonEdit)
          const buttonRemove = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const i2 = utils.DOM.create('i', { class: 'ri-user-unfollow-line' })
          buttonRemove.appendChild(i2)
          buttonRemove.appendChild(document.createTextNode(' Supprimer'))
          buttonRemove.onclick = () => {
            divDropDownActions.classList.remove('is-active')
            if (confirm('Vous allez supprimer ' + student.name + '.\nConfirmez-vous ?')) {
              student.removeFromGroup(group.name)
              group.removeStudentById(studentId)
              this.showGroupStudentsList(id, groups)
            }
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
  showQCMList (qcms: string[][]): void {
    if (qcms === undefined) return
    const dom = utils.DOM.getById('qcm-list')
    if (dom !== null) dom.innerHTML = ''
    for (const [ index, qcm ] of qcms.entries()) {
      const li = utils.DOM.create('li')
      const anchor = utils.DOM.createAnchor({ text: qcm[1] })
      anchor.dataset.id = qcm[0]
      anchor.onclick = () => {
        storage.set('QCMCamlatestSelectedQCM', qcm[0])
        utils.DOM.removeClass('qcm-name-commands', 'is-hidden')
        const qcmToLoad = Qcm.load(qcm[0])
        if (qcmToLoad !== undefined) display.showQCMQuestionsList(qcm[1], qcmToLoad)
        else {
          alert('Le QCM n\'est pas disponible dans la base')
          qcms.splice(index, 1)
          this.showQCMList(qcms)
        }
        this.unActiveQCMList(); anchor.classList.add('is-active')
      }
      li.appendChild(anchor)
      if (dom !== null) dom.appendChild(li)
    }
  },
  unActiveQCMList () {
    document.querySelectorAll('#qcm-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active') })
  },
  showQCMQuestionsList (name: string, qcm: Qcm | undefined): void {
    const editorQCMName = utils.DOM.create('span', { id: 'editor-qcm-name', text: name })
    const questionListName = utils.DOM.getById('question-list-name')
    if (questionListName !== null) {
      questionListName.innerHTML = ''
      questionListName.appendChild(document.createTextNode('QCM "'))
      questionListName.appendChild(editorQCMName)
      questionListName.appendChild(document.createTextNode('"'))
    }
    const dom = utils.DOM.getById('questions-list')
    if (dom !== null) {
      dom.innerHTML = ''
      if (qcm !== undefined) {
        currentQcm = qcm
        editorQCMName.dataset.id = qcm.id
        const container = utils.DOM.create('div', { class: 'container' })
        for (const [ index, question ] of qcm.questions.entries()) {
          let timeOutTextSizer: undefined | number
          const questionNumero = utils.DOM.create('h2', { text: 'Question n°' + String(index + 1), class: 'title has-background-grey-light p-2' })
          container.appendChild(questionNumero)
          const questionCommands = utils.DOM.create('div', { class: 'question-commands' })
          const questionContainer = utils.DOM.create('div', { class: 'question', id: 'questionInList' + String(index) })
          if (!isNaN(question.textSize)) questionContainer.style.fontSize = String(question.textSize) + 'em'
          const div = utils.DOM.create('div')
          /* display mode */
          const divDropDownActions = utils.DOM.create('div', { class: 'dropdown' })
          div.appendChild(divDropDownActions)
          const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' })
          divDropDownActions.appendChild(divDropDownTrigger)
          const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' })
          buttonDropDownTrigger.setAttribute('aria-haspopup', 'true')
          buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu')
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: 'Affichage' }))
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })))
          buttonDropDownTrigger.onclick = () => {
            const hisClass = divDropDownActions.classList
            const isActive = hisClass.contains('is-active')
            document.querySelectorAll('#questions-list-container .dropdown.is-active').forEach(el => { el.classList.remove('is-active') })
            if (!isActive) divDropDownActions.classList.add('is-active')
          }
          divDropDownTrigger.appendChild(buttonDropDownTrigger)
          const divDropDownMenu = utils.DOM.create('div', { class: 'dropdown-menu', id: 'questionEdit-' + String(index) })
          divDropDownMenu.setAttribute('role', 'menu')
          divDropDownActions.appendChild(divDropDownMenu)
          const divDropDownContent = utils.DOM.create('div', { class: 'dropdown-content' })
          divDropDownMenu.appendChild(divDropDownContent)
          const buttonDisplayClassic = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const iPrint = utils.DOM.create('i', { class: 'ri-list-check' })
          buttonDisplayClassic.appendChild(iPrint)
          buttonDisplayClassic.appendChild(document.createTextNode(' liste de texte'))
          buttonDisplayClassic.onclick = () => {
            divDropDownActions.classList.toggle('is-active')
            question.displayMode = 'classic'
            questionContainer.classList.remove('imageAbove', 'imageAside', 'imageInAnswers')
            qcm.save()
          }
          divDropDownContent.appendChild(buttonDisplayClassic)
          const buttonImage = utils.DOM.createAnchor({ class: 'dropdown-item' })
          buttonImage.appendChild(utils.DOM.create('i', { class: 'ri-image-line' }))
          buttonImage.appendChild(document.createTextNode(' Image au dessus'))
          buttonImage.onclick = () => {
            divDropDownActions.classList.toggle('is-active')
            question.displayMode = 'imageAbove'
            questionContainer.classList.remove('imageAside', 'imageInAnswers')
            questionContainer.classList.add('imageAbove')
            qcm.save()
          }
          divDropDownContent.appendChild(buttonImage)
          const buttonImageAside = utils.DOM.createAnchor({ class: 'dropdown-item' })
          buttonImageAside.appendChild(utils.DOM.create('i', { class: 'ri-indent-decrease' }))
          buttonImageAside.appendChild(document.createTextNode(' Image à gauche'))
          buttonImageAside.onclick = () => {
            divDropDownActions.classList.toggle('is-active')
            question.displayMode = 'imageAside'
            questionContainer.classList.remove('imageAbove', 'imagesInAnswers')
            questionContainer.classList.add('imageAside')
            qcm.save()
          }
          divDropDownContent.appendChild(buttonImageAside)
          const buttonImagesInAnswers = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const i2 = utils.DOM.create('i', { class: 'ri-gallery-line' })
          buttonImagesInAnswers.appendChild(i2)
          buttonImagesInAnswers.appendChild(document.createTextNode(' Images dans les réponses'))
          buttonImagesInAnswers.onclick = () => {
            divDropDownActions.classList.toggle('is-active')
            question.displayMode = 'imagesInAnswers'
            questionContainer.classList.remove('imageAbove', 'imageAside')
            questionContainer.classList.add('imageInAnswers')
            qcm.save()
          }
          divDropDownContent.appendChild(buttonImagesInAnswers)
          /* shuffle mode */
          const shuffleModeQuestion = utils.DOM.createSwitchButton('shuffleModeQuestion' + String(index))
          if (question.shuffleMode) shuffleModeQuestion.checked = true
          shuffleModeQuestion.onclick = () => {
            question.shuffleMode = shuffleModeQuestion.checked
            qcm.save()
            answersContainer.innerHTML = ''
            const answers = [...question.answers]
            if (question.shuffleMode) utils.array.shuffle(answers)
            for (const answer of answers) {
              const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
              answerContent.innerHTML = answer.content
              if (answer.isCorrect) answerContent.classList.add('is-correct')
              answersContainer.appendChild(answerContent)
              this.renderLatex('questions-list-container')
            }
          }
          div.appendChild(shuffleModeQuestion)
          div.appendChild(utils.DOM.createSwitchLabelButton('shuffleModeQuestion' + String(index), 'Mélanger'))
          /* answer mode */
          const multipleAnswerModeQuestion = utils.DOM.createSwitchButton('multipleAnswerModeQuestion' + String(index), 'is-info')
          if (question.multipleAnswerMode) multipleAnswerModeQuestion.checked = true
          multipleAnswerModeQuestion.onclick = () => { question.multipleAnswerMode = multipleAnswerModeQuestion.checked; qcm.save() }
          div.appendChild(multipleAnswerModeQuestion)
          div.appendChild(utils.DOM.createSwitchLabelButton('multipleAnswerModeQuestion' + String(index), 'Réponse multiple'))
          /* chronometer mode */
          const timedMode = utils.DOM.createSwitchButton('timedMode' + String(index), 'is-link')
          if (question.timedMode) timedMode.checked = true
          timedMode.onclick = () => { question.timedMode = timedMode.checked; qcm.save() }
          div.appendChild(timedMode)
          div.appendChild(utils.DOM.createSwitchLabelButton('timedMode' + String(index), 'Chronométrer'))
          /* zoom buttons */
          const zoomIn = utils.DOM.createImage({ src: 'images/zoom-in-line.svg', class: 'btn32 pointer' })
          zoomIn.onclick = () => {
            question.zoomIn()
            questionContainer.style.fontSize = String(question.textSize) + 'em'
            if (timeOutTextSizer !== undefined) {
              timeOutTextSizer = undefined
            }
            timeOutTextSizer = setTimeout(() => { qcm.save() }, 3000)
          }
          const zoom1 = utils.DOM.createButton({ text: ':', class: 'button is-white' })
          zoom1.onclick = () => {
            question.textSize = 1
            questionContainer.style.fontSize = '1em'
            if (timeOutTextSizer !== undefined) {
              timeOutTextSizer = undefined
            }
            timeOutTextSizer = setTimeout(() => { qcm.save() }, 3000)
          }
          const zoomOut = utils.DOM.createImage({ src: 'images/zoom-out-line.svg', class: 'btn32 pointer' })
          zoomOut.onclick = () => {
            question.zoomOut()
            questionContainer.style.fontSize = String(question.textSize) + 'em'
            if (timeOutTextSizer !== undefined) {
              timeOutTextSizer = undefined
            }
            timeOutTextSizer = setTimeout(() => { qcm.save() }, 3000)
          }
          div.appendChild(zoomOut)
          div.appendChild(zoom1)
          div.appendChild(zoomIn)
          /* div inclusion */
          const divDropDownMoveActions = utils.DOM.create('div', { class: 'dropdown ml-3' })
          div.appendChild(divDropDownMoveActions)
          const divDropDownTrigger2 = utils.DOM.create('div', { class: 'dropdown-trigger' })
          divDropDownMoveActions.appendChild(divDropDownTrigger2)
          const buttonDropDownTrigger2 = utils.DOM.createButton({ class: 'button' })
          buttonDropDownTrigger2.setAttribute('aria-haspopup', 'true')
          buttonDropDownTrigger2.setAttribute('aria-controls', 'dropdown-menu')
          buttonDropDownTrigger2.appendChild(utils.DOM.create('span', { text: 'Déplacer' }))
          buttonDropDownTrigger2.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })))
          buttonDropDownTrigger2.onclick = () => {
            const hisClass = divDropDownMoveActions.classList
            const isActive = hisClass.contains('is-active')
            document.querySelectorAll('#questions-list-container .dropdown.is-active').forEach(el => { el.classList.remove('is-active') })
            if (!isActive) divDropDownMoveActions.classList.add('is-active')
          }
          divDropDownTrigger2.appendChild(buttonDropDownTrigger2)
          const divDropDownMenu2 = utils.DOM.create('div', { class: 'dropdown-menu', id: 'questionMove-' + String(index) })
          divDropDownMenu2.setAttribute('role', 'menu')
          divDropDownMoveActions.appendChild(divDropDownMenu2)
          const divDropDownContent2 = utils.DOM.create('div', { class: 'dropdown-content' })
          divDropDownMenu2.appendChild(divDropDownContent2)
          const questionId = index
          if (index > 0) {
            const buttonMoveToTop = utils.DOM.createAnchor({ class: 'dropdown-item' })
            const itop = utils.DOM.create('i', { class: 'ri-skip-up-line' })
            buttonMoveToTop.appendChild(itop)
            buttonMoveToTop.appendChild(document.createTextNode(' en premier'))
            buttonMoveToTop.onclick = () => {
              qcm.moveQuestionOnTop(questionId)
              qcm.save()
              this.showQCMQuestionsList(name, qcm)
            }
            divDropDownContent2.appendChild(buttonMoveToTop)
            const buttonMoveUp = utils.DOM.createAnchor({ class: 'dropdown-item' })
            const iup = utils.DOM.create('i', { class: 'ri-arrow-up-s-line' })
            buttonMoveUp.appendChild(iup)
            buttonMoveUp.appendChild(document.createTextNode(' monter'))
            buttonMoveUp.onclick = () => {
              qcm.moveQuestionUp(questionId)
              qcm.save()
              this.showQCMQuestionsList(name, qcm)
            }
            divDropDownContent2.appendChild(buttonMoveUp)
          }
          if (index < qcm.questions.length - 1) {
            const buttonMoveDown = utils.DOM.createAnchor({ class: 'dropdown-item' })
            const idown = utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })
            buttonMoveDown.appendChild(idown)
            buttonMoveDown.appendChild(document.createTextNode(' descendre'))
            buttonMoveDown.onclick = () => {
              qcm.moveQuestionDown(questionId)
              qcm.save()
              this.showQCMQuestionsList(name, qcm)
            }
            divDropDownContent2.appendChild(buttonMoveDown)
            const buttonMoveToBottom = utils.DOM.createAnchor({ class: 'dropdown-item' })
            const ibottom = utils.DOM.create('i', { class: 'ri-skip-down-line' })
            buttonMoveToBottom.appendChild(ibottom)
            buttonMoveToBottom.appendChild(document.createTextNode(' en dernier'))
            buttonMoveToBottom.onclick = () => {
              qcm.moveQuestionToBottom(questionId)
              qcm.save()
              this.showQCMQuestionsList(name, qcm)
            }
            divDropDownContent2.appendChild(buttonMoveToBottom)
          }
          questionCommands.appendChild(div)
          const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type })
          questionHeader.innerHTML = question.content
          const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type }) as HTMLOListElement
          const answersList = [...question.answers]
          if (question.shuffleMode) utils.array.shuffle(answersList)
          for (const answer of answersList) {
            const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
            answerContent.innerHTML = answer.content
            if (answer.isCorrect) { answerContent.classList.add('is-correct') }
            answerContent.onclick = (evt) => {
              if (evt.target !== null) {
                const target = evt.target as HTMLElement
                const objBox = target.getBoundingClientRect()
                const offset = objBox.left
                const sizeIndex = parseInt(window.getComputedStyle(target, ':before').width)
                const x = evt.clientX
                if (x - offset - sizeIndex < 0) {
                  if (!question.multipleAnswerMode) {
                    for (const localanswer of question.answers) {
                      if (localanswer !== answer) {
                        localanswer.isCorrect = false
                      }
                    }
                    document.querySelectorAll('#questionInList' + String(index) + ' li.answer').forEach(el => { el.classList.remove('is-correct') })
                  }
                  answer.isCorrect = !answer.isCorrect
                  if (answer.isCorrect) answerContent.classList.add('is-correct')
                  else answerContent.classList.remove('is-correct')
                  qcm.save()
                }
              }
            }
            answersContainer.appendChild(answerContent)
          }
          questionContainer.appendChild(questionHeader)
          questionContainer.appendChild(answersContainer)
          container.appendChild(questionCommands)
          container.appendChild(questionContainer)
        }
        dom.appendChild(container)
        const divImageInCenter = utils.DOM.create('div', { class: 'has-text-centered pointer' })
        const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: 'Ajouter une question' })
        divImageInCenter.appendChild(imagePlus)
        divImageInCenter.onclick = () => {
          qcm.createQuestion('Nouvelle question')
          this.showQCMQuestionsList(name, qcm)
        }
        dom.appendChild(divImageInCenter)
      } else dom.appendChild(document.createTextNode('?! Questionnaire non trouvé !?'))
    }
    this.setQuestionFontSize()
    setTimeout(() => { this.calculateImageSizeInEm('questions-list') }, 1000)
    this.renderLatex('questions-list')
  },
  QCMNameEdit () {
    const editorQCMName = utils.DOM.getById('editor-qcm-name')
    if (editorQCMName !== null) {
      editorQCMName.contentEditable = 'true'
      editorQCMName.classList.add('editable')
      editorQCMName.dataset.lastName = editorQCMName.innerText
      utils.DOM.addClass('btn-edit-qcm-name', 'is-hidden')
      utils.DOM.removeClass('btn-validate-edit-qcm-name', 'is-hidden')
      utils.DOM.removeClass('btn-cancel-edit-qcm-name', 'is-hidden')
    }
  },
  QCMValidateNameEdit () {
    const editorQCMName = utils.DOM.getById('editor-qcm-name')
    if (editorQCMName !== null) {
      const qcmID = editorQCMName.dataset.id
      editorQCMName.classList.remove('editable')
      editorQCMName.contentEditable = 'false'
      if (currentQcm !== null && qcmID === currentQcm.id) {
        currentQcm.name = editorQCMName.innerText
        currentQcm.save()
      }
    }
    utils.DOM.removeClass('btn-edit-qcm-name', 'is-hidden')
    utils.DOM.addClass('btn-validate-edit-qcm-name', 'is-hidden')
    utils.DOM.addClass('btn-cancel-edit-qcm-name', 'is-hidden')
  },
  QCMCancelNameEdit () {
    const editorQCMName = utils.DOM.getById('editor-qcm-name')
    if (editorQCMName !== null) {
      editorQCMName.classList.remove('editable')
      if (editorQCMName.dataset.lastName !== undefined) editorQCMName.innerText = editorQCMName.dataset.lastName
      editorQCMName.contentEditable = 'false'
    }
    utils.DOM.removeClass('btn-edit-qcm-name', 'is-hidden')
    utils.DOM.addClass('btn-validate-edit-qcm-name', 'is-hidden')
    utils.DOM.addClass('btn-cancel-edit-qcm-name', 'is-hidden')
  },
  showQCMCamOptions (groups: Group[], qcms: string[][]): void {
    document.querySelectorAll('.tab').forEach(el => {
      el.classList.add('is-hidden')
    })
    utils.DOM.removeClass('QCMCamShow', 'is-hidden')
    utils.DOM.addClass('qm-diaporama-selection', 'is-active')
    const latestSelectedGroup = storage.get('QCMCamlatestSelectedGroup')
    const latestSelectedQCM = storage.get('QCMCamlatestSelectedQCM')
    const selectGroup = utils.DOM.getById('select-group-choice')
    const selectQCM = utils.DOM.getById('select-qcm-choice')
    if (selectGroup !== null && selectQCM !== null) {
      selectGroup.innerHTML = ''
      selectQCM.innerHTML = ''
      for (const group of groups) {
        const option = utils.DOM.createOption({ value: group.name, text: group.name })
        if (latestSelectedGroup === group.name) option.selected = true
        option.onclick = () => { storage.set('QCMCamlatestSelectedGroup', group.name) }
        selectGroup.appendChild(option)
      }
      for (const qcm of qcms) {
        const option = utils.DOM.createOption({ value: qcm[0], text: qcm[1] })
        if (latestSelectedQCM === qcm[0]) option.selected = true
        option.onclick = () => { storage.set('QCMCamlatestSelectedQCM', qcm[0]) }
        selectQCM.appendChild(option)
      }
    }
  },
  hideQCMCamOptions () {
    utils.DOM.addClass('QCMCamShow', 'is-hidden')
  },
  startQCM (groups: Group[]) {
    utils.DOM.removeClass('qm-diaporama-selection', 'is-active')
    const selectGroup = utils.DOM.getById('select-group-choice') as HTMLSelectElement
    const selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement
    const qcmContainer = utils.DOM.getById('qcm-container')
    const groupContainer = utils.DOM.getById('participant-container')
    let group, qcm
    if (selectGroup !== null) group = Group.getGroupByName(selectGroup.value, groups)
    if (selectQCM !== null) qcm = Qcm.load(selectQCM.value)
    if (qcm !== undefined && qcmContainer !== null) {
      currentQcm = qcm
      currentQuestion = 1
      qcmContainer.innerHTML = ''
      for (const [ index, question ] of qcm.questions.entries()) {
        let defaultClass = 'question minus100'
        if (index === 0) defaultClass = 'question slidein'
        const questionContainer = utils.DOM.create('div', { id: 'questionContainer' + String(index), class: defaultClass })
        if (!isNaN(question.textSize)) questionContainer.style.fontSize = String(question.textSize) + 'em'
        if (question.displayMode !== 'classic') questionContainer.classList.add(question.displayMode)
        const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type })
        questionHeader.innerHTML = question.content
        const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type }) as HTMLOListElement
        const answersList = [...question.answers]
        if (question.shuffleMode) utils.array.shuffle(answersList)
        for (const answer of answersList) {
          const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
          answerContent.innerHTML = answer.content
          if (answer.isCorrect) { answerContent.classList.add('is-correct') }
          answersContainer.appendChild(answerContent)
        }
        questionContainer.appendChild(questionHeader)
        questionContainer.appendChild(answersContainer)
        qcmContainer.appendChild(questionContainer)
      }
      this.renderLatex('qcm-container')
      this.setQCMQuestionFontSize()
      setTimeout(() => { this.calculateImageSizeInEm('qcm-container') }, 1000)
    }
    if (group !== undefined && groupContainer !== null) {
      groupContainer.innerHTML = ''
      for (const [ index, student ] of group.students.entries()) {
        const studentContainer = utils.DOM.create('article', { id: 'studentContainer' + String(index), class: 'student' })
        const studentMarker = utils.DOM.create('div', { id: 'marker' + String(student.markerId), class: 'markerid', text: String(student.markerId) })
        const studentName = utils.DOM.create('div', { class: 'studentname', text: student.name })
        studentContainer.appendChild(studentMarker)
        studentContainer.appendChild(studentName)
        groupContainer.appendChild(studentContainer)
      }
    }
  },
  nextQuestion () {
    if (currentQcm !== undefined) {
      if (currentQcm.questions.length > currentQuestion) {
        const slide0 = document.querySelector('#qcm-container .question:nth-child(' + String(currentQuestion) + ')')
        if (slide0 !== null) {
          slide0.classList.remove('slidein')
          slide0.classList.add('slideout')
        }
        const slide1 = document.querySelector('#qcm-container .question:nth-child(' + String(currentQuestion + 1) + ')')
        if (slide1 !== null) {
          slide1.classList.remove('minus100')
          slide1.classList.add('slidein')
        }
        currentQuestion++
      } else {
        const slide0 = document.querySelector('#qcm-container .question:nth-child(' + String(currentQuestion) + ')')
        if (slide0 !== null) {
          slide0.classList.remove('slidein')
          slide0.classList.add('slideout', 'minus100')
        }
      }
    }
  },
  showGoodAnswer () {
    if (currentQcm !== undefined && currentQuestion > 0) {
      const slide = document.querySelector('#questionContainer' + String(currentQuestion - 1))
      if (slide !== null) {
        slide.classList.toggle('showCorrectAnswers')
      }
    }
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
        // eslint-disable-next-line @typescript-eslint/restrict-plus-operands
        elTex[i].innerHTML = err + ' erreur de rendu avec ' + Tex
      }
    }
  },
  createSelect (list: string[] | number[], selected?: string | number): HTMLSelectElement {
    const dom = utils.DOM.create('select') as HTMLSelectElement
    for (const value of list) {
      const option = utils.DOM.createOption({ value: String(value), text: String(value) })
      if (value === selected) {
        option.selected = true
      }
      dom.appendChild(option)
    }
    return dom
  },
  createGroupCheckList (student: Student, groups: Group[]): HTMLElement {
    const dom = utils.DOM.create('div', { class: 'group-checklist field' })
    for (const group of groups) {
      const checkbox = utils.DOM.createInput({ type: 'checkbox', id: 'check' + group.name, value: group.name, class: 'is-checkradio' })
      if (student.groups.includes(group.name)) checkbox.checked = true
      const label = utils.DOM.create('label', { text: group.name }) as HTMLLabelElement
      label.htmlFor = 'check' + group.name
      dom.appendChild(checkbox)
      dom.appendChild(label)
      checkbox.onclick = () => {
        if (checkbox.checked) {
          student.addToGroup(group.name)
          group.students.push(student)
        } else {
          student.removeFromGroup(group.name)
          group.removeStudent(student)
        }
      }
    }
    return dom
  },
  setQuestionFontSize (): void {
    const questionsContainer = document.querySelector('#questions-list > .container') as HTMLElement
    if (questionsContainer !== null) {
      const width = questionsContainer.getBoundingClientRect().width
      questionsContainer.style.fontSize = String(width / textToQuestionWidthFactor) + 'px'
    }
  },
  setQCMQuestionFontSize (): void {
    const questionsContainer = document.querySelector('#qcm-container') as HTMLElement
    if (questionsContainer !== null) {
      const boundingBox = questionsContainer.getBoundingClientRect()
      const width = Math.min(boundingBox.width - 40, (boundingBox.height - 60) * 4 / 3)
      questionsContainer.style.fontSize = String(width / textToQuestionWidthFactor) + 'px'
    }
  },
  calculateImageSizeInEm (elementTargetId: string): void {
    document.querySelectorAll('#' + elementTargetId + ' .question img').forEach(image => {
      if ((image as HTMLImageElement).style.width === '') {
        const size = utils.DOM.px2em(image as HTMLImageElement)
        if (size !== false) {
          (image as HTMLImageElement).style.width = size;
          (image as HTMLImageElement).style.height = 'auto'
        }
      }
    })
  }
  /* ,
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
