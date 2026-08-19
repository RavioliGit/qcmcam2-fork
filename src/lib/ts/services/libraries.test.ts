import { describe, it, expect } from 'vitest'
import { remakeLibraryEntry, extractDefaultBranch } from './libraries'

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

  it('rejette une source au nouveau format mais de fournisseur inconnu', () => {
    expect(remakeLibraryEntry({ name: 'X', source: { provider: 'dropbox', foo: 'bar' } })).toBeNull()
  })

  it('rejette une source de fournisseur connu à qui il manque un champ requis', () => {
    expect(remakeLibraryEntry({ name: 'X', source: { provider: 'nextcloud' } })).toBeNull()
    expect(remakeLibraryEntry({ name: 'X', source: { provider: 'nextcloud', instance: 'foo' } })).toBeNull()
    expect(remakeLibraryEntry({ name: 'X', source: { provider: 'github', host: 'github.com', repo: 'r' } })).toBeNull()
  })

  it('continue de relire une source valide au nouveau format (cas nominal)', () => {
    const source = { provider: 'nextcloud', instance: 'nuage.apps.education.fr', token: 'AbCd' }
    expect(remakeLibraryEntry({ name: 'Maths', source })).toEqual({
      id: 'AbCd',
      name: 'Maths',
      source,
      builtin: false
    })
  })
})

describe('extractDefaultBranch', () => {
  it('lit default_branch dans la réponse de l’API GitHub', () => {
    expect(extractDefaultBranch({ default_branch: 'main', name: 'qcm' })).toBe('main')
  })

  it('renvoie une chaîne vide si le champ est absent ou d’un autre type', () => {
    expect(extractDefaultBranch({ name: 'qcm' })).toBe('')
    expect(extractDefaultBranch({ default_branch: 42 })).toBe('')
  })

  it('renvoie une chaîne vide sur une réponse non exploitable', () => {
    expect(extractDefaultBranch(null)).toBe('')
    expect(extractDefaultBranch('erreur')).toBe('')
    expect(extractDefaultBranch(undefined)).toBe('')
  })
})
