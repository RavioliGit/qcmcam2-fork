import { get } from 'svelte/store'
import Qcm from '../models/qcm'
import type QcmList from '../models/qcmsList'
import { hideModal, showModal } from './modal'
import { config, currentQcm, currentQcm2, currentQuestions, inlineEditors } from './store'
import utils from './utils'
import Question from '../models/question'
import storage from './storage'
import { renderLatex } from './katex'

const textToQuestionWidthFactor = 27.302
let questionToCopy = ''
let questionToCut = { question: '', QCMfrom: '', index: 0 }

export async function QCMQuestionsList (name: string, qcm: Qcm | undefined, qcms: QcmList, index: number): Promise<void> {
  showModal('waitAction')
  utils.DOM.addClass('qm-qcm', 'is-hidden')
  utils.DOM.removeClass('qm-qcm-editor', 'is-hidden')
  const editorQCMName = utils.DOM.create('div', { id: 'editor-qcm-name', text: name })
  const questionListName = utils.DOM.getById('question-list-name')
  if (questionListName !== null) {
    questionListName.innerHTML = ''
    questionListName.appendChild(editorQCMName)
    if (qcm !== undefined) {
      const { default: InlineEditor } = await import('../../js/ckeditor5/build/ckeditor')
      InlineEditor.create(editorQCMName, {
        toolbar: ['undo', 'redo']
      }).then(
        (editor: InlineEditor) => {
          get(inlineEditors).push(editor)
          editor.editing.view.document.on('blur', () => {
            const text = utils.text.extractTextFromTags(editor.getData())
            if (qcm.name !== text) {
              qcm.name = text
              qcm.save()
              qcms.list[index][1] = text
              qcms.save()
              qcms.updateQcm(qcm)
            }
          })
        }
      ).catch((error: any) => { console.error('Pb création éditeur', error) })
    }
  }
  const dom = utils.DOM.getById('questions-list')
  if (dom !== null) {
    dom.innerHTML = ''
    if (qcm !== undefined) {
      currentQcm.set(qcm)
      updateQCMColors()
      editorQCMName.dataset.id = qcm.id
      const container = utils.DOM.create('div', { class: 'container' })
      const switchColors = utils.DOM.getById('switchIsQCMColored') as HTMLInputElement
      const colorEditorQCM = utils.DOM.getById('ColorEditorQCM') as HTMLElement
      if (qcm.coloredAnswers) {
        switchColors.checked = true
        colorEditorQCM.classList.remove('is-hidden')
        colorEditorQCM.classList.add('is-inline-block')
      } else {
        switchColors.checked = false
        colorEditorQCM.classList.add('is-hidden')
        colorEditorQCM.classList.remove('is-inline-block')
      }
      qcm.loadQuestions().then(async questions => {
        currentQuestions.set(questions)
        for (const [index, question] of questions.entries()) {
          container.appendChild(await displayQuestionEditor(question, index, qcm, qcms, name))
        }
        dom.appendChild(container)
        const divImageInCenter = utils.DOM.create('div', { class: 'has-text-centered pointer btn-add-answer' })
        const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: 'Ajouter une question' })
        divImageInCenter.appendChild(imagePlus)
        divImageInCenter.onclick = async () => {
          // création des deux premières questions
          const newQuestion = qcm.createQuestion('<h3>Nouvelle question</h3>')
          newQuestion.addAnwser('')
          newQuestion.addAnwser('')
          newQuestion.save()
          qcm.save()
          qcms.updateQcm(qcm)
          container.appendChild(await displayQuestionEditor(newQuestion, qcm.questionsList.length - 1, qcm, qcms, ''))
        }
        dom.appendChild(divImageInCenter)
        // TODO : à revoir !!! ckeditor enregistre la taille des images et les restitue après le changement :(
        setTimeout(() => {
          /** utils.image.calculateSizeInEm('questions-list')
          utils.image.makeEditable('qm-qcm-editor') */
          hideModal(document.getElementById('waitAction'))
        }, 1200)
        setQuestionFontSize()
      }).catch(err => { console.error('Erreur de chargement des questions', err) })
      // renderLatex('questions-list')
    } else dom.appendChild(document.createTextNode('?! Questionnaire non trouvé !?'))
  } else {
    hideModal(document.getElementById('waitAction'))
  }
}

export function updateQCMColors () {
  if (get(currentQcm) === undefined) return
  for (let i = 1; i < 5; i++) {
    const colorInput = utils.DOM.getById('defaultColorEditor' + String(i)) as HTMLInputElement
    if (get(currentQcm)?.colors[i - 1] !== undefined && get(currentQcm)?.colors[i - 1] !== '') colorInput.value = get(currentQcm)?.colors[i - 1] ?? ''
    else colorInput.value = get(config).defaultColors[i - 1]
  }
  setStyleSheetColor()
}

