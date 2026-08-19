// Unification des 4 formats de QCM (qcmcam2, qcmcam1, Markdown, Aiken) pour
// le lecteur autonome élève — voir library/qcmContent.ts#validateQcmContent
// pour la détection/le parsing en lecture seule (sans persistance Dexie),
// déjà réutilisé tel quel ici.
//
// Volontairement un type dédié plutôt qu'une extension de PreviewQuestion
// (qcm.ts) : PreviewQuestion reste la forme minimale attendue par
// renderQuestionsPreview()/LibraryPreview.svelte (rendu passif), l'élargir
// forcerait cet appelant à fournir des champs (shuffleMode,
// multipleAnswerMode) dont il n'a pas besoin.
import type { QcmPreviewData } from './library/qcmContent'
// Importé depuis qcmPreview.ts (module pur) et non qcm.ts : qcm.ts dépend de
// store.ts/modal.ts (état de l'appli enseignant), qui n'ont rien à faire
// dans le bundle du lecteur autonome élève (eleve.html) — voir qcmPreview.ts.
import { parseQcmV1ToPreview } from './qcmPreview'
import utils from './utils'

export interface EleveAnswer {
  content: string
  isCorrect: boolean
}

export interface EleveQuestion {
  content: string
  displayMode: string
  shuffleMode: boolean
  multipleAnswerMode: boolean
  // [] => diapo d'information (CLAUDE.md : "0 ans = slide info"), hors scoring
  answers: EleveAnswer[]
}

export function toEleveQuestions (data: QcmPreviewData): EleveQuestion[] {
  if (data.format === 'qcmcam2') {
    return data.raw.questions.map((question) => {
      const answers = question._answers.map((answer) => ({ content: answer._content, isCorrect: answer._isCorrect }))
      return {
        content: question._content,
        displayMode: question._displayMode,
        // Défauts alignés sur Question (question.ts:37-38) : shuffle
        // autorisé par défaut, réponse multiple déduite du nombre de
        // bonnes réponses si le champ est absent (vieux export).
        shuffleMode: question._shuffleMode ?? true,
        multipleAnswerMode: question._multipleAnswerMode ?? (answers.filter((a) => a.isCorrect).length > 1),
        answers
      }
    })
  }
  if (data.format === 'qcmcam1') {
    // Format legacy : jamais eu de notion de shuffle/réponse multiple
    // dédiée (RawQcmV1Question ne les porte pas) — mêmes défauts que
    // ci-dessus, déduits plutôt qu'affirmés.
    return parseQcmV1ToPreview(data.raw).map((question) => ({
      content: question.content,
      displayMode: question.displayMode,
      shuffleMode: true,
      multipleAnswerMode: question.answers.filter((a) => a.isCorrect).length > 1,
      answers: question.answers
    }))
  }
  // markdown / aiken : ParsedQuestion (markdownQcm.ts) porte déjà
  // shuffleMode/multipleAnswerMode nativement.
  return data.raw.questions.map((question) => ({
    content: question.content,
    displayMode: question.displayMode,
    shuffleMode: question.shuffleMode,
    multipleAnswerMode: question.multipleAnswerMode,
    answers: question.answers
  }))
}

export interface ShuffledAnswer extends EleveAnswer {
  originalIndex: number
}

// Mélange respectant question.shuffleMode — même pattern que
// QCMSelectionCard.svelte/Show.svelte (utils.array.shuffle, Fisher-Yates
// in-place). originalIndex conservé pour un scoring indépendant de l'ordre
// affiché.
export function shuffledAnswers (question: EleveQuestion): ShuffledAnswer[] {
  const withIndex = question.answers.map((answer, originalIndex) => ({ ...answer, originalIndex }))
  if (question.shuffleMode) utils.array.shuffle(withIndex)
  return withIndex
}

// Score une question : il faut cocher exactement les réponses isCorrect, ni
// plus ni moins (comparaison ensembliste stricte) — pas de barème partiel,
// cohérent avec l'absence de scoring partiel côté enseignant (Stats.svelte).
export function scoreAnswer (question: EleveQuestion, selectedOriginalIndexes: Set<number>): boolean {
  const correctIndexes = new Set(question.answers.map((a, i) => i).filter((i) => question.answers[i].isCorrect))
  if (correctIndexes.size !== selectedOriginalIndexes.size) return false
  for (const i of selectedOriginalIndexes) if (!correctIndexes.has(i)) return false
  return true
}

// Diapos d'information (answers.length === 0) exclues du score, même
// convention que renderMarkdownPreview() (markdownQcm.ts) pour la numérotation.
export function isScorable (question: EleveQuestion): boolean {
  return question.answers.length > 0
}
