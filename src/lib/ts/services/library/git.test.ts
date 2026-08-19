import { describe, it, expect } from 'vitest'
import { parseGitUrl, decodeBase64Utf8, entriesFromGithubContents, entriesFromGitlabTree, encodeGitPathSegments, githubContentsUrl, classifyGitStatus } from './git'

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

describe('encodeGitPathSegments', () => {
  it('encode un dièse dans un nom de dossier (QCM « Objectif #8 »)', () => {
    expect(encodeGitPathSegments('Objectif #8')).toBe('Objectif%20%238')
  })

  it('encode un dièse dans un nom de fichier tout en gardant les séparateurs', () => {
    expect(encodeGitPathSegments('qcm/Objectif #01.md')).toBe('qcm/Objectif%20%2301.md')
  })

  it('encode accents et espaces sans toucher aux séparateurs', () => {
    expect(encodeGitPathSegments('Vecteurs été 2026/qcm.md')).toBe('Vecteurs%20%C3%A9t%C3%A9%202026/qcm.md')
  })

  it('laisse un chemin vide inchangé', () => {
    expect(encodeGitPathSegments('')).toBe('')
  })
})

describe('githubContentsUrl', () => {
  it('encode le dossier « Objectif #8 » dans l’URL de listing', () => {
    expect(githubContentsUrl('sebc/qcm', 'main', 'Objectif #8'))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/Objectif%20%238?ref=main')
  })

  it('encode le fichier « Objectif #01.md » dans l’URL de lecture', () => {
    expect(githubContentsUrl('sebc/qcm', 'main', 'qcm/Objectif #01.md'))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/qcm/Objectif%20%2301.md?ref=main')
  })

  it('encode un dossier accentué avec espaces', () => {
    expect(githubContentsUrl('sebc/qcm', 'main', 'Vecteurs été 2026'))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/Vecteurs%20%C3%A9t%C3%A9%202026?ref=main')
  })

  it('omet le paramètre ref quand la branche est vide', () => {
    expect(githubContentsUrl('sebc/qcm', '', 'Objectif #8'))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/Objectif%20%238')
  })

  it('encode une branche contenant un séparateur (ex. release/2026) en %2F', () => {
    expect(githubContentsUrl('sebc/qcm', 'release/2026', ''))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/?ref=release%2F2026')
  })

  it('encode un point d’interrogation dans un nom de fichier', () => {
    expect(githubContentsUrl('sebc/qcm', 'main', 'Questions ? Réponses'))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/Questions%20%3F%20R%C3%A9ponses?ref=main')
  })

  it('encode une esperluette dans un nom de dossier', () => {
    expect(githubContentsUrl('sebc/qcm', 'main', 'Chimie & Physique'))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/Chimie%20%26%20Physique?ref=main')
  })

  it('encode un signe plus dans un nom de fichier', () => {
    expect(githubContentsUrl('sebc/qcm', 'main', 'QCM 1+1'))
      .toBe('https://api.github.com/repos/sebc/qcm/contents/QCM%201%2B1?ref=main')
  })
})

describe('classifyGitStatus', () => {
  it('404 → not-found', () => {
    expect(classifyGitStatus(404, null)).toBe('not-found')
  })

  it('429 → rate-limited (toujours, quel que soit le compteur)', () => {
    expect(classifyGitStatus(429, null)).toBe('rate-limited')
    expect(classifyGitStatus(429, '12')).toBe('rate-limited')
  })

  it('403 avec compteur à 0 → rate-limited', () => {
    expect(classifyGitStatus(403, '0')).toBe('rate-limited')
  })

  it('403 avec compteur non nul → network (pas un quota : dépôt privé ou autre refus)', () => {
    expect(classifyGitStatus(403, '12')).toBe('network')
  })

  it('403 sans en-tête de quota (absent) → network, jamais rate-limited', () => {
    expect(classifyGitStatus(403, null)).toBe('network')
  })

  it('autre code d’erreur (500) → network', () => {
    expect(classifyGitStatus(500, null)).toBe('network')
  })

  it('statut normal (200) → null (pas d’erreur)', () => {
    expect(classifyGitStatus(200, null)).toBeNull()
  })
})
