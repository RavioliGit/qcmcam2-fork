import { describe, it, expect } from 'vitest'
import { detectSource, sourceId, libraryCacheKey, providerFor } from './registry'

describe('detectSource', () => {
  it('reconnaît un partage Apps Éducation comme nextcloud', () => {
    expect(detectSource('https://nuage.apps.education.fr/s/AbCd'))
      .toEqual({ provider: 'nextcloud', instance: 'nuage.apps.education.fr', token: 'AbCd' })
  })

  it('reconnaît un partage d’une instance tierce comme webdav', () => {
    expect(detectSource('https://cloud.exemple.fr/s/AbCd'))
      .toEqual({ provider: 'webdav', instance: 'cloud.exemple.fr', token: 'AbCd' })
  })

  it('renvoie null sur une URL non reconnue', () => {
    expect(detectSource('https://exemple.fr/un/dossier')).toBeNull()
  })
})

describe('sourceId', () => {
  it('garde le jeton comme identifiant WebDAV, pour ne pas invalider l’existant', () => {
    expect(sourceId({ provider: 'nextcloud', instance: 'nuage.apps.education.fr', token: 'AbCd' })).toBe('AbCd')
  })
})

describe('providerFor', () => {
  // Régression : addLibraryByLink() (libraries.ts) et sourceLabel()
  // (Library.svelte) doivent appeler providerFor(source).defaultName(source)
  // plutôt qu'un repli inline valant littéralement "github"/"gitlab" — sinon
  // deux bibliothèques GitHub ajoutées sans nom explicite portent toutes les
  // deux le nom « github », indistinguables dans la liste.
  it('defaultName() d’une bibliothèque GitHub ajoutée sans nom explicite vaut « user/repo »', () => {
    const source = detectSource('https://github.com/sebc/qcm')
    expect(source).not.toBeNull()
    if (source === null) return
    expect(providerFor(source).defaultName(source)).toBe('sebc/qcm')
  })
})

describe('libraryCacheKey', () => {
  it('distingue deux chemins de la même source', () => {
    const source = { provider: 'webdav', instance: 'cloud.exemple.fr', token: 'T' } as const
    expect(libraryCacheKey(source, 'a')).not.toBe(libraryCacheKey(source, 'b'))
  })
})