export function setStyleSheetColor (second = '') {
  if (get(currentQcm) === undefined) return
  let qcm = get(currentQcm)
  if (second === '0' && get(currentQcm2) !== undefined) qcm = get(currentQcm2)
  if (qcm === undefined) return
  let colorInput = utils.DOM.getById('styleSheetColor')
  if (colorInput === null) {
    colorInput = document.createElement('style')
    colorInput.id = 'styleSheetColor'
    document.body.appendChild(colorInput)
  }
  if (second === 'destroy') {
    colorInput.innerHTML = ''
    return
  }
  const style = `
  ${second === '0' ? '#qcm-container0' : ''}.colored .question:not(.showCorrectAnswers) .answer:nth-of-type(1),
  ${second === '0' ? '#qcm-container0' : ''}.colored .question.showCorrectAnswers .answer:not(.is-correct):nth-of-type(1) {
  background-color: ${qcm.colors[0] !== undefined && qcm.colors[0] !== '' ? qcm.colors[0] : get(config).defaultColors[0]} !important;
}
${second === '0' ? '#qcm-container0' : ''}.colored .question:not(.showCorrectAnswers) .answer:nth-of-type(2),
${second === '0' ? '#qcm-container0' : ''}.colored .question.showCorrectAnswers .answer:not(.is-correct):nth-of-type(2) {
  background-color: ${qcm.colors[1] !== undefined && qcm.colors[1] !== '' ? qcm.colors[1] : get(config).defaultColors[1]} !important;
}
${second === '0' ? '#qcm-container0' : ''}.colored .question:not(.showCorrectAnswers) .answer:nth-of-type(3),
${second === '0' ? '#qcm-container0' : ''}.colored .question.showCorrectAnswers .answer:not(.is-correct):nth-of-type(3) {
  background-color: ${qcm.colors[2] !== undefined && qcm.colors[2] !== '' ? qcm.colors[2] : get(config).defaultColors[2]} !important;
}
${second === '0' ? '#qcm-container0' : ''}.colored .question:not(.showCorrectAnswers) .answer:nth-of-type(4),
${second === '0' ? '#qcm-container0' : ''}.colored .question.showCorrectAnswers .answer:not(.is-correct):nth-of-type(4){
  background-color: ${qcm.colors[3] !== undefined && qcm.colors[3] !== '' ? qcm.colors[3] : get(config).defaultColors[3]} !important;
}
  `
  if (second === '') colorInput.innerHTML = style
  else if (second === '0' || second === '1') colorInput.innerHTML += style
}

