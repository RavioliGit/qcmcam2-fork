import { describe, it, expect } from 'vitest'
import { remapSubgroups } from './subgroups'

describe('remapSubgroups', () => {
  it('traduit les anciens identifiants d’élèves vers les nouveaux', () => {
    const correspondance = new Map([[10, 41], [11, 42], [12, 43]])
    expect(remapSubgroups([[10, 12], [11]], correspondance))
      .toEqual({ subgroups: [[41, 43], [42]], missing: [] })
  })

  it('écarte et signale un identifiant sans élève correspondant', () => {
    const correspondance = new Map([[10, 41]])
    expect(remapSubgroups([[10, 99], []], correspondance))
      .toEqual({ subgroups: [[41], []], missing: [99] })
  })

  it('accepte des identifiants écrits en chaînes', () => {
    const correspondance = new Map([[10, 41]])
    expect(remapSubgroups([['10'] as unknown as number[], []], correspondance))
      .toEqual({ subgroups: [[41], []], missing: [] })
  })

  it('rend deux sous-groupes vides quand l’ancien fichier n’en a pas', () => {
    expect(remapSubgroups(undefined, new Map()))
      .toEqual({ subgroups: [[], []], missing: [] })
  })
})
