import { describe, it, expect } from 'vitest'
import { parseGitUrl, decodeBase64Utf8, entriesFromGithubContents, entriesFromGitlabTree } from './git'

describe('parseGitUrl', () => {
  it('reconnaît un dépôt GitHub sans branche', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: '', basePath: '' })
  })

  it('reconnaît un dossier GitHub avec branche', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm/tree/main/quatrieme'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: 'main', basePath: 'quatrieme' })
  })

  it('reconnaît un fichier GitHub (blob) et retient son dossier parent', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm/blob/main/dossier/qcm.md'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: 'main', basePath: 'dossier' })
  })

  it('reconnaît un fichier GitHub (blob) à la racine du dépôt', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm/blob/main/qcm.md'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: 'main', basePath: '' })
  })

  it('reconnaît un dossier GitLab, y compris sur une forge tierce', () => {
    expect(parseGitUrl('https://forge.apps.education.fr/sebc/qcm/-/tree/main/quatrieme'))
      .toEqual({ provider: 'gitlab', host: 'forge.apps.education.fr', repo: 'sebc/qcm', ref: 'main', basePath: 'quatrieme' })
  })

  it('reconnaît un fichier GitLab (blob) et retient son dossier parent', () => {
    expect(parseGitUrl('https://forge.apps.education.fr/sebc/qcm/-/blob/main/dossier/qcm.md'))
      .toEqual({ provider: 'gitlab', host: 'forge.apps.education.fr', repo: 'sebc/qcm', ref: 'main', basePath: 'dossier' })
  })

  it('reconnaît un fichier GitLab (blob) à la racine du dépôt', () => {
    expect(parseGitUrl('https://forge.apps.education.fr/sebc/qcm/-/blob/main/qcm.md'))
      .toEqual({ provider: 'gitlab', host: 'forge.apps.education.fr', repo: 'sebc/qcm', ref: 'main', basePath: '' })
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

describe('entriesFromGithubContents', () => {
  it('convertit fichiers et dossiers', () => {
    const reponse = [
      { name: 'quatrieme', path: 'qcm/quatrieme', type: 'dir', size: 0 },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', type: 'file', size: 421 }
    ]
    expect(entriesFromGithubContents(reponse)).toEqual([
      { name: 'quatrieme', path: 'qcm/quatrieme', isFolder: true, size: 0, lastModified: '' },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', isFolder: false, size: 421, lastModified: '' }
    ])
  })

  it('conserve les noms accentués', () => {
    const reponse = [{ name: 'énoncés', path: 'qcm/énoncés', type: 'dir', size: 0 }]
    expect(entriesFromGithubContents(reponse)).toEqual([
      { name: 'énoncés', path: 'qcm/énoncés', isFolder: true, size: 0, lastModified: '' }
    ])
  })

  it('renvoie une liste vide si la réponse n’est pas un tableau', () => {
    expect(entriesFromGithubContents({ message: 'Not Found' })).toEqual([])
  })
})

describe('entriesFromGitlabTree', () => {
  it('convertit fichiers et dossiers', () => {
    const reponse = [
      { name: 'quatrieme', path: 'qcm/quatrieme', type: 'tree' },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', type: 'blob' }
    ]
    expect(entriesFromGitlabTree(reponse)).toEqual([
      { name: 'quatrieme', path: 'qcm/quatrieme', isFolder: true, size: 0, lastModified: '' },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', isFolder: false, size: 0, lastModified: '' }
    ])
  })

  it('renvoie une liste vide si la réponse n’est pas un tableau', () => {
    expect(entriesFromGitlabTree({ message: 'error' })).toEqual([])
  })
})
