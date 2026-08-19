// Rendu HTML read-only d'un QCM, SANS RIEN PERSISTER — utilisé par
// LibraryPreview.svelte (aperçu enseignant avant import) ET par le lecteur
// autonome élève (eleveQcm.ts/EleveQuiz.svelte, voir CLAUDE.md).
//
// Volontairement extrait de qcm.ts (qui importe store.ts/modal.ts, l'état
// de l'appli enseignant) : ce module ne dépend que de DOMPurify et de types
// purs, pour que le bundle élève (eleve.html, isolé de l'appli enseignant
// par construction) ne traîne pas tout store.ts avec lui via une simple
// importation de sanitizePreviewHtml()/parseQcmV1ToPreview().
import DOMPurify from 'dompurify'
import type { RawQcmV1Question } from './library/qcmContent'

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
 * library/qcmContent.ts) vers la forme générique de prévisualisation, sans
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
 * Assainit un fragment HTML avant injection via {@html} — que ce soit dans
 * la prévisualisation enseignant (LibraryPreview.svelte) ou dans le
 * lecteur élève (EleveQuiz.svelte) : contrairement au contenu d'un QCM créé
 * localement (toujours issu de CKEditor/l'éditeur Markdown de cette même
 * appli, donc de confiance), le contenu ici provient d'un fichier tiers
 * récupéré sur un partage public que n'importe qui peut créer sur une
 * instance de la liste blanche du proxy : sans cette étape, un
 * `_content`/`_answer._content` du type `<img src=x onerror=...>` s'exécute
 * dans l'origine de l'application dès l'ouverture, avant même que
 * l'enseignant ait décidé d'importer quoi que ce soit, ou que l'élève ait
 * répondu à quoi que ce soit.
 */
export function sanitizePreviewHtml (html: string): string {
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