export async function displayQuestionEditor (question: Question, index: number, qcm: Qcm, qcms: QcmList, name: string) {
  const container = utils.DOM.create('article')
  const qcmId = qcms.getQcmIndex(qcm.id)
  let timeOutTextSizer: undefined | number
  let timeOutSaveTimer: undefined | number
  const questionNumero = utils.DOM.create('h2', { text: 'Question n°' + String(index + 1), class: 'title has-background-grey-light p-2' })
  container.appendChild(questionNumero)
  const buttonDelete = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right', html: '<i class="ri-delete-bin-line"></i>' })
  switchIsQCMColored(qcm.coloredAnswers)
  buttonDelete.onclick = async () => {
    if (confirm('Supprimer la question ' + String(index + 1) + ' ?')) {
      qcm.removeQuestion(index)
      qcm.save()
      qcms.updateQcm(qcm)
      get(currentQuestions)?.splice(index, 1)
      await refreshQuestions(qcm, qcms, name)
    }
  }
  questionNumero.appendChild(buttonDelete)
  const buttonCancel = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right has-text-danger is-hidden paste-btn', html: '<i class="ri-file-close-line"></i>' })
  buttonCancel.title = 'Annuler la copie de question'
  buttonCancel.onclick = () => {
    removeCopyCutClasses()
    questionToCopy = ''
    questionToCut = { question: '', QCMfrom: '', index: 0 }
  }
  questionNumero.appendChild(buttonCancel)
  const buttonCopy = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right copy-btn', html: '<i class="ri-file-copy-line"></i>' })
  buttonCopy.title = 'Copier la question'
  buttonCopy.onclick = () => {
    utils.DOM.addClass('questions-list', 'copy-mode')
    questionContainer.classList.add('copied')
    questionToCopy = question.id
  }
  questionNumero.appendChild(buttonCopy)
  const buttonCut = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right copy-btn', html: '<i class="ri-scissors-line"></i>' })
  buttonCut.title = 'Couper la question'
  buttonCut.onclick = () => {
    utils.DOM.addClass('questions-list', 'copy-mode')
    questionContainer.classList.add('cutted')
    questionToCut = { question: question.id, QCMfrom: qcm.id, index }
  }
  questionNumero.appendChild(buttonCut)
  const buttonPasteBefore = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right paste-btn is-hidden', html: '<i class="ri-file-upload-line"></i>' })
  buttonPasteBefore.title = 'Coller la question avant'
  buttonPasteBefore.onclick = async () => {
    if (questionToCopy !== '') {
      const newQuestionId = await Question.duplicate(questionToCopy)
      if (newQuestionId !== '') {
        qcm.questionsList.splice(index, 0, newQuestionId)
        const newQuestion = await Question.load(newQuestionId)
        if (newQuestion !== undefined) {
          get(currentQuestions)?.splice(index, 0, newQuestion)
        }
        qcm.save()
        qcms.updateQcm(qcm)
        await refreshQuestions(qcm, qcms, name)
      }
    } else if (questionToCut.question !== '') {
      // insertion
      qcm.questionsList.splice(index, 0, questionToCut.question)
      qcm.save()
      const thisQuestion = await Question.load(questionToCut.question)
      if (thisQuestion !== undefined) {
        get(currentQuestions)?.splice(index, 0, thisQuestion)
      }
      qcms.updateQcm(qcm)
      // suppression de l'ancien QCM
      const QCMfrom = await Qcm.load(questionToCut.QCMfrom)
      QCMfrom.questionsList.splice(questionToCut.index, 1)
      QCMfrom.save()
      qcms.updateQcm(QCMfrom)
      await refreshQuestions(qcm, qcms, name)
      questionToCut = { question: '', QCMfrom: '', index: 0 }
      removeCopyCutClasses()
    }
  }
  questionNumero.appendChild(buttonPasteBefore)
  const buttonPasteAfter = utils.DOM.createButton({ class: 'button ml-4 is-pulled-right paste-btn is-hidden', html: '<i class="ri-file-download-line"></i>' })
  buttonPasteAfter.title = 'Coller la question après'
  buttonPasteAfter.onclick = async () => {
    if (questionToCopy !== '') {
      const newQuestionId = await Question.duplicate(questionToCopy)
      if (newQuestionId !== '') {
        qcm.questionsList.splice(index + 1, 0, newQuestionId)
        qcm.save()
        qcms.updateQcm(qcm)
        const newQuestion = await Question.load(newQuestionId)
        if (newQuestion !== undefined) {
          get(currentQuestions)?.splice(index + 1, 0, newQuestion)
        }
        await refreshQuestions(qcm, qcms, name)
      }
    } else if (questionToCut.question !== '') {
      // insertion
      qcm.questionsList.splice(index + 1, 0, questionToCut.question)
      qcm.save()
      const thisQuestion = await Question.load(questionToCut.question)
      if (thisQuestion !== undefined) {
        get(currentQuestions)?.splice(index + 1, 0, thisQuestion)
      }
      qcms.updateQcm(qcm)
      // suppression de l'ancien QCM
      const QCMfrom = await Qcm.load(questionToCut.QCMfrom)
      QCMfrom.questionsList.splice(questionToCut.index, 1)
      QCMfrom.save()
      qcms.updateQcm(QCMfrom)
      await refreshQuestions(qcm, qcms, name)
      questionToCut = { question: '', QCMfrom: '', index: 0 }
      removeCopyCutClasses()
    }
  }
  function removeCopyCutClasses (): void {
    document.querySelector('#questions-list .copied')?.classList.remove('copied')
    document.querySelector('#questions-list .cutted')?.classList.remove('cutted')
    utils.DOM.removeClass('questions-list', 'copy-mode')
  }
  questionNumero.appendChild(buttonPasteAfter)
  const questionCommands = utils.DOM.create('div', { class: 'question-commands' })
  const questionContainer = utils.DOM.create('div', { class: 'question' + ' ' + question.displayMode, id: 'questionInList' + String(index) })
  if (!isNaN(question.textSize)) questionContainer.style.fontSize = String(question.textSize) + 'em'
  const div = utils.DOM.create('div')
  /* display mode */
  const divDropDownActions = utils.DOM.create('div', { class: 'dropdown ml-3' })
  div.appendChild(divDropDownActions)
  const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' })
  divDropDownActions.appendChild(divDropDownTrigger)
  const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' })
  buttonDropDownTrigger.setAttribute('aria-haspopup', 'true')
  buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu')
  buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: 'Disposition' }))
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
  if (question.displayMode === 'classic') buttonDisplayClassic.classList.add('is-active')
  buttonDisplayClassic.onclick = () => {
    divDropDownActions.classList.toggle('is-active')
    unactivDropDownActionsButtons()
    buttonDisplayClassic.classList.add('is-active')
    question.displayMode = 'classic'
    questionContainer.classList.remove('imageAbove', 'imageAside', 'imagesInAnswers', 'answerWithoutContent')
    question.save()
  }
  divDropDownContent.appendChild(buttonDisplayClassic)
  const buttonImage = utils.DOM.createAnchor({ class: 'dropdown-item' })
  buttonImage.appendChild(utils.DOM.create('i', { class: 'ri-image-line' }))
  buttonImage.appendChild(document.createTextNode(' Image au dessus'))
  if (question.displayMode === 'imageAbove') buttonImage.classList.add('is-active')
  buttonImage.onclick = () => {
    divDropDownActions.classList.toggle('is-active')
    unactivDropDownActionsButtons()
    buttonImage.classList.add('is-active')
    question.displayMode = 'imageAbove'
    questionContainer.classList.remove('imageAside', 'imagesInAnswers', 'answerWithoutContent', 'classic')
    questionContainer.classList.add('imageAbove')
    question.save()
  }
  divDropDownContent.appendChild(buttonImage)
  const buttonImageAside = utils.DOM.createAnchor({ class: 'dropdown-item' })
  buttonImageAside.appendChild(utils.DOM.create('i', { class: 'ri-indent-decrease' }))
  buttonImageAside.appendChild(document.createTextNode(' Image à gauche'))
  if (question.displayMode === 'imageAside') buttonImageAside.classList.add('is-active')
  buttonImageAside.onclick = () => {
    divDropDownActions.classList.toggle('is-active')
    unactivDropDownActionsButtons()
    buttonImageAside.classList.add('is-active')
    question.displayMode = 'imageAside'
    questionContainer.classList.remove('imageAbove', 'imagesInAnswers', 'classic', 'answerWithoutContent')
    questionContainer.classList.add('imageAside')
    question.save()
  }
  divDropDownContent.appendChild(buttonImageAside)
  const buttonImagesInAnswers = utils.DOM.createAnchor({ class: 'dropdown-item' })
  const i2 = utils.DOM.create('i', { class: 'ri-gallery-line' })
  buttonImagesInAnswers.appendChild(i2)
  buttonImagesInAnswers.appendChild(document.createTextNode(' Images dans les réponses'))
  if (question.displayMode === 'imagesInAnswers') buttonImagesInAnswers.classList.add('is-active')
  buttonImagesInAnswers.onclick = () => {
    divDropDownActions.classList.toggle('is-active')
    unactivDropDownActionsButtons()
    buttonImagesInAnswers.classList.add('is-active')
    question.displayMode = 'imagesInAnswers'
    questionContainer.classList.remove('imageAbove', 'imageAside', 'answerWithoutContent', 'classic')
    questionContainer.classList.add('imagesInAnswers')
    question.save()
  }
  divDropDownContent.appendChild(buttonImagesInAnswers)
  const buttonAnswerWithoutContent = utils.DOM.createAnchor({ class: 'dropdown-item' })
  buttonAnswerWithoutContent.appendChild(utils.DOM.create('i', { class: 'ri-rectangle-line' }))
  buttonAnswerWithoutContent.appendChild(document.createTextNode(' Réponses vides'))
  if (question.displayMode === 'answerWithoutContent') buttonAnswerWithoutContent.classList.add('is-active')
  buttonAnswerWithoutContent.onclick = () => {
    divDropDownActions.classList.toggle('is-active')
    unactivDropDownActionsButtons()
    buttonAnswerWithoutContent.classList.add('is-active')
    question.displayMode = 'answerWithoutContent'
    questionContainer.classList.remove('imageAbove', 'imageAside', 'imagesInAnswers', 'classic')
    questionContainer.classList.add('answerWithoutContent')
    question.save()
  }
  function unactivDropDownActionsButtons (): void {
    [buttonAnswerWithoutContent, buttonDisplayClassic, buttonImage, buttonImageAside, buttonImagesInAnswers].forEach(el => { el.classList.remove('is-active') })
  }
  divDropDownContent.appendChild(buttonAnswerWithoutContent)
  div.appendChild(divDropDownActions)
  /* shuffle mode */
  const shuffleModeQuestion = utils.DOM.createSwitchButton('shuffleModeQuestion' + String(index))
  if (question.shuffleMode) shuffleModeQuestion.checked = true
  shuffleModeQuestion.title = 'Mélange l’ordre des réponses'
  shuffleModeQuestion.onclick = () => {
    question.shuffleMode = shuffleModeQuestion.checked
    question.save()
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
  const divQuestionTimer = utils.DOM.create('div', { class: 'field is-inline-block mx-2 is-vertical-aligned' })
  const pQuestionTimer = utils.DOM.create('p', { class: 'control has-icons-left has-icons-right' })
  const questionTimer = utils.DOM.createInput({ type: 'number', value: String(question.duration), class: 'input has-text-right' })
  if (question.duration === 0) questionTimer.classList.add('has-text-grey-light')
  pQuestionTimer.appendChild(questionTimer)
  divQuestionTimer.appendChild(pQuestionTimer)
  const questionTimerIcon = utils.DOM.create('span', { class: 'icon is-left' })
  questionTimerIcon.innerHTML = '<i class="ri-timer-line"></i>'
  pQuestionTimer.appendChild(questionTimerIcon)
  const questionTimerUnit = utils.DOM.create('span', { class: 'icon is-right' })
  questionTimerUnit.innerHTML = 's.'
  pQuestionTimer.appendChild(questionTimerUnit)
  questionTimer.min = '0'
  questionTimer.max = '360'
  questionTimer.title = '0 = illimité'
  const timeOutSaveTime = 1200
  questionTimer.oninput = () => {
    question.duration = Number(questionTimer.value)
    if (question.duration === 0) {
      questionTimer.classList.add('has-text-grey-light')
      question.timedMode = false
    } else {
      questionTimer.classList.remove('has-text-grey-light')
      question.timedMode = true
    }
    if (timeOutSaveTimer !== undefined) {
      clearTimeout(timeOutSaveTimer)
      timeOutSaveTimer = undefined
    } else {
      timeOutSaveTimer = setTimeout(() => {
        question.save()
      }, timeOutSaveTime)
    }
  }
  div.appendChild(divQuestionTimer)
  /* zoom buttons */
  const zoomIn = utils.DOM.createButton({ class: 'button is-white px-1', html: '<i class="ri-zoom-in-line is-size-5"></i>' })
  const timeOutSaveSize = 2500
  zoomIn.onclick = () => {
    question.zoomIn()
    questionContainer.style.fontSize = String(question.textSize) + 'em'
    if (timeOutTextSizer !== undefined) {
      timeOutTextSizer = undefined
    }
    timeOutTextSizer = setTimeout(() => {
      question.save()
    }, timeOutSaveSize)
  }
  const zoom1 = utils.DOM.createButton({ text: '1:1', class: 'button is-white px-1' })
  zoom1.onclick = () => {
    question.textSize = 1
    questionContainer.style.fontSize = '1em'
    if (timeOutTextSizer !== undefined) {
      timeOutTextSizer = undefined
    }
    timeOutTextSizer = setTimeout(() => {
      question.save()
    }, timeOutSaveSize)
  }
  const zoomOut = utils.DOM.createButton({ class: 'button is-white px-1', html: '<i class="ri-zoom-out-line is-size-5"></i>' })
  zoomOut.onclick = () => {
    question.zoomOut()
    questionContainer.style.fontSize = String(question.textSize) + 'em'
    if (timeOutTextSizer !== undefined) {
      timeOutTextSizer = undefined
    }
    timeOutTextSizer = setTimeout(() => {
      question.save()
    }, timeOutSaveSize)
  }
  div.appendChild(zoomOut)
  div.appendChild(zoom1)
  div.appendChild(zoomIn)
  /* div inclusion */
  const divDropDownMoveActions = utils.DOM.create('div', { class: 'dropdown ml-3 is-float-right' })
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
    buttonMoveToTop.onclick = async () => {
      qcm.moveQuestionOnTop(questionId)
      qcm.save()
      if (qcmId !== undefined) {
        qcms.list[qcmId][2] = qcm.questionsList[0]
        qcms.save()
      }
      const thisQuestion = get(currentQuestions)[index]
      get(currentQuestions).splice(index, 1)
      get(currentQuestions).splice(0, 0, thisQuestion)
      await refreshQuestions(qcm, qcms, name)
      // QCMQuestionsList(name, qcm, qcms, index)
    }
    divDropDownContent2.appendChild(buttonMoveToTop)
    const buttonMoveUp = utils.DOM.createAnchor({ class: 'dropdown-item' })
    const iup = utils.DOM.create('i', { class: 'ri-arrow-up-s-line' })
    buttonMoveUp.appendChild(iup)
    buttonMoveUp.appendChild(document.createTextNode(' monter'))
    buttonMoveUp.onclick = async () => {
      qcm.moveQuestionUp(questionId)
      qcm.save()
      if (index === 1 && qcmId !== undefined) {
        qcms.list[qcmId][2] = qcm.questionsList[0]
        qcms.save()
      }
      const thisQuestion = get(currentQuestions)[index]
      get(currentQuestions).splice(index, 1)
      get(currentQuestions).splice(index - 1, 0, thisQuestion)
      await refreshQuestions(qcm, qcms, name)
    }
    divDropDownContent2.appendChild(buttonMoveUp)
  }
  if (index < qcm.questionsList.length - 1) {
    const buttonMoveDown = utils.DOM.createAnchor({ class: 'dropdown-item' })
    const idown = utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })
    buttonMoveDown.appendChild(idown)
    buttonMoveDown.appendChild(document.createTextNode(' descendre'))
    buttonMoveDown.onclick = async () => {
      qcm.moveQuestionDown(questionId)
      qcm.save()
      if (index === 0 && qcmId !== undefined) {
        qcms.list[qcmId][2] = qcm.questionsList[0]
        qcms.save()
      }
      const thisQuestion = get(currentQuestions)[index]
      get(currentQuestions).splice(index, 1)
      get(currentQuestions).splice(index + 1, 0, thisQuestion)
      await refreshQuestions(qcm, qcms, name)
    }
    divDropDownContent2.appendChild(buttonMoveDown)
    const buttonMoveToBottom = utils.DOM.createAnchor({ class: 'dropdown-item' })
    const ibottom = utils.DOM.create('i', { class: 'ri-skip-down-line' })
    buttonMoveToBottom.appendChild(ibottom)
    buttonMoveToBottom.appendChild(document.createTextNode(' en dernier'))
    buttonMoveToBottom.onclick = async () => {
      qcm.moveQuestionToBottom(questionId)
      qcm.save()
      if (index === 0 && qcmId !== undefined) {
        qcms.list[qcmId][2] = qcm.questionsList[0]
        qcms.save()
      }
      const thisQuestion = get(currentQuestions)[index]
      get(currentQuestions).splice(index, 1)
      get(currentQuestions).push(thisQuestion)
      await refreshQuestions(qcm, qcms, name)
    }
    divDropDownContent2.appendChild(buttonMoveToBottom)
  }
  questionCommands.appendChild(div)
  const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type })
  const $divHeader = utils.DOM.create('div')
  questionHeader.appendChild($divHeader)
  $divHeader.innerHTML = question.content
  const { default: InlineEditor } = await import('../../js/ckeditor5/build/ckeditor')
  InlineEditor.create($divHeader).then(
    (editor: InlineEditor) => {
      get(inlineEditors).push(editor)
      editor.editing.view.document.on('blur', () => {
        if (question.content !== editor.getData()) {
          question.content = editor.getData()
          question.save()
        }
      })
    }
  ).catch((error: any) => { console.error('Pb création éditeur', error) })
  const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type + ' is-relative' }) as HTMLOListElement
  const addAnswerButton = utils.DOM.create('div', { class: 'has-text-centered pointer is-hidden btn-add-answer', title: 'Ajouter une reponse' })
  addAnswerButton.innerHTML = '<i class="ri-play-list-add-line"></i>'
  addAnswerButton.onclick = async () => {
    const answerDestroy = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-destroy' })
    answerDestroy.innerHTML = '<i class="ri-delete-bin-6-line"></i>'
    answerDestroy.onclick = () => {
      const list = [...Array.from(answersContainer.children)]
      const indexOfAnswer = list.indexOf(answerContent)
      question.removeAnswer(indexOfAnswer)
      answersContainer.removeChild(answerContent)
      answersList.splice(indexOfAnswer, 1)
      question.save()
      if (list.length === 4) {
        addAnswerButton.classList.remove('is-hidden')
      }
    }
    const newAnswer = question.addAnwser('')
    answersList.push(newAnswer)
    const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
    const $divAnswerContent = utils.DOM.create('div')
    answerContent.appendChild($divAnswerContent)
    $divAnswerContent.innerHTML = newAnswer.content
    const answerIsGood = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-is-good' })
    answerIsGood.innerHTML = '<i class="ri-checkbox-line"></i>'
    answerIsGood.onclick = () => {
      if (!question.multipleAnswerMode) {
        for (const localanswer of question.answers) {
          if (localanswer !== newAnswer) {
            localanswer.isCorrect = false
          }
        }
        document.querySelectorAll('#questionInList' + String(index) + ' li.answer').forEach(el => { el.classList.remove('is-correct') })
      }
      newAnswer.isCorrect = !newAnswer.isCorrect
      if (newAnswer.isCorrect) answerContent.classList.add('is-correct')
      else answerContent.classList.remove('is-correct')
      question.save()
    }
    const { default: InlineEditor } = await import('../../js/ckeditor5/build/ckeditor')
    InlineEditor.create($divAnswerContent).then(
      (editor: InlineEditor) => {
        get(inlineEditors).push(editor)
        editor.editing.view.document.on('blur', () => {
          if (newAnswer.content !== editor.getData()) {
            newAnswer.content = editor.getData()
            question.save()
          }
        })
      })
      .catch((error: any) => { console.error('Problème initialisation éditeur.', error) })
    answersContainer.appendChild(answerContent)
    answerContent.appendChild(answerIsGood)
    answerContent.appendChild(answerDestroy)
    if (answersList.length < 4) {
      addAnswerButton.classList.remove('is-hidden')
    } else {
      addAnswerButton.classList.add('is-hidden')
    }
  }
  const answersList = [...question.answers]
  if (answersList.length < 4) {
    addAnswerButton.classList.remove('is-hidden')
  }
  for (const answer of answersList) {
    const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
    const $divAnswerContent = utils.DOM.create('div')
    answerContent.appendChild($divAnswerContent)
    $divAnswerContent.innerHTML = answer.content
    const answerDestroy = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-destroy' })
    answerDestroy.innerHTML = '<i class="ri-delete-bin-6-line"></i>'
    answerDestroy.onclick = () => {
      const list = [...Array.from(answersContainer.children)]
      const indexOfAnswer = list.indexOf(answerContent) / 3
      question.removeAnswer(indexOfAnswer)
      answersContainer.removeChild(answerContent)
      answersList.splice(indexOfAnswer, 1)
      question.save()
      if (list.length === 4) {
        addAnswerButton.classList.remove('is-hidden')
      }
    }
    const answerIsGood = utils.DOM.create('div', { class: 'absolute-left is-clickable answer-is-good' })
    answerIsGood.innerHTML = '<i class="ri-checkbox-line"></i>'
    answerIsGood.onclick = () => {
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
      question.save()
    }
    if (answer.isCorrect) { answerContent.classList.add('is-correct') }
    const { default: InlineEditor } = await import('../../js/ckeditor5/build/ckeditor')
    InlineEditor.create($divAnswerContent).then(
      (editor: InlineEditor) => {
        get(inlineEditors).push(editor)
        editor.editing.view.document.on('blur', () => {
          const textToSave = editor.getData()
          if (answer.content !== textToSave) {
            answer.content = textToSave
            question.save()
          }
        })
      })
      .catch((error: any) => { console.error('Problème initialisation éditeur.', error) })
    answersContainer.appendChild(answerContent)
    answerContent.appendChild(answerIsGood)
    answerContent.appendChild(answerDestroy)
  }
  questionContainer.appendChild(questionHeader)
  questionContainer.appendChild(answersContainer)
  questionContainer.appendChild(addAnswerButton)
  container.appendChild(questionCommands)
  container.appendChild(questionContainer)
  return container
}

