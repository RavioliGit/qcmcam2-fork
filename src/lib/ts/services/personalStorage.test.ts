import { describe, it, expect } from 'vitest'
import { parsePersonalUrl, withPassword, remakePersonalConfig } from './personalStorage'

describe('parsePersonalUrl', () => {
  it('reconnaît un lien de partage protégé', () => {
    expect(parsePersonalUrl('https://cloud.exemple.fr/s/AbCd'))
      .toEqual({ mode: 'share', instance: 'cloud.exemple.fr', token: 'AbCd' })
  })

  it('reconnaît une racine WebDAV comme un compte', () => {
    expect(parsePersonalUrl('https://cloud.exemple.fr/remote.php/dav/files/sebc/QCMCam/'))
      .toEqual({ mode: 'account', baseUrl: 'https://cloud.exemple.fr/remote.php/dav/files/sebc/QCMCam' })
  })

  it('refuse une adresse non https', () => {
    expect(parsePersonalUrl('http://cloud.exemple.fr/dav/')).toBeNull()
  })

  it('refuse une chaîne qui n’est pas une URL', () => {
    expect(parsePersonalUrl('mon nuage')).toBeNull()
  })
})

describe('withPassword', () => {
  it('complète un accès par compte avec identifiant et mot de passe', () => {
    const stocke = { mode: 'account', baseUrl: 'https://c.fr/dav', username: 'sebc' } as const
    expect(withPassword(stocke, 'motdepasse'))
      .toEqual({ mode: 'account', baseUrl: 'https://c.fr/dav', username: 'sebc', password: 'motdepasse' })
  })
})

describe('remakePersonalConfig', () => {
  it('remonte une configuration ancienne en mode partage', () => {
    const config = remakePersonalConfig({ shareUrl: 'https://n.apps.education.fr/s/AbCd', instance: 'n.apps.education.fr', token: 'AbCd' })
    expect(config).toEqual({
      url: 'https://n.apps.education.fr/s/AbCd',
      access: { mode: 'share', instance: 'n.apps.education.fr', token: 'AbCd' }
    })
  })

  it('renvoie null sur une configuration illisible', () => {
    expect(remakePersonalConfig({})).toBeNull()
  })
})
