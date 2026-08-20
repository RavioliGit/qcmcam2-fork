import { LibraryError, type LibraryEntry, type LibraryErrorKind, type LibraryProvider, type LibrarySource } from './types'
import { t } from '../i18n'

function dirName (path: string): string {
  const index = path.lastIndexOf('/')
  return index === -1 ? '' : path.slice(0, index)
}

// GitHub : /owner/repo[/tree/<ref>/<dossier>] ou /owner/repo/blob/<ref>/<fichier>
// GitLab : /groupe[/sous-groupe…]/projet/-/tree/<ref>[/<dossier>] ou
// .../-/blob/<ref>/<fichier> — le segment « /-/ » est le seul marqueur fiable,
// un hôte GitLab pouvant être n'importe quelle forge auto-hébergée (dont
// forge.apps.education.fr).
// Une adresse « blob » vise un fichier précis, copiée telle quelle depuis
// l'interface web par l'enseignant : le dossier de bibliothèque retenu est
// alors le dossier parent du fichier, jamais le fichier lui-même.
export function parseGitUrl (url: string): LibrarySource | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch (e) {
    return null
  }
  const chemin = parsed.pathname.replace(/^\/+/, '').replace(/\/+$/, '')
  if (chemin === '') return null

  if (parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com') {
    const segments = chemin.split('/')
    if (segments.length < 2) return null
    const repo = segments.slice(0, 2).join('/')
    const forme = segments[2]
    if (forme !== 'tree' && forme !== 'blob') {
      return { provider: 'github' as const, host: 'github.com', repo, ref: '', basePath: '' }
    }
    const ref = segments[3] ?? ''
    const reste = segments.slice(4).join('/')
    const basePath = forme === 'blob' ? dirName(reste) : reste
    return { provider: 'github' as const, host: 'github.com', repo, ref, basePath }
  }

  let marqueur = '/-/tree/'
  let separateur = chemin.indexOf(marqueur)
  if (separateur === -1) {
    marqueur = '/-/blob/'
    separateur = chemin.indexOf(marqueur)
  }
  if (separateur === -1) return null
  const repo = chemin.slice(0, separateur)
  const reste = chemin.slice(separateur + marqueur.length).split('/')
  if (repo === '' || reste[0] === undefined || reste[0] === '') return null
  const cheminRestant = reste.slice(1).join('/')
  const basePath = marqueur === '/-/blob/' ? dirName(cheminRestant) : cheminRestant
  return {
    provider: 'gitlab' as const,
    host: parsed.hostname,
    repo,
    ref: reste[0],
    basePath
  }
}

// L'API GitHub renvoie le contenu des fichiers en base64. atob() produit une
// chaîne d'unités de code latin-1 : la relire telle quelle détruit tout
// caractère non ASCII, et les QCM sont en français. Il faut donc repasser par
// les octets avant de décoder en UTF-8.
export function decodeBase64Utf8 (b64: string): string {
  const binaire = atob(b64.replace(/\s/g, ''))
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8').decode(octets)
}

// L'API GitLab ne renseigne ni taille ni date dans l'arborescence, et l'API
// GitHub ne donne pas de date : les deux champs restent vides plutôt que
// d'inventer une valeur. L'interface les affiche déjà comme facultatifs.
export function entriesFromGithubContents (json: unknown): LibraryEntry[] {
  if (!Array.isArray(json)) return []
  return json.map((brut: { name?: unknown, path?: unknown, type?: unknown, size?: unknown }) => ({
    name: typeof brut.name === 'string' ? brut.name : '',
    path: typeof brut.path === 'string' ? brut.path : '',
    isFolder: brut.type === 'dir',
    size: typeof brut.size === 'number' ? brut.size : 0,
    lastModified: ''
  }))
}

export function entriesFromGitlabTree (json: unknown): LibraryEntry[] {
  if (!Array.isArray(json)) return []
  return json.map((brut: { name?: unknown, path?: unknown, type?: unknown }) => ({
    name: typeof brut.name === 'string' ? brut.name : '',
    path: typeof brut.path === 'string' ? brut.path : '',
    isFolder: brut.type === 'tree',
    size: 0,
    lastModified: ''
  }))
}

// Classification pure du statut HTTP en nature d'erreur, extraite pour être
// testée sans mock de fetch. `rateLimitRemaining` est l'en-tête
// x-ratelimit-remaining de GitHub (absent chez GitLab, qui n'en a pas besoin
// puisqu'il annonce le quota par un 429 dédié). null = pas d'erreur.
//
// Le cas 403 sans compteur à 0 (dépôt privé, dépôt supprimé, ou tout autre
// refus GitHub non lié au quota) doit impérativement retomber en dehors de
// 'rate-limited' : l'annoncer comme un dépassement de quota enverrait
// l'enseignant attendre une heure pour rien alors que le problème est
// ailleurs (repli sur le message réseau générique, cf. fetchGit).
export function classifyGitStatus (status: number, rateLimitRemaining: string | null): LibraryErrorKind | null {
  if (status === 404) return 'not-found'
  // Quota épuisé : GitHub répond 403 avec un compteur à zéro, GitLab 429.
  // Message dédié, sinon l'utilisateur croit à une panne réseau et réessaie
  // en boucle, ce qui ne fait qu'entretenir le blocage — une salle
  // informatique entière peut partager la même adresse IP publique.
  if (status === 429 || (status === 403 && rateLimitRemaining === '0')) return 'rate-limited'
  if (status < 200 || status >= 300) return 'network'
  return null
}

