import { describe, it, expect } from 'vitest'
import { remakeLibraryEntry } from './libraries'

describe('remakeLibraryEntry', () => {
  it('remonte une entrée ancienne (sans provider) en source nextcloud', () => {
    const entree = remakeLibraryEntry({ name: 'Maths', instance: 'nuage.apps.education.fr', token: 'AbCd' })
    expect(entree).toEqual({
      id: 'AbCd',
      name: 'Maths',
      source: { provider: 'nextcloud', instance: 'nuage.apps.education.fr', token: 'AbCd' },
      builtin: false
    })
  })

  it('remonte une entrée ancienne d’instance tierce en source webdav', () => {
    const entree = remakeLibraryEntry({ name: 'Perso', instance: 'cloud.exemple.fr', token: 'XyZ' })
    expect(entree?.source).toEqual({ provider: 'webdav', instance: 'cloud.exemple.fr', token: 'XyZ' })
  })

  it('relit une entrée déjà au nouveau format', () => {
    const source = { provider: 'webdav', instance: 'cloud.exemple.fr', token: 'XyZ' }
    expect(remakeLibraryEntry({ name: 'Perso', source })?.source).toEqual(source)
  })

  it('ignore une entrée illisible plutôt que de faire échouer toute la liste', () => {
    expect(remakeLibraryEntry({ name: 'Cassée' })).toBeNull()
    expect(remakeLibraryEntry(null)).toBeNull()
  })
})