export function switchIsQCMColored (toColor) {
  if (get(currentQcm) === undefined) return
  const colorEditorQCM = utils.DOM.getById('ColorEditorQCM') as HTMLElement
  if (toColor) {
    document.querySelectorAll('#questions-list').forEach(element => { element.classList.add('colored') })
    get(currentQcm).coloredAnswers = true
    colorEditorQCM.classList.remove('is-hidden')
    colorEditorQCM.classList.add('is-inline-block')
    get(currentQcm).save()
  } else {
    document.querySelectorAll('#questions-list').forEach(element => { element.classList.remove('colored') })
    get(currentQcm).coloredAnswers = false
    colorEditorQCM.classList.add('is-hidden')
    colorEditorQCM.classList.remove('is-inline-block')
    get(currentQcm).save()
  }
}

export async function refreshQuestions (qcm: Qcm, qcms: QcmList, name: string): Promise<void> {
  const dom = utils.DOM.getById('questions-list')
  if (dom !== null) {
    dom.innerHTML = ''
    const container = utils.DOM.create('div', { class: 'container' })
    for (const [index, question] of get(currentQuestions).entries()) {
      container.appendChild(await displayQuestionEditor(question, index, qcm, qcms, name))
    }
    dom.appendChild(container)
    const divImageInCenter = utils.DOM.create('div', { class: 'has-text-centered pointer btn-add-answer' })
    const imagePlus = utils.DOM.createImage({ src: './images/plus-circle-1427-svgrepo-com.svg', title: 'Ajouter une question' })
    divImageInCenter.appendChild(imagePlus)
    divImageInCenter.onclick = async () => {
      // création des deux premières questions
      const newQuestion = qcm.createQuestion('<h3>Nouvelle question</h3>')
      newQuestion.addAnwser('')
      newQuestion.addAnwser('')
      newQuestion.save()
      qcm.save()
      container.appendChild(await displayQuestionEditor(newQuestion, qcm.questionsList.length - 1, qcm, qcms, ''))
    }
    dom.appendChild(divImageInCenter)
    /** setTimeout(() => {
      utils.image.calculateSizeInEm('questions-list')
      utils.image.makeEditable('qm-qcm-editor')
    }, 300) */
    setQuestionFontSize()
  }
}

