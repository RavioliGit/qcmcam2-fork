// Résultats d'un sondage anonyme : une lettre par carte, par question, en
// mémoire volatile (rien n'est enregistré nulle part, c'est le principe de la
// page — cf. anonyme.html).
//
// Pourquoi PAS models/votes.ts, qui joue ce rôle dans l'appli enseignant :
//   - Votes.setQuestion() exige un objet Question, et models/question.ts
//     importe services/storage.js : construire un Question ferait entrer Dexie
//     dans les deux bundles anonymes, qui n'en ont aucun autre besoin ;
//   - tant que setQuestion() n'a pas été appelé, Votes.setAnswer() ignore
//     silencieusement TOUT vote — piège classique, sans objet ici ;
//   - son seuil _minVues = 4 est calibré pour une boucle à 97 ms, d'où le
//     rejeu ×5 des votes reçus par le réseau dans Show.svelte ; or
//     markerdetection.getResults() rend déjà des réponses seuillées
//     (fenêtre glissante, minVotes: 6) avec gestion du changement d'avis, donc toute la
//     validation nécessaire ici est faite en amont ;
//   - réponses multiples, historique +/-, indexation 1-based : sans usage ici
//     (une seule lettre par carte, aucune bonne réponse).
//
// Convention d'indexation : tout ce module manipule des ids ArUco bruts,
// 0-based, comme markerdetection.ts et le protocole scanProtocol.ts. Le +1 vers
// le numéro imprimé sur la carte n'a lieu qu'au rendu.

export type Letter = 'A' | 'B' | 'C' | 'D'
export const LETTERS: Letter[] = ['A', 'B', 'C', 'D']

/** Délai de grâce après complétude avant l'arrêt automatique du scan */
export const ANONYME_AUTO_STOP_DELAY_MS = 5000
/** Cadence de la boucle de scan du poste (identique au diaporama) */
export const ANONYME_TICK_MS = 97
/** detect() est coûteux en 4K : au plus un appel par tranche de ce délai */
export const ANONYME_DETECT_THROTTLE_MS = 200
/** Cadence de la boucle de scan du téléphone (identique à Scan.svelte) */
export const ANONYME_SCAN_INTERVAL_MS = 150

export function isLetter (value: unknown): value is Letter {
  return typeof value === 'string' && (LETTERS as string[]).includes(value)
}

export type LetterCounts = Record<Letter, number>

export function emptyCounts (): LetterCounts {
  return { A: 0, B: 0, C: 0, D: 0 }
}

export class AnonymeResults {
  /** question 0-based -> (id ArUco 0-based -> lettre) */
  private readonly byQuestion = new Map<number, Map<number, Letter>>()
  /**
   * Incrémenté à chaque mutation. Les composants Svelte en dépendent dans
   * leurs blocs réactifs : cette classe est mutable, donc `$:` ne se
   * recalculerait pas tout seul (cf. la règle « mutate array => $store = $store »
   * de CLAUDE.md, transposée ici).
   */
  version = 0

  ensure (question: number): Map<number, Letter> {
    let answers = this.byQuestion.get(question)
    if (answers === undefined) {
      answers = new Map<number, Letter>()
      this.byQuestion.set(question, answers)
      this.version += 1
    }
    return answers
  }

  /**
   * Fusionne un lot de réponses déjà validées (par markerdetection.getResults()
   * localement, ou par le téléphone via un message `votes`). Les orientations
   * indéterminées ('') sont ignorées. Idempotent : un même lot rejoué ne change
   * rien, une lettre différente écrase la précédente (changement d'avis).
   */
  merge (question: number, answers: Record<number, string>): boolean {
    const target = this.ensure(question)
    let changed = false
    for (const [key, value] of Object.entries(answers)) {
      if (!isLetter(value)) continue
      const id = Number(key)
      if (!Number.isFinite(id)) continue
      if (target.get(id) === value) continue
      target.set(id, value)
      changed = true
    }
    if (changed) this.version += 1
    return changed
  }

  answersOf (question: number): Map<number, Letter> {
    return this.byQuestion.get(question) ?? new Map<number, Letter>()
  }

  countsOf (question: number): LetterCounts {
    const counts = emptyCounts()
    this.answersOf(question).forEach((letter) => { counts[letter] += 1 })
    return counts
  }

  /** Sans argument : tout oublier (réglage « 0 question ») */
  clear (question?: number): void {
    if (question === undefined) this.byQuestion.clear()
    else this.byQuestion.delete(question)
    this.version += 1
  }
}

/** [0, 1, …, count-1] : ids ArUco attendus pour `count` participants */
export function expectedIdsFor (count: number): number[] {
  return Array.from({ length: count }, (_, i) => i)
}
