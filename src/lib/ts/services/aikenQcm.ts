import type { ParsedQcm, ParsedQuestion } from './markdownQcm.js'

// Parseur du format Aiken (import uniquement — contrairement au Markdown, il n'y a
// pas d'éditeur Aiken dédié dans l'appli : un QCM importé dans ce format devient un
// QCM 'qcmcam2' classique, éditable ensuite via l'éditeur CKEditor habituel, cf
// Qcm.import()). Une question = un bloc de lignes non vides : l'énoncé (une ou
// plusieurs lignes), puis des options "A. texte"/"B. texte"/... (max 4, le format
// n'autorise pas plus), puis une ligne "ANSWER: <lettre>" désignant l'unique bonne
// réponse — le format Aiken ne permet pas les réponses multiples. Les blocs sont
// séparés par une ou plusieurs lignes vides.
//
// Exemple :
//   What is the capital of France?
//   A. Berlin
//   B. London
//   C. Paris
//   D. Madrid
//   ANSWER: C

const ANSWER_OPTION_LINE = /^([A-Da-d])[.)]\s*(.*)$/m
const ANSWER_KEY_LINE = /^ANSWER\s*:\s*([A-Da-d])\s*$/im
const MAX_ANSWERS = 4

function escapeHtml (str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// Détecte un contenu Aiken avant de tenter de le compiler — utilisé par
// Qcm.import()/library/qcmContent.ts une fois le Markdown et le JSON écartés. La
// présence conjointe d'au moins une ligne d'option ("A. ...") et d'une ligne
// "ANSWER: <lettre>" suffit à distinguer ce format sans ambiguïté avec les autres
// formats déjà pris en charge (aucun ne produit ces deux motifs ensemble).
export function looksLikeAiken (source: string): boolean {
  return ANSWER_KEY_LINE.test(source) && ANSWER_OPTION_LINE.test(source)
}

export function parseAikenQcm (source: string): ParsedQcm {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const questions: ParsedQuestion[] = []

  let questionLines: string[] = []
  let options: Array<{ letter: string, text: string }> = []
  let answerLetter: string | undefined

  function flush (): void {
    if (questionLines.length === 0 && options.length === 0 && answerLetter === undefined) return
    const questionText = questionLines.join(' ').trim()
    if (questionText === '' && options.length === 0) {
      // bloc parasite (lignes vides en trop entre deux questions) : rien à signaler
      questionLines = []
      options = []
      answerLetter = undefined
      return
    }
    const errors: string[] = []
    if (options.length > MAX_ANSWERS) {
      errors.push('Plus de 4 réponses : les réponses au-delà de la 4e sont ignorées')
    }
    const kept = options.slice(0, MAX_ANSWERS)
    const answers = kept.map(option => ({
      content: escapeHtml(option.text),
      isCorrect: answerLetter !== undefined && option.letter.toUpperCase() === answerLetter.toUpperCase()
    }))
    if (answerLetter === undefined || !answers.some(a => a.isCorrect)) {
      errors.push('Aucune réponse correcte identifiée (ligne "ANSWER: <lettre>" manquante ou incohérente)')
    }
    questions.push({
      content: '<h3>' + escapeHtml(questionText) + '</h3>',
      answers,
      multipleAnswerMode: false, // le format Aiken ne permet pas les réponses multiples
      timedMode: false,
      duration: 0,
      shuffleMode: true,
      displayMode: 'classic',
      textSize: 1,
      errors
    })
    questionLines = []
    options = []
    answerLetter = undefined
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (line === '') {
      flush()
      continue
    }
    const answerKeyMatch = ANSWER_KEY_LINE.exec(line)
    if (answerKeyMatch !== null) {
      answerLetter = answerKeyMatch[1]
      continue
    }
    const optionMatch = ANSWER_OPTION_LINE.exec(line)
    if (optionMatch !== null) {
      options.push({ letter: optionMatch[1], text: optionMatch[2].trim() })
      continue
    }
    if (options.length === 0) {
      // toujours dans l'énoncé (avant la 1re option) : celui-ci peut tenir sur
      // plusieurs lignes
      questionLines.push(line)
    }
    // ligne inattendue après le début des options : ignorée (permissif, comme le
    // reste des parseurs de cette appli, cf ANSWER_LINE/QUESTION_HEADING dans
    // markdownQcm.ts)
  }
  flush()

  return { name: undefined, coloredAnswers: false, questions }
}
