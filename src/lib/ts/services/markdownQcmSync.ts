import Qcm from '../models/qcm.js'
import Question from '../models/question.js'
import Answer from '../models/answer.js'
import { compileMarkdownQcm, type ParsedQcm, type ParsedQuestion } from './markdownQcm.js'

// Persiste un document QCMCam-Markdown dans un Qcm existant, en préservant les
// _id de Question déjà persistées : Session._questions référence des ids de
// questions pour l'historique des statistiques (cf CLAUDE.md, "Markdown QCM
// editor") - un simple "tout supprimer / tout recréer" à chaque sauvegarde
// orphelinerait les sessions passées. Les questions sont appariées par
// POSITION (index dans le document) : la question à l'index i réutilise
// l'_id de la question déjà à l'index i dans qcm.questionsList, s'il y en a
// une. Les questions en trop (positions au-delà de ce que le document
// contient désormais) sont supprimées ; celles en plus sont créées.

function applyParsedQuestion (question: Question, parsed: ParsedQuestion): void {
  question.content = parsed.content
  question.shuffleMode = parsed.shuffleMode
  question.multipleAnswerMode = parsed.multipleAnswerMode
  question.timedMode = parsed.timedMode
  question.duration = parsed.duration
  question.displayMode = parsed.displayMode
  question.textSize = parsed.textSize
  question.answers = parsed.answers.map(parsedAnswer => {
    const answer = new Answer(parsedAnswer.content)
    answer.isCorrect = parsedAnswer.isCorrect
    return answer
  })
}

/**
 * Compile `source` et synchronise le résultat dans `qcm` (nom, questions,
 * réponses), puis persiste tout (qcm.save() + Question.save() de chacune).
 * Ne bloque jamais sur les erreurs de compilation (question sans réponse
 * correcte, etc.) - ce sont des avertissements affichés dans l'aperçu de
 * l'éditeur (cf renderMarkdownPreview), pas des conditions de blocage de la
 * sauvegarde, cohérent avec la permissivité de l'éditeur classique existant
 * (ex. Question.addAnwser se contente d'une alert() au-delà de 4 réponses).
 */
export async function syncMarkdownQcm (qcm: Qcm, source: string): Promise<ParsedQcm> {
  const parsed = compileMarkdownQcm(source)
  qcm.markdownSource = source
  if (parsed.name !== undefined && parsed.name !== '') qcm.name = parsed.name
  qcm.coloredAnswers = parsed.coloredAnswers

  const existingQuestions = await qcm.loadQuestions()
  const newQuestionsList: number[] = []

  for (let index = 0; index < parsed.questions.length; index++) {
    const parsedQuestion = parsed.questions[index]
    const existing = existingQuestions[index]
    if (existing !== undefined) {
      applyParsedQuestion(existing, parsedQuestion)
      await existing.save()
      newQuestionsList.push(existing.id)
    } else {
      const question = new Question('')
      applyParsedQuestion(question, parsedQuestion)
      await question.init()
      newQuestionsList.push(question.id)
    }
  }

  for (let index = parsed.questions.length; index < existingQuestions.length; index++) {
    Question.delete(existingQuestions[index].id)
  }

  qcm.questionsList = newQuestionsList
  await qcm.save()
  return parsed
}
