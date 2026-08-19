import MarkdownIt from 'markdown-it'

// Parseur du dialecte "QCMCam-Markdown" décrit dans CLAUDE.md (section
// "Markdown QCM editor") : un document = un QCM, "##" délimite les questions,
// "- [ ]"/"- [x]" les réponses, "$...$"/"$$...$$" les maths.

export interface ParsedAnswer {
  content: string // HTML
  isCorrect: boolean
}

export type DisplayMode = 'classic' | 'imageAbove' | 'imageAside' | 'imagesInAnswers' | 'answerWithoutContent'

export interface ParsedQuestion {
  content: string // HTML
  answers: ParsedAnswer[]
  multipleAnswerMode: boolean
  timedMode: boolean
  duration: number
  shuffleMode: boolean
  displayMode: DisplayMode
  textSize: number
  errors: string[]
}

export interface ParsedQcm {
  name: string | undefined
  coloredAnswers: boolean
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
 * header h3 a sa propre taille dans styles/question.css, donc s'en écarter rendrait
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

const DISPLAY_MODES: DisplayMode[] = ['classic', 'imageAbove', 'imageAside', 'imagesInAnswers', 'answerWithoutContent']

/**
 * Extrait le suffixe optionnel "{clé=valeur clé2=valeur2 flag}" en fin de
 * ligne (titre de QCM ou de question) : une clé sans "=" vaut "true" (flag),
 * ex. "{colored}". Générique - chaque appelant (titre de QCM, titre de
 * question) n'utilise que les clés qui le concernent et ignore les autres.
 */
function extractMetadataBlock (line: string): { text: string, meta: Record<string, string> } {
  const match = /\{([^}]*)\}\s*$/.exec(line)
  if (match === null) return { text: line, meta: {} }
  const text = line.slice(0, match.index).trim()
  const meta: Record<string, string> = {}
  const pairs = match[1].trim().split(/[\s,]+/).filter(p => p.length > 0)
  for (const pair of pairs) {
    const [key, value] = pair.split('=')
    meta[key] = value ?? 'true'
  }
  return { text, meta }
}

interface HeadingMetadata {
  headingText: string
  timedMode: boolean
  duration: number
  shuffleMode: boolean
  displayMode: DisplayMode
  textSize: number
  error: string | undefined
}

/** Interprète le bloc {timer=N shuffle=false zoom=N disposition=...} d'une ligne de titre de question */
function parseHeadingMetadata (headingLine: string): HeadingMetadata {
  const { text, meta } = extractMetadataBlock(headingLine)
  const result: HeadingMetadata = {
    headingText: text,
    timedMode: false,
    duration: 0,
    shuffleMode: true,
    displayMode: 'classic',
    textSize: 1,
    error: undefined
  }
  if (meta.timer !== undefined && !isNaN(Number(meta.timer))) {
    result.timedMode = true
    result.duration = Number(meta.timer)
  }
  if (meta.shuffle !== undefined) {
    result.shuffleMode = meta.shuffle.toLowerCase() !== 'false'
  }
  if (meta.zoom !== undefined && !isNaN(Number(meta.zoom))) {
    result.textSize = Number(meta.zoom)
  }
  if (meta.disposition !== undefined) {
    if ((DISPLAY_MODES as string[]).includes(meta.disposition)) {
      result.displayMode = meta.disposition as DisplayMode
    } else {
      result.error = 'disposition inconnue "' + meta.disposition + '" (valeurs possibles : ' + DISPLAY_MODES.join(', ') + ')'
    }
  }
  return result
}

const ANSWER_LINE = /^-\s*\[([ xX])]\s*(.*)$/
const QUESTION_HEADING = /^##\s+(.*)$/
const QCM_TITLE = /^#\s+(.*)$/

// Détecte un document QCMCam-Markdown avant de tenter de le compiler — utilisé par
// Qcm.import()/library/qcmContent.ts pour distinguer ce format texte des autres (JSON
// qcmcam1/qcmcam2, Aiken) une fois qu'un essai de JSON.parse a échoué. La présence
// d'une ligne de réponse "- [ ]"/"- [x]" suffit : c'est une syntaxe propre à ce
// dialecte, qu'aucun des autres formats pris en charge ne produit.
export function looksLikeMarkdownQcm (source: string): boolean {
  return /^\s*-\s*\[[ xX]]/m.test(source)
}