// Contrairement à WebDAV, ces appels partent directement du navigateur vers
// l'API de l'hébergeur, sans passer par le proxy PHP : GitHub et GitLab
// autorisent le cross-origin, et le proxy est mutualisé entre tous les
// utilisateurs de QCMCam. Le faire transiter par lui ferait porter le quota,
// compté par adresse IP, par cette seule adresse — épuisée en permanence.
async function fetchGit (url: string): Promise<Response> {
  let reponse: Response
  try {
    reponse = await fetch(url, { headers: { Accept: 'application/json' } })
  } catch (e) {
    throw new LibraryError('network', t('library.error.network'))
  }
  const kind = classifyGitStatus(reponse.status, reponse.headers.get('x-ratelimit-remaining'))
  if (kind === 'not-found') throw new LibraryError('not-found', t('library.error.repoNotFound'))
  if (kind === 'rate-limited') throw new LibraryError('rate-limited', t('library.error.rateLimited'))
  if (kind === 'network') throw new LibraryError('network', t('library.error.network'))
  return reponse
}

// Chemin réellement interrogé par list(). `path` vient toujours de
// entry.path (LibraryBrowser.svelte, onEntryClick → load(entry.path)) : un
// chemin ABSOLU renvoyé par l'API GitHub/GitLab, déjà préfixé par basePath —
// jamais un chemin relatif à basePath qu'il faudrait lui recoller. Seule la
// racine de la bibliothèque (path === '') n'a par construction aucun chemin
// absolu à fournir, d'où le repli sur basePath. Extraite en fonction pure
// pour être testée sans mock de fetch ; get() applique déjà cette même règle
// (path utilisé tel quel, sans re-préfixage).
export function listPath (basePath: string, path: string): string {
  return path !== '' ? path : basePath
}

// Encode chaque segment d'un chemin indépendamment, en préservant les « / »
// de séparation — jamais le chemin entier d'un bloc, sinon les séparateurs
// deviendraient eux-mêmes `%2F` et l'API ne verrait plus qu'un seul segment
// au lieu d'une hiérarchie de dossiers. Nécessaire car les QCM de ce projet
// se nomment couramment « Objectif #8 » ou « Copie de Objectif #8 » : un `#`
// non encodé démarre une ancre d'URL et tronque silencieusement le chemin
// envoyé à l'API, un `?` ferait de même avec la chaîne de requête.
export function encodeGitPathSegments (path: string): string {
  return path.split('/').filter((segment) => segment !== '').map(encodeURIComponent).join('/')
}

// URL d'API GitHub pour lister un dossier ou lire un fichier (même
// endpoint « contents »). Extraite en fonction pure exportée pour être
// testée sans mock de fetch : owner/repo et chemin sont encodés segment par
// segment, la branche l'est comme valeur de paramètre de requête (où un
// éventuel « / » de branche doit au contraire être encodé en `%2F`, ce que
// fait déjà encodeURIComponent sur une valeur entière).
export function githubContentsUrl (repo: string, ref: string, path: string): string {
  const parametre = ref === '' ? '' : `?ref=${encodeURIComponent(ref)}`
  return `https://api.github.com/repos/${encodeGitPathSegments(repo)}/contents/${encodeGitPathSegments(path)}${parametre}`
}

// Adresse « nue » d'un dépôt GitLab, telle qu'on la copie dans la barre du
// navigateur : https://<forge>/<groupe>[/<sous-groupe>…]/<projet>. Contrairement
// à GitHub, dont l'hôte est connu d'avance, une forge GitLab peut vivre sur
// n'importe quel domaine — rien dans l'adresse ne permet donc de l'affirmer, et
// c'est pourquoi parseGitUrl() n'accepte que la forme portant le marqueur
// « /-/ ». Cette fonction se contente d'extraire un *candidat* ; c'est la sonde
// gitlabProjectUrl() ci-dessous qui tranche, en demandant à l'hôte s'il connaît
// ce projet. Elle exclut ce qu'un autre fournisseur reconnaît déjà (github.com,
// liens de partage /s/, adresses portant « /-/ ») pour ne jamais lui voler son tour.
export function gitlabCandidateFromUrl (url: string): { host: string, repo: string } | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch (e) {
    return null
  }
  if (parsed.protocol !== 'https:') return null
  if (parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com') return null
  const chemin = parsed.pathname.replace(/^\/+/, '').replace(/\/+$/, '')
  if (chemin === '' || chemin.includes('/-/')) return null
  if (/(^|\/)s\/[A-Za-z0-9]+$/.test(chemin)) return null
  const segments = chemin.split('/').filter((segment) => segment !== '')
  // Un projet GitLab vit toujours sous au moins un groupe : deux segments au
  // minimum. Un seul segment est une page de groupe ou d'utilisateur, pas un dépôt.
  if (segments.length < 2) return null
  return { host: parsed.hostname, repo: segments.join('/') }
}

