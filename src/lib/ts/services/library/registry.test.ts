import { describe, it, expect } from 'vitest'
import { detectSource, sourceId, libraryCacheKey } from './registry'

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

describe('libraryCacheKey', () => {
  it('distingue deux chemins de la même source', () => {
    const source = { provider: 'webdav', instance: 'cloud.exemple.fr', token: 'T' } as const
    expect(libraryCacheKey(source, 'a')).not.toBe(libraryCacheKey(source, 'b'))
  })
})
