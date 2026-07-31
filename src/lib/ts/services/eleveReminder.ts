// Rappel espacé (courbe de l'oubli) pour l'historique élève — voir
// EleveHistory.svelte. Purement dérivé de l'historique des tentatives déjà
// stocké (eleveStorage.ts) : aucune table dédiée, le calendrier est
// recalculé par relecture chronologique à chaque affichage.
import type { EleveAttempt } from './eleveStorage'

// J+1, J+7, J+1 mois, J+6 mois.
export const REMINDER_STAGE_DAYS = [1, 7, 30, 180]

// Fenêtre de tolérance après l'échéance de chaque palier pendant laquelle
// une révision compte encore comme « faite à temps » (fait avancer la
// courbe). Au-delà, la révision est trop tardive : l'élève a eu le temps
// d'oublier, la courbe repart de zéro comme sur une mauvaise note.
const REMINDER_TOLERANCE_DAYS = [1, 3, 7, 15]

const DAY_MS = 24 * 60 * 60 * 1000

// Note sur 3, même formule que EleveStars.svelte (cohérence avec ce que
// l'élève voit affiché) : sous 2 étoiles, la courbe repart de zéro.
const REMINDER_MIN_RATING = 2

function ratingOf (attempt: EleveAttempt): number {
  return attempt.total > 0 ? (attempt.score / attempt.total) * 3 : 0
}

interface ReminderState { anchor: number, stageIndex: number }

// Relit les tentatives d'un même QCM dans l'ordre chronologique pour
// reconstruire l'état courant de la courbe (date d'ancrage + palier atteint) :
// - une note < 2 remet le palier à J+1 (ancrage = cette tentative) ;
// - une note >= 2 arrivant avant l'échéance (révision "en plus") ne change
//   rien au calendrier ;
// - une note >= 2 arrivant à l'échéance ou dans sa fenêtre de tolérance
//   (« fait à temps ») fait avancer d'un palier (ancrage = cette tentative),
//   plafonné à J+6 mois ;
// - une note >= 2 arrivant après la tolérance (trop tard) remet le palier à
//   J+1, comme une mauvaise note : le délai laissé le temps d'oublier.
function computeReminderState (attemptsForQcm: EleveAttempt[]): ReminderState | null {
  if (attemptsForQcm.length === 0) return null
  const sorted = [...attemptsForQcm].sort((a, b) => a.date - b.date)
  let anchor = sorted[0].date
  let stageIndex = 0
  for (let i = 1; i < sorted.length; i++) {
    const attempt = sorted[i]
    const dueDate = anchor + REMINDER_STAGE_DAYS[stageIndex] * DAY_MS
    const toleranceDeadline = dueDate + REMINDER_TOLERANCE_DAYS[stageIndex] * DAY_MS
    if (ratingOf(attempt) < REMINDER_MIN_RATING || attempt.date > toleranceDeadline) {
      stageIndex = 0
      anchor = attempt.date
    } else if (attempt.date >= dueDate) {
      stageIndex = Math.min(stageIndex + 1, REMINDER_STAGE_DAYS.length - 1)
      anchor = attempt.date
    }
  }
  return { anchor, stageIndex }
}

export interface ReminderDisplay {
  stageIndex: number
  overdue: boolean
  daysLeft: number // arrondi au jour supérieur, >= 1 si !overdue
}

export function reminderDisplay (attemptsForQcm: EleveAttempt[], now = Date.now()): ReminderDisplay | null {
  const state = computeReminderState(attemptsForQcm)
  if (state === null) return null
  const dueDate = state.anchor + REMINDER_STAGE_DAYS[state.stageIndex] * DAY_MS
  const overdue = now >= dueDate
  const daysLeft = Math.max(1, Math.ceil((dueDate - now) / DAY_MS))
  return { stageIndex: state.stageIndex, overdue, daysLeft }
}