export function setQuestionFontSize (): void {
  const questionsContainer = document.querySelector('#questions-list > .container') as HTMLElement
  const oneQuestion = document.querySelector('#questions-list > .container .question') as HTMLElement
  if (questionsContainer !== null && oneQuestion !== null) {
    const width = oneQuestion.getBoundingClientRect().width
    const pixelSize = width / textToQuestionWidthFactor
    questionsContainer.style.fontSize = String(pixelSize) + 'px'
    utils.image.defaultPixelSize = pixelSize
  }
}

export function QCMList (qcms: QcmList): void {
  if (qcms === undefined) return
  const dom = utils.DOM.getById('section-qcms-0')
  if (dom !== null) {
    dom.innerHTML = ''
    qcms.getMiniatures().then(miniatures => {
      for (const [index, question] of miniatures.entries()) {
        dom.appendChild(createQcmCard(qcms, index, question))
      }
      renderLatex('section-qcms-0')
      setQCMCardsFontSize()
    }).catch(err => { console.error('Erreur récupération miniatures', err) })
  }
}

export function setQCMCardsFontSize (): void {
  const questionContainers = document.querySelectorAll<HTMLElement>('#qcms-list .question-container')
  for (const questionContainer of Array.from(questionContainers)) {
    const width = questionContainer.getBoundingClientRect().width
    const pixelSize = width / textToQuestionWidthFactor
    questionContainer.style.fontSize = String(pixelSize) + 'px'
    utils.image.defaultPixelSize = pixelSize
  }
}

