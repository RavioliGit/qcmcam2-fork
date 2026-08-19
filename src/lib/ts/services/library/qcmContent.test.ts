import { describe, it, expect } from 'vitest'
import { validateQcmContent } from './qcmContent'
import { LibraryError } from './types'

describe('validateQcmContent', () => {
  it('reconnaît un export qcmcam2', () => {
    const contenu = JSON.stringify({
      type: 'qcmcam2',
      qcm: { _name: 'Vecteurs' },
      questions: [{ _content: 'Question ?', _displayMode: 'normal', _answers: [{ _content: 'A', _isCorrect: true }] }]
    })
    const resultat = validateQcmContent(contenu)
    expect(resultat.format).toBe('qcmcam2')
    expect(resultat.name).toBe('Vecteurs')
  })

  it('refuse un qcmcam2 annoncé mais sans questions exploitables', () => {
    const contenu = JSON.stringify({ type: 'qcmcam2', qcm: { _name: 'X' }, questions: [{ pasUneQuestion: true }] })
    expect(() => validateQcmContent(contenu)).toThrow(LibraryError)
  })

  it('reconnaît le format v1 (objet à clés numériques) et prend le nom du fichier', () => {
    const contenu = JSON.stringify({ 0: { question: '<p>Q1</p>' }, 1: { question: '<p>Q2</p>' } })
    const resultat = validateQcmContent(contenu, 'ancien-qcm.json')
    expect(resultat.format).toBe('qcmcam1')
    expect(resultat.name).toBe('ancien-qcm')
  })

  it('reconnaît le Markdown QCMCam', () => {
    const contenu = '# Mon titre\n\n## Question ?\n\n- [x] Vrai\n- [ ] Faux\n'
    const resultat = validateQcmContent(contenu)
    expect(resultat.format).toBe('markdown')
  })

  it('rejette un contenu qui ne ressemble à aucun format', () => {
    expect(() => validateQcmContent('bonjour')).toThrow(LibraryError)
  })
})
