import { describe, it, expect } from 'vitest'
import { parseGitUrl, decodeBase64Utf8 } from './git'

describe('parseGitUrl', () => {
  it('reconnaît un dépôt GitHub sans branche', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: '', basePath: '' })
  })

  it('reconnaît un dossier GitHub avec branche', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm/tree/main/quatrieme'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: 'main', basePath: 'quatrieme' })
  })

  it('reconnaît un dossier GitLab, y compris sur une forge tierce', () => {
    expect(parseGitUrl('https://forge.apps.education.fr/sebc/qcm/-/tree/main/quatrieme'))
      .toEqual({ provider: 'gitlab', host: 'forge.apps.education.fr', repo: 'sebc/qcm', ref: 'main', basePath: 'quatrieme' })
  })

  it('reconnaît un sous-groupe GitLab', () => {
    const result = parseGitUrl('https://gitlab.com/groupe/sous/projet/-/tree/main')
    expect(result && 'repo' in result ? result.repo : null).toBe('groupe/sous/projet')
  })

  it('renvoie null sur une URL WebDAV', () => {
    expect(parseGitUrl('https://cloud.exemple.fr/s/AbCd')).toBeNull()
  })

  it('renvoie null sur un hôte inconnu sans marqueur GitLab', () => {
    expect(parseGitUrl('https://exemple.fr/sebc/qcm')).toBeNull()
  })
})

describe('decodeBase64Utf8', () => {
  it('restitue les accents', () => {
    // « Élève » encodé en UTF-8 puis en base64
    expect(decodeBase64Utf8('w4lsw6h2ZQ==')).toBe('Élève')
  })

  it('ignore les retours à la ligne insérés par l\'API GitHub', () => {
    expect(decodeBase64Utf8('w4ls\nw6h2ZQ==')).toBe('Élève')
  })
})
