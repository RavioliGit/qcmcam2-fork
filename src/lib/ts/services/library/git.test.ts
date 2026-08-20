import { describe, it, expect } from 'vitest'
import { parseGitUrl, decodeBase64Utf8, gitlabCandidateFromUrl, gitlabProjectUrl, entriesFromGithubContents, entriesFromGitlabTree, encodeGitPathSegments, githubContentsUrl, classifyGitStatus, listPath } from './git'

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

// list() calcule le chemin interrogé via listPath(source.basePath, path) —
// path venant toujours de entry.path (LibraryBrowser.svelte, onEntryClick),
// un chemin ABSOLU déjà préfixé par basePath, sauf à la racine (path === '')
// où aucune entrée n'existe encore pour le fournir. Ces tests couvrent le
// trou qui avait laissé passer le bug : aucun test n'exerçait avant cela un
// basePath non vide combiné à une descente de plusieurs niveaux.
describe('listPath', () => {
  it('racine d’une bibliothèque ajoutée à la racine du dépôt (basePath vide)', () => {
    expect(listPath('', '')).toBe('')
  })

  it('racine d’une bibliothèque ajoutée sur un sous-dossier (basePath non vide)', () => {
    expect(listPath('qcm', '')).toBe('qcm')
  })

  it('descend d’un niveau : le chemin absolu de l’entrée est utilisé tel quel, jamais recollé à basePath', () => {
    expect(listPath('qcm', 'qcm/quatrieme')).toBe('qcm/quatrieme')
  })

  it('descend de deux niveaux : pas de duplication de basePath', () => {
    expect(listPath('qcm', 'qcm/quatrieme/vecteurs')).toBe('qcm/quatrieme/vecteurs')
  })
})

describe('list() GitHub — chemin final interrogé (régression du re-préfixage)', () => {
  it('construit l’URL sans dupliquer basePath à deux niveaux de profondeur', () => {
    const source = { basePath: 'qcm', path: 'qcm/quatrieme/vecteurs' }
    const url = githubContentsUrl('sebc/depot', 'main', listPath(source.basePath, source.path))
    expect(url).toBe('https://api.github.com/repos/sebc/depot/contents/qcm/quatrieme/vecteurs?ref=main')
  })
})

describe('list() GitLab — chemin final interrogé (régression du re-préfixage)', () => {
  it('construit l’URL sans dupliquer basePath à deux niveaux de profondeur', () => {
    const chemin = encodeURIComponent(listPath('qcm', 'qcm/quatrieme/vecteurs'))
    const url = `https://gitlab.com/api/v4/projects/${encodeURIComponent('sebc/depot')}/repository/tree?path=${chemin}&ref=${encodeURIComponent('main')}&per_page=100`
    expect(url).toBe('https://gitlab.com/api/v4/projects/sebc%2Fdepot/repository/tree?path=qcm%2Fquatrieme%2Fvecteurs&ref=main&per_page=100')
  })
})

describe('get() — lecture d’un fichier dans un sous-dossier (path déjà absolu, jamais re-préfixé)', () => {
  it('githubContentsUrl reçoit le chemin de fichier tel quel, cohérent avec listPath', () => {
    // get(source, path) n'appelle jamais listPath ni basePath : path est déjà
    // le chemin absolu du fichier (entry.path), exactement comme pour list()
    // après correction. Les deux doivent produire la même URL pour le même
    // chemin.
    const cheminFichier = 'qcm/quatrieme/vecteurs.md'
    expect(githubContentsUrl('sebc/depot', 'main', cheminFichier))
      .toBe('https://api.github.com/repos/sebc/depot/contents/qcm/quatrieme/vecteurs.md?ref=main')
    expect(githubContentsUrl('sebc/depot', 'main', listPath('qcm', cheminFichier)))
      .toBe(githubContentsUrl('sebc/depot', 'main', cheminFichier))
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

describe('gitlabCandidateFromUrl', () => {
  it('accepte l’adresse nue d’un dépôt sur une forge quelconque', () => {
    expect(gitlabCandidateFromUrl('https://forge.apps.education.fr/qcmcam/qcmbank'))
      .toEqual({ host: 'forge.apps.education.fr', repo: 'qcmcam/qcmbank' })
  })

  it('accepte gitlab.com', () => {
    expect(gitlabCandidateFromUrl('https://gitlab.com/groupe/projet'))
      .toEqual({ host: 'gitlab.com', repo: 'groupe/projet' })
  })

  it('accepte les sous-groupes imbriqués', () => {
    expect(gitlabCandidateFromUrl('https://gitlab.com/groupe/sous/projet')?.repo).toBe('groupe/sous/projet')
  })

  it('tolère une barre oblique finale', () => {
    expect(gitlabCandidateFromUrl('https://gitlab.com/groupe/projet/')?.repo).toBe('groupe/projet')
  })

  it('ignore paramètres et ancre', () => {
    expect(gitlabCandidateFromUrl('https://gitlab.com/groupe/projet?ref=x#readme')?.repo).toBe('groupe/projet')
  })

  it('refuse github.com, déjà reconnu par parseGitUrl', () => {
    expect(gitlabCandidateFromUrl('https://github.com/sebc/qcm')).toBeNull()
  })

  it('refuse une adresse non https', () => {
    expect(gitlabCandidateFromUrl('http://gitlab.com/groupe/projet')).toBeNull()
  })

  it('refuse un chemin trop court pour être un projet', () => {
    expect(gitlabCandidateFromUrl('https://gitlab.com/groupe')).toBeNull()
  })

  it('refuse une adresse déjà porteuse du marqueur GitLab', () => {
    expect(gitlabCandidateFromUrl('https://gitlab.com/groupe/projet/-/tree/main')).toBeNull()
  })

  it('refuse un lien de partage WebDAV', () => {
    expect(gitlabCandidateFromUrl('https://cloud.exemple.fr/s/AbCd')).toBeNull()
  })

  it('ne lève jamais, même sur une chaîne qui n’est pas une adresse', () => {
    expect(gitlabCandidateFromUrl('pas une url')).toBeNull()
    expect(gitlabCandidateFromUrl('')).toBeNull()
  })
})

describe('gitlabProjectUrl', () => {
  it('encode entièrement le chemin du projet, séparateurs compris', () => {
    expect(gitlabProjectUrl('forge.apps.education.fr', 'qcmcam/qcmbank'))
      .toBe('https://forge.apps.education.fr/api/v4/projects/qcmcam%2Fqcmbank')
  })

  it('encode les caractères spéciaux d’un nom de projet', () => {
    expect(gitlabProjectUrl('gitlab.com', 'groupe/projet été'))
      .toBe('https://gitlab.com/api/v4/projects/groupe%2Fprojet%20%C3%A9t%C3%A9')
  })
})
