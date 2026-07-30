import { get } from 'svelte/store'
import DOMPurify from 'dompurify'
import { hideModal, showModal } from './modal'
import { config, currentAction, currentQcm, currentQcm2, currentView } from './store'
import utils from './utils'
import type { RawQcmV1Question } from './nextcloudClient'

export const textToQuestionWidthFactor = 27.302

export interface PreviewAnswer {
  content: string
  isCorrect: boolean
}

export interface PreviewQuestion {
  content: string
  displayMode: string
  answers: PreviewAnswer[]
}

const V1_ANSWER_LETTER_INDEX: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 }

/**
 * Convertit le format v1 de QCMCam (voir RawQcmV1Question dans
 * nextcloudClient.ts) vers la forme générique de prévisualisation, sans
 * rien persister — mêmes règles d'extraction que Question.importQcmV1()
 * (question.ts) : les réponses sont les `<li>` du HTML de `question`
 * (retiré du contenu affiché une fois extraites), les bonnes réponses
 * indiquées séparément par les lettres A-D de `reponse`. Utilisé pour la
 * prévisualisation d'un fichier v1 dans la bibliothèque Nextcloud
 * (LibraryPreview.svelte) — l'import réel passe toujours par
 * Qcm.import()/Question.importQcmV1(), cette fonction ne fait que
 * reproduire le même résultat visuellement avant que l'enseignant décide
 * d'importer.
 */
export function parseQcmV1ToPreview (questions: RawQcmV1Question[]): PreviewQuestion[] {
  return questions.map((raw) => {
    const container = document.createElement('div')
    container.innerHTML = raw.question
    const answers: PreviewAnswer[] = []
    container.querySelectorAll('li').forEach((li) => {
      answers.push({ content: li.innerHTML, isCorrect: false })
    })
    container.querySelectorAll('ol').forEach((ol) => { ol.remove() })
    const correctLetters = typeof raw.reponse === 'string' ? raw.reponse.split(',') : []
    for (const letter of correctLetters) {
      const index = V1_ANSWER_LETTER_INDEX[letter.trim()]
      if (index !== undefined && answers[index] !== undefined) answers[index].isCorrect = true
    }
    return { content: container.innerHTML, displayMode: 'classic', answers }
  })
}

// Contenu autorisé pour la prévisualisation d'un QCM distant (voir
// sanitizePreviewHtml ci-dessous) : le strict nécessaire pour du texte
// enrichi (mise en forme CKEditor/Markdown + le <span class="math-tex">
// que renderLatex() (katex.ts) consomme ensuite) — ni script, ni iframe,
// ni gestionnaire d'événement, ni attribut style.
const PREVIEW_ALLOWED_TAGS = [
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'span',
  'a', 'img', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'code', 'pre'
]
const PREVIEW_ALLOWED_ATTR = ['href', 'src', 'alt', 'title', 'class']

/**
 * Assainit un fragment HTML avant injection via {@html} dans la
 * prévisualisation d'un QCM Nextcloud — contrairement au contenu d'un QCM
 * créé localement (toujours issu de CKEditor/l'éditeur Markdown de cette
 * même appli, donc de confiance), le contenu ici provient d'un fichier
 * tiers récupéré sur un partage public que n'importe qui peut créer sur
 * une instance de la liste blanche du proxy : sans cette étape, un
 * `_content`/`_answer._content` du type `<img src=x onerror=...>` s'exécute
 * dans l'origine de l'application dès l'ouverture de l'aperçu, avant même
 * que l'enseignant ait décidé d'importer quoi que ce soit.
 */
function sanitizePreviewHtml (html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: PREVIEW_ALLOWED_TAGS,
    ALLOWED_ATTR: PREVIEW_ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false
  })
}

/**
 * Rendu HTML read-only d'une liste de questions, pour la prévisualisation
 * d'un QCM avant import (bibliothèque Nextcloud, voir LibraryPreview.svelte)
 * — le QCM n'existe encore que sous forme de JSON brut récupéré à distance,
 * pas encore persisté/instancié en vraies classes Question/Answer, d'où une
 * entrée générique plutôt que Question[]. Réutilise volontairement la même
 * structure/les mêmes classes que renderMarkdownPreview() (markdownQcm.ts) et
 * slidePopulate() (Show.svelte) : `.question.<displayMode> > header.question-
 * content > div` + `ol.answers > li.answer.is-correct`, des classes globales
 * définies dans src/styles/question.css, pour un rendu identique à ce que la
 * classe verra en diaporama une fois le QCM importé. Le contenu texte
 * (`question.content`/`answer.content`) est d'origine distante et non
 * fiable : passé par sanitizePreviewHtml() avant concaténation, voir
 * sa documentation ci-dessus.
 */
export function renderQuestionsPreview (questions: PreviewQuestion[]): string {
  const parts: string[] = []
  questions.forEach((question, index) => {
    const displayMode = question.displayMode !== '' ? question.displayMode : 'classic'
    parts.push('<div class="library-preview-question">')
    parts.push('<div class="library-preview-label">Question ' + String(index + 1) + '</div>')
    parts.push('<div class="question ' + displayMode + ' showCorrectAnswers">')
    parts.push('<header class="question-content text"><div>' + sanitizePreviewHtml(question.content) + '</div></header>')
    parts.push('<ol class="answers text">')
    question.answers.forEach(answer => {
      parts.push('<li class="answer text' + (answer.isCorrect ? ' is-correct' : '') + '">' + sanitizePreviewHtml(answer.content) + '</li>')
    })
    parts.push('</ol>')
    parts.push('</div>') // .question
    parts.push('</div>') // .library-preview-question
  })
  if (questions.length === 0) {
    parts.push('<p class="library-preview-empty">Aucune question dans ce QCM.</p>')
  }
  return parts.join('\n')
}

export async function displayQcmEditor (): Promise<void> {
  showModal('waitAction')
  currentView.set('qcm')
  currentAction.set('edit')
  setTimeout(() => {
    hideModal(document.getElementById('waitAction'))
  }, 1500)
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
