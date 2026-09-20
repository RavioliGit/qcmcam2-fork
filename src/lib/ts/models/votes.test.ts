import { describe, it, expect } from 'vitest'
import Votes from './votes'
import Question from './question'

// Reproduit le relais scan smartphone (Show.svelte, onMessage 'votes') : le
// téléphone a déjà validé le changement d'avis via son propre accumulateur (temps
// réel écoulé), puis le poste rejoue la valeur reçue 5 fois en rafale synchrone
// (boucle for i<5, aucun délai réel entre les appels) pour retrouver le seuil
// _minVues sans attendre de nouveaux ticks caméra.
describe('Votes — changement d\'avis relayé par le scan smartphone', () => {
  it('accepte un changement de vote reçu du téléphone quand changeOpinion est autorisé', () => {
    const votes = new Votes([1])
    const question = new Question('')
    votes.setQuestion(0, question)

    for (let i = 0; i < 5; i++) votes.analyseAnswers({ 0: 'A' }, true, true)
    expect(votes.getAnswersOfQuestion(0)).toEqual({ A: 1 })

    for (let i = 0; i < 5; i++) votes.analyseAnswers({ 0: 'B' }, true, true)
    expect(votes.getAnswersOfQuestion(0)).toEqual({ B: 1 })
  })

  it('refuse le changement quand changeOpinion est faux, même en mode trusted', () => {
    const votes = new Votes([1])
    const question = new Question('')
    votes.setQuestion(0, question)

    for (let i = 0; i < 5; i++) votes.analyseAnswers({ 0: 'A' }, false, true)
    for (let i = 0; i < 5; i++) votes.analyseAnswers({ 0: 'B' }, false, true)
    expect(votes.getAnswersOfQuestion(0)).toEqual({ A: 1 })
  })
})