export function createQcmCard (qcms: QcmList, index: number, question: Question) {
  const id = qcms.list[index][0]
  const title = qcms.list[index][1]
  const article = utils.DOM.create('article', { class: 'card m-4' })
  const divMedia = utils.DOM.create('div', { class: 'media mb-4' })
  const divMediaLeft = utils.DOM.create('div', { class: 'media-left' })
  const iconMedia = utils.DOM.create('i', { class: 'ri-file-line title is-3' })
  divMediaLeft.appendChild(iconMedia)
  divMedia.appendChild(divMediaLeft)
  const divMediaContent = utils.DOM.create('div', { class: 'media-content' })
  const paragraphTitle = utils.DOM.create('p', { class: 'title', text: title })
  divMediaContent.appendChild(paragraphTitle)
  // const paragraphSubtitle = utils.DOM.create('p', { class: 'subtitle', text: 'mots clé' })
  // divMediaContent.appendChild(paragraphSubtitle)
  divMedia.appendChild(divMediaContent)
  article.appendChild(divMedia)
  const divContent = utils.DOM.create('div', { class: 'card-content p-4' })
  const divQuestionContainer = utils.DOM.create('div', { class: 'question-container' })
  divContent.appendChild(divQuestionContainer)
  const divQuestion = utils.DOM.create('div', { class: 'question' })
  if (question !== undefined) {
    if (!isNaN(question.textSize)) divQuestion.style.fontSize = String(question.textSize) + 'em'
    divQuestion.classList.add(question.displayMode)
    const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type })
    const $divHeader = utils.DOM.create('div')
    $divHeader.innerHTML = question.content
    questionHeader.appendChild($divHeader)
    const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type }) as HTMLOListElement
    const answersList = [...question.answers]
    if (question.shuffleMode) utils.array.shuffle(answersList)
    for (const answer of answersList) {
      const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
      const $divAnswer = utils.DOM.create('div')
      $divAnswer.innerHTML = answer.content
      answerContent.appendChild($divAnswer)
      if (answer.isCorrect) { answerContent.classList.add('is-correct') }
      answersContainer.appendChild(answerContent)
    }
    divQuestion.appendChild(questionHeader)
    divQuestion.appendChild(answersContainer)
  }
  divQuestionContainer.appendChild(divQuestion)
  article.appendChild(divContent)
  const footer = utils.DOM.create('footer', { class: 'card-footer' })
  const footerEdit = utils.DOM.createAnchor({ class: 'card-footer-item' })
  footerEdit.innerHTML = '<i class="ri-edit-line"></i>'
  footerEdit.title = 'Modifier'
  footerEdit.onclick = () => {
    Qcm.load(id).then(async e => {
      storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: id })
      await QCMQuestionsList(title, e, qcms, index)
    })
      .catch((e) => {
        alert('Erreur lors du chargement du QCM')
        console.warn(e)
        // if (qcms.removeQcmReference(index)) this.QCMList(qcms)
      })
  }
  footer.appendChild(footerEdit)
  const footerCopy = utils.DOM.createAnchor({ class: 'card-footer-item' })
  footerCopy.innerHTML = '<i class="ri-file-copy-line"></i>'
  footerCopy.title = 'Dupliquer'
  footerCopy.onclick = () => {
    Qcm.load(id).then(qcm => {
      qcm.copy().then(newQcm => {
        newQcm.save()
        qcms.list.push([newQcm.id, newQcm.name, newQcm.questionsList[0], newQcm.questionsList.length])
        qcms.save()
        QCMList(qcms)
      }).catch(err => { console.error('Errur de copie', err) })
    })
      .catch(() => { return false })
  }
  footer.appendChild(footerCopy)
  const footerDownload = utils.DOM.createAnchor({ class: 'card-footer-item' })
  footerDownload.innerHTML = '<i class="ri-file-download-line"></i>'
  footerDownload.title = 'Exporter'
  footerDownload.onclick = async () => {
    const qcm = await Qcm.load(id)
    const content = await qcm.export()
    const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
    try {
      utils.file.download(blob, qcm.name + '.txt')
    } catch (err) {
      console.warn('oupsi export qcm !', err)
    }
  }
  footer.appendChild(footerDownload)
  const footerDelete = utils.DOM.createAnchor({ class: 'card-footer-item' })
  footerDelete.innerHTML = '<i class="ri-delete-bin-line"></i>'
  footerDelete.title = 'Supprimer'
  footerDelete.onclick = async () => {
    if (confirm('Vous allez supprimer le qcm \n' + title + '\nConfirmez-vous ?')) {
      await qcms.deleteQcmById(id)
      qcms.save()
      QCMList(qcms)
    }
  }
  footer.appendChild(footerDelete)
  article.appendChild(footer)
  return article
}

export function setQCMQuestionFontSize (): void {
  let questionsContainer = document.querySelector('#qcm-container') as HTMLElement
  if (questionsContainer !== null) {
    const boundingBox = questionsContainer.getBoundingClientRect()
    const width = Math.min(boundingBox.width - 40, (boundingBox.height - 60) * 4 / 3)
    questionsContainer.style.fontSize = String(width / textToQuestionWidthFactor) + 'px'
  }
  questionsContainer = document.querySelector('#qcm-container0') as HTMLElement
  if (questionsContainer !== null) {
    const boundingBox = questionsContainer.getBoundingClientRect()
    const width = Math.min(boundingBox.width - 40, (boundingBox.height - 60) * 4 / 3)
    questionsContainer.style.fontSize = String(width / textToQuestionWidthFactor) + 'px'
  }
}
