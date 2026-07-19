import MarkdownIt from 'markdown-it'

// Parseur du dialecte "QCMCam-Markdown" décrit dans CLAUDE.md (section
// "Markdown QCM editor") : un document = un QCM, "##" délimite les questions,
// "- [ ]"/"- [x]" les réponses, "$...$"/"$$...$$" les maths.

export interface ParsedAnswer {
  content: string // HTML
  isCorrect: boolean
}

export interface ParsedQuestion {
  content: string // HTML
  answers: ParsedAnswer[]
  multipleAnswerMode: boolean
  timedMode: boolean
  duration: number
  shuffleMode: boolean
  errors: string[]
}

export interface ParsedQcm {
  name: string | undefined
  questions: ParsedQuestion[]
}

const md: MarkdownIt = new MarkdownIt({ html: false, breaks: false, linkify: true })

const MATH_PLACEHOLDER_PREFIX = 'MATH'
const MATH_PLACEHOLDER_SUFFIX = ''

function escapeHtml (str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Extrait les segments de maths ($$...$$ puis $...$) du texte source et les
 * remplace par des jetons opaques (caractères de zone d'usage privé Unicode,
 * qui ne veulent rien dire pour markdown-it et traversent donc son rendu sans
 * être altérés), en gardant le LaTeX d'origine de côté. C'est fait AVANT tout
 * passage dans markdown-it, précisément pour que son interpréteur d'emphase
 * (_..._, *...*) ne voie jamais le LaTeX brut et ne le corrompe pas.
 */
function extractMath (source: string): { text: string, mathSegments: string[] } {
  const mathSegments: string[] = []
  const withPlaceholders = source
    .replace(/\$\$([^$]+)\$\$/g, (_match, tex: string) => {
      const index = mathSegments.length
      mathSegments.push(tex.trim())
      return MATH_PLACEHOLDER_PREFIX + String(index) + MATH_PLACEHOLDER_SUFFIX
    })
    .replace(/\$([^$\n]+)\$/g, (_match, tex: string) => {
      const index = mathSegments.length
      mathSegments.push(tex.trim())
      return MATH_PLACEHOLDER_PREFIX + String(index) + MATH_PLACEHOLDER_SUFFIX
    })
  return { text: withPlaceholders, mathSegments }
}

/** Réinjecte, dans le HTML déjà rendu par markdown-it, les spans math-tex à la place des jetons */
function restoreMath (html: string, mathSegments: string[]): string {
  return html.replace(
    new RegExp(MATH_PLACEHOLDER_PREFIX + '(\\d+)' + MATH_PLACEHOLDER_SUFFIX, 'g'),
    (_match, indexStr: string) => {
      const tex = mathSegments[Number(indexStr)] ?? ''
      return '<span class="math-tex">' + escapeHtml(tex) + '</span>'
    }
  )
}

/** Rendu markdown → HTML d'un texte pouvant contenir des maths, en mode bloc (paragraphes autorisés) */
function renderBlock (text: string): string {
  const { text: withPlaceholders, mathSegments } = extractMath(text)
  return restoreMath(md.render(withPlaceholders), mathSegments)
}

/** Rendu markdown → HTML d'un texte pouvant contenir des maths, en mode ligne (pas de <p> englobant) */
function renderInline (text: string): string {
  const { text: withPlaceholders, mathSegments } = extractMath(text)
  return restoreMath(md.renderInline(withPlaceholders), mathSegments)
}

/**
 * Construit le HTML d'une question à partir de ses lignes de contenu : la
 * ligne de titre ("## Énoncé", 1re ligne) est enveloppée dans un <h3>, comme
 * le fait par défaut l'éditeur classique (QCMSelection.svelte : addQcm()
 * crée toute nouvelle question avec `<h3>Question 1</h3>`) - .question
 * header h3 a sa propre taille dans qcmcam.css, donc s'en écarter rendrait
 * les questions Markdown visuellement différentes des questions classiques
 * sans raison. Les lignes de contenu suivantes (question multi-lignes,
 * rare mais permis par la syntaxe) restent du markdown normal, en dehors du h3.
 */
function buildQuestionContent (contentLines: string[]): string {
  const [headingLine, ...bodyLines] = contentLines
  let html = '<h3>' + renderInline(headingLine ?? '') + '</h3>'
  const bodyText = bodyLines.join('\n').trim()
  if (bodyText !== '') html += renderBlock(bodyText)
  return html
}

interface HeadingMetadata {
  headingText: string
  timedMode: boolean
  duration: number
  shuffleMode: boolean
}

/** Extrait le suffixe optionnel {timer=30 shuffle=false} d'une ligne de titre de question */
function parseHeadingMetadata (headingLine: string): HeadingMetadata {
  const result: HeadingMetadata = { headingText: headingLine, timedMode: false, duration: 0, shuffleMode: true }
  const match = /\{([^}]*)\}\s*$/.exec(headingLine)
  if (match === null) return result
  result.headingText = headingLine.slice(0, match.index).trim()
  const pairs = match[1].trim().split(/[\s,]+/).filter(p => p.length > 0)
  for (const pair of pairs) {
    const [key, value] = pair.split('=')
    if (key === 'timer' && value !== undefined && !isNaN(Number(value))) {
      result.timedMode = true
      result.duration = Number(value)
    } else if (key === 'shuffle' && value !== undefined) {
      result.shuffleMode = value.trim().toLowerCase() !== 'false'
    }
  }
  return result
}

const ANSWER_LINE = /^-\s*\[([ xX])]\s*(.*)$/
const QUESTION_HEADING = /^##\s+(.*)$/
const QCM_TITLE = /^#\s+(.*)$/