// URL d'API pour interroger un projet GitLab. Ici le chemin du projet est
// encodé **en entier**, séparateurs « / » compris (donc en `%2F`) : l'API GitLab
// attend l'identifiant du projet comme une valeur unique, à l'inverse de l'API
// GitHub qui veut une vraie hiérarchie de segments.
export function gitlabProjectUrl (host: string, repo: string): string {
  return `https://${host}/api/v4/projects/${encodeURIComponent(repo)}`
}

// Demande à l'hôte s'il connaît ce projet. Une réponse exploitable prouve à la
// fois que la forge est bien un GitLab et que le dépôt est public, et livre au
// passage la branche par défaut — qu'il aurait fallu aller chercher ensuite de
// toute façon. Renvoie null pour tout le reste (hôte qui n'est pas un GitLab,
// projet privé ou inexistant, réseau coupé) : l'appelant affichera alors son
// message « adresse non reconnue » habituel, jamais une erreur technique.
export async function probeGitlabDefaultBranch (host: string, repo: string): Promise<string | null> {
  try {
    const reponse = await fetch(gitlabProjectUrl(host, repo), { headers: { Accept: 'application/json' } })
    if (!reponse.ok) return null
    const json = await reponse.json() as { default_branch?: unknown }
    return typeof json.default_branch === 'string' && json.default_branch !== '' ? json.default_branch : null
  } catch (e) {
    return null
  }
}

export const githubProvider: LibraryProvider = {
  id: 'github',
  parse: (url) => { const source = parseGitUrl(url); return source?.provider === 'github' ? source : null },
  defaultName: (source) => source.provider === 'github' ? source.repo : '',
  async list (source, path) {
    if (source.provider !== 'github') return []
    const chemin = listPath(source.basePath, path)
    // ref vide = dépôt ajouté sans branche explicite : l'API prend alors la
    // branche par défaut. La tâche 14 la résout une fois pour toutes à l'ajout.
    const reponse = await fetchGit(githubContentsUrl(source.repo, source.ref, chemin))
    const json: unknown = await reponse.json()
    // L'API plafonne un dossier à 1000 entrées : au-delà elle tronque en
    // silence, d'où le message explicite plutôt qu'une liste incomplète.
    if (Array.isArray(json) && json.length >= 1000) {
      throw new LibraryError('network', t('library.error.folderTooLarge'))
    }
    return entriesFromGithubContents(json)
  },
  async get (source, path) {
    if (source.provider !== 'github') return ''
    const reponse = await fetchGit(githubContentsUrl(source.repo, source.ref, path))
    const json = await reponse.json() as { content?: string, download_url?: string }
    // Au-delà de 1 Mo, GitHub renvoie un `content` vide : il faut repasser par
    // raw.githubusercontent.com, dont le CORS est également permissif. Cette
    // URL est fournie déjà complète et encodée par l'API elle-même : aucun
    // ré-encodage à faire ici.
    if (typeof json.content === 'string' && json.content !== '') return decodeBase64Utf8(json.content)
    if (typeof json.download_url === 'string') return await (await fetchGit(json.download_url)).text()
    throw new LibraryError('not-found', t('library.error.fileNotFound'))
  }
}

export const gitlabProvider: LibraryProvider = {
  id: 'gitlab',
  parse: (url) => { const source = parseGitUrl(url); return source?.provider === 'gitlab' ? source : null },
  defaultName: (source) => source.provider === 'gitlab' ? source.repo : '',
  async list (source, path) {
    if (source.provider !== 'gitlab') return []
    const projet = encodeURIComponent(source.repo)
    const chemin = encodeURIComponent(listPath(source.basePath, path))
    const reponse = await fetchGit(`https://${source.host}/api/v4/projects/${projet}/repository/tree?path=${chemin}&ref=${encodeURIComponent(source.ref)}&per_page=100`)
    return entriesFromGitlabTree(await reponse.json())
  },
  async get (source, path) {
    if (source.provider !== 'gitlab') return ''
    const projet = encodeURIComponent(source.repo)
    const fichier = encodeURIComponent(path)
    const reponse = await fetchGit(`https://${source.host}/api/v4/projects/${projet}/repository/files/${fichier}/raw?ref=${encodeURIComponent(source.ref)}`)
    return await reponse.text()
  }
}
