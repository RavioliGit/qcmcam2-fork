import { describe, it, expect } from 'vitest'
import { parseShareUrl, normalizeDavPath } from './webdav'
import { LibraryError } from './types'

describe('parseShareUrl', () => {
  it('extrait instance et jeton d’un lien de partage', () => {
    expect(parseShareUrl('https://nuage.apps.education.fr/s/AbCd1234'))
      .toEqual({ instance: 'nuage.apps.education.fr', token: 'AbCd1234' })
  })

  it('accepte un lien avec chemin supplémentaire après le jeton', () => {
    expect(parseShareUrl('https://cloud.exemple.fr/s/XyZ/download?path=/a'))
      .toEqual({ instance: 'cloud.exemple.fr', token: 'XyZ' })
  })

  it('renvoie null sur une URL sans jeton de partage', () => {
    expect(parseShareUrl('https://cloud.exemple.fr/remote.php/dav/files/sebc/')).toBeNull()
  })

  it('renvoie null sur une chaîne qui n’est pas une URL', () => {
    expect(parseShareUrl('nuage.apps.education.fr')).toBeNull()
  })
})

describe('normalizeDavPath', () => {
  it('retire les barres obliques de début et de fin', () => {
    expect(normalizeDavPath('/Dossier/QCM/')).toBe('Dossier/QCM')
  })

  it('réduit les barres obliques répétées', () => {
    expect(normalizeDavPath('a//b')).toBe('a/b')
  })

  it('accepte un chemin vide', () => {
    expect(normalizeDavPath('')).toBe('')
  })

  it('refuse tout segment de remontée', () => {
    expect(() => normalizeDavPath('a/../../etc/passwd')).toThrow(LibraryError)
  })

  it('refuse une remontée en tout début de chemin', () => {
    expect(() => normalizeDavPath('../secrets')).toThrow(LibraryError)
  })
})