/** Compile un document QCMCam-Markdown en structure prête à persister (Question/Answer) */
export function compileMarkdownQcm (source: string): ParsedQcm {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  let name: string | undefined
  let startIndex = 0

  // titre "# Nom du QCM" optionnel, uniquement en tête de document
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '') continue
    const titleMatch = QCM_TITLE.exec(lines[i])
    if (titleMatch !== null) {
      name = titleMatch[1].trim()
      startIndex = i + 1
    }
    break
  }

  const questions: ParsedQuestion[] = []
  let currentHeading: string | null = null
  let currentMeta: HeadingMetadata | null = null
  let contentLines: string[] = []
  let answerLines: string[] = []
  let answersStarted = false

  function flushQuestion (): void {
    if (currentHeading === null || currentMeta === null) return
    const errors: string[] = []
    const rawAnswers = answerLines.map(line => {
      const answerMatch = ANSWER_LINE.exec(line)
      return {
        isCorrect: answerMatch !== null && answerMatch[1].toLowerCase() === 'x',
        content: answerMatch !== null ? answerMatch[2].trim() : ''
      }
    })
    if (rawAnswers.length > 4) {
      errors.push('Plus de 4 réponses : les réponses au-delà de la 4e sont ignorées')
    }
    const keptAnswers = rawAnswers.slice(0, 4)
    const correctCount = keptAnswers.filter(a => a.isCorrect).length
    if (correctCount === 0) {
      errors.push('Aucune réponse correcte cochée ([x]) pour cette question')
    }
    questions.push({
      content: buildQuestionContent(contentLines),
      answers: keptAnswers.map(a => ({ content: renderInline(a.content), isCorrect: a.isCorrect })),
      multipleAnswerMode: correctCount > 1,
      timedMode: currentMeta.timedMode,
      duration: currentMeta.duration,
      shuffleMode: currentMeta.shuffleMode,
      errors
    })
  }

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i]
    const headingMatch = QUESTION_HEADING.exec(line)
    if (headingMatch !== null) {
      flushQuestion()
      const meta = parseHeadingMetadata(headingMatch[1].trim())
      currentHeading = meta.headingText
      currentMeta = meta
      contentLines = [meta.headingText]
      answerLines = []
      answersStarted = false
      continue
    }
    if (currentHeading === null) continue // texte avant la première question : ignoré
    const answerMatch = ANSWER_LINE.exec(line)
    if (answerMatch !== null) {
      answersStarted = true
      answerLines.push(line)
    } else if (!answersStarted) {
      contentLines.push(line)
    }
    // ligne non-réponse après le début des réponses : ignorée (v1)
  }
  flushQuestion()

  return { name, questions }
}

/**
 * Rendu HTML pour le volet "résultat" de l'éditeur : pas un rendu markdown
 * générique du texte brut (qui montrerait "[ ] Lyon" tel quel, sans grand
 * intérêt), mais le résultat RÉELLEMENT compilé par compileMarkdownQcm - les
 * mêmes questions/réponses que ce qui sera persisté. Réutilise volontairement
 * exactement la même structure/les mêmes classes que `slidePopulate()` dans
 * Show.svelte (`.question.<displayMode> > header.question-content > div` +
 * `ol.answers > li.answer.is-correct`) : ce sont des classes CSS globales,
 * non scopées au composant Show (qcmcam.css les définit sans ancêtre
 * `.qcm-container` obligatoire - la même base sert déjà aux cartes de
 * `#questions-list` dans l'éditeur classique), donc les réutiliser ici donne
 * gratuitement le même rendu visuel que ce que la classe verra en direct
 * dans le diaporama, sans dupliquer de CSS. `showCorrectAnswers` est ajouté
 * en permanence sur chaque carte (contrairement au diaporama où c'est un
 * bouton de révélation) : en train d'écrire son QCM, l'enseignant veut
 * toujours voir quelle réponse est marquée correcte.
 * N'est pas destiné à la persistance (compileMarkdownQcm sert à ça).
 * Le nom du QCM n'est volontairement pas affiché ici : il est déjà visible
 * dans la barre d'outils de l'éditeur (QCMEditionMarkdown.svelte) et dans le
 * document source lui-même (le "# Titre" que l'enseignant tape à gauche) - un
 * 3e affichage serait redondant.
 */
export function renderMarkdownPreview (source: string): string {
  const parsed = compileMarkdownQcm(source)
  const parts: string[] = []
  parsed.questions.forEach((question, index) => {
    parts.push('<div class="md-qcm-preview-question">')
    parts.push('<div class="md-qcm-preview-label">Question ' + String(index + 1) +
      (question.timedMode ? ' · ⏱ ' + String(question.duration) + ' s' : '') + '</div>')
    if (question.errors.length > 0) {
      parts.push('<div class="md-qcm-preview-errors">' + question.errors.map(e => escapeHtml(e)).join('<br>') + '</div>')
    }
    parts.push('<div class="question classic showCorrectAnswers">')
    parts.push('<header class="question-content text"><div>' + question.content + '</div></header>')
    parts.push('<ol class="answers text">')
    question.answers.forEach(answer => {
      parts.push('<li class="answer text' + (answer.isCorrect ? ' is-correct' : '') + '">' + answer.content + '</li>')
    })
    parts.push('</ol>')
    parts.push('</div>') // .question
    parts.push('</div>') // .md-qcm-preview-question
  })
  if (parsed.questions.length === 0) {
    parts.push('<p class="md-qcm-preview-empty">Aucune question détectée. Utilisez "## Énoncé" pour démarrer une question.</p>')
  }
  return parts.join('\n')
}