/** Compile un document QCMCam-Markdown en structure prête à persister (Question/Answer) */
export function compileMarkdownQcm (source: string): ParsedQcm {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  let name: string | undefined
  let coloredAnswers = false
  let startIndex = 0

  // titre "# Nom du QCM {colored}" optionnel, uniquement en tête de document
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '') continue
    const titleMatch = QCM_TITLE.exec(lines[i])
    if (titleMatch !== null) {
      const { text, meta } = extractMetadataBlock(titleMatch[1].trim())
      name = text
      coloredAnswers = meta.colored !== undefined && meta.colored.toLowerCase() !== 'false'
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
    if (currentMeta.error !== undefined) errors.push(currentMeta.error)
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
    // Aucune ligne "- [ ]"/"- [x]" du tout (pas seulement aucune cochée) : diapo
    // d'information plutôt que question invalide — un titre "##" suivi de texte
    // normal, sans la moindre réponse, sert à informer la classe sans rien
    // demander (cf CLAUDE.md). Ne pas confondre avec "des réponses existent mais
    // aucune n'est cochée", qui reste une vraie erreur de question.
    if (rawAnswers.length > 0 && correctCount === 0) {
      errors.push('Aucune réponse correcte cochée ([x]) pour cette question')
    }
    questions.push({
      content: buildQuestionContent(contentLines),
      answers: keptAnswers.map(a => ({ content: renderInline(a.content), isCorrect: a.isCorrect })),
      multipleAnswerMode: correctCount > 1,
      timedMode: currentMeta.timedMode,
      duration: currentMeta.duration,
      shuffleMode: currentMeta.shuffleMode,
      displayMode: currentMeta.displayMode,
      textSize: currentMeta.textSize,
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

  return { name, coloredAnswers, questions }
}

/**
 * Rendu HTML pour le volet "résultat" de l'éditeur : pas un rendu markdown
 * générique du texte brut (qui montrerait "[ ] Lyon" tel quel, sans grand
 * intérêt), mais le résultat RÉELLEMENT compilé par compileMarkdownQcm - les
 * mêmes questions/réponses que ce qui sera persisté. Réutilise volontairement
 * exactement la même structure/les mêmes classes que `slidePopulate()` dans
 * Show.svelte (`.question.<displayMode> > header.question-content > div` +
 * `ol.answers > li.answer.is-correct`) : ce sont des classes CSS globales,
 * non scopées au composant Show (styles/question.css les définit sans ancêtre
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
  // Une diapo d'info (aucune ligne "- [ ]"/"- [x]", cf flushQuestion ci-dessus) ne
  // compte pas dans la numérotation "Question N" — même convention que le diaporama
  // réel (Show.svelte, computeQuestionNumero), pour que l'aperçu de l'éditeur montre
  // la numérotation que la classe verra effectivement.
  let questionNumber = 0
  parsed.questions.forEach((question) => {
    const isInfoSlide = question.answers.length === 0
    if (!isInfoSlide) questionNumber++
    const meta = [
      question.timedMode ? '⏱ ' + String(question.duration) + ' s' : null,
      !question.shuffleMode ? 'non mélangé' : null,
      question.displayMode !== 'classic' ? question.displayMode : null
    ].filter(m => m !== null)
    parts.push('<div class="md-qcm-preview-question">')
    parts.push('<div class="md-qcm-preview-label">' + (isInfoSlide ? 'Diapo d\'info' : 'Question ' + String(questionNumber)) +
      (meta.length > 0 ? ' · ' + meta.join(' · ') : '') + '</div>')
    if (question.errors.length > 0) {
      parts.push('<div class="md-qcm-preview-errors">' + question.errors.map(e => escapeHtml(e)).join('<br>') + '</div>')
    }
    const questionClasses = 'question ' + question.displayMode + ' showCorrectAnswers' +
      (parsed.coloredAnswers ? ' colored' : '') + (isInfoSlide ? ' info-slide' : '')
    parts.push('<div class="' + questionClasses + '" style="font-size: ' + String(question.textSize) + 'em">')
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
