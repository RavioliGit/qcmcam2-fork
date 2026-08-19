// Transport WebDAV (Nextcloud/WebDAV générique) — voir
// docs/specs/nextcloud-library.md et proxy/nextcloud.php : le navigateur
// ne parle jamais directement à une instance Nextcloud (CORS bloquant sur
// le WebDAV des partages publics), tout passe par ce proxy PHP hébergé sur
// le même domaine que l'application.

import { LibraryError, type LibraryEntry, type LibraryProvider, type LibrarySource, type WebdavAccess } from './types'
import { t } from '../i18n'

// Adresse complète (pas un chemin relatif) : le proxy est déployé à la main aux
// côtés de `dist/` sur qcmcam.net, pas produit par `npm run build` (voir
// proxy/nextcloud.php) — un chemin relatif ne fonctionne que quand le front est
// lui-même servi depuis ce même domaine. Ce n'est pas le cas de GitLab Pages
// (aucun PHP disponible sur ce domaine), qui doit donc toujours viser le proxy
// réel sur qcmcam.net, quelle que soit l'origine depuis laquelle l'app tourne.
const PROXY_ENDPOINT = 'https://q2.qcmcam.net/proxy/nextcloud.php'

export function parseShareUrl (url: string): { instance: string, token: string } | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch (e) {
    return null
  }
  const match = parsed.pathname.match(/\/s\/([A-Za-z0-9]+)/)
  if (match === null) return null
  return { instance: parsed.hostname, token: match[1] }
}

// Normalise un chemin SORTANT (celui que l'appelant demande, saisi ou
// navigué) avant de l'envoyer au proxy — jamais un chemin lu dans une
// réponse du serveur (voir normalizePath ci-dessous pour ce cas). Le
// refus des segments « .. » est une vraie protection, pas un confort : en
// mode compte le chemin est concaténé à une URL de base, et une remontée
// sortirait du dossier que l'utilisateur a choisi d'exposer. Le proxy PHP
// refait ce contrôle de son côté — c'est celui-là qui compte réellement,
// celui-ci évite un aller-retour réseau pour une erreur évidente.
export function normalizeDavPath (path: string): string {
  const nettoye = path.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\/{2,}/g, '/')
  if (nettoye.split('/').includes('..')) {
    throw new LibraryError('forbidden', t('library.error.pathTraversal'))
  }
  return nettoye
}

// Normalise un chemin ENTRANT, lu dans un href renvoyé par le serveur WebDAV
// (extractPathAfterWebdavRoot/parsePropfindXml) : simple retrait des barres
// obliques de tête et de fin, sans validation ni levée d'exception — à la
// différence de normalizeDavPath ci-dessus, qui protège un chemin sortant
// construit à partir de la saisie/navigation de l'utilisateur. Un href
// serveur n'a pas à être « refusé » : une entrée inattendue ne doit jamais
// faire échouer tout le listing d'un dossier, elle doit simplement être
// affichée telle quelle (comportement historique, conservé à l'identique).
function normalizePath (path: string): string {
  return path.replace(/^\/+/, '').replace(/\/+$/, '')
}

// Construit l'accès en mode partage à partir d'une source de bibliothèque.
// Le mot de passe est absent pour une bibliothèque publique, renseigné pour
// l'espace personnel configuré en partage protégé.
export function shareAccess (source: LibrarySource, password?: string): WebdavAccess {
  if (source.provider !== 'nextcloud' && source.provider !== 'webdav') {
    throw new LibraryError('forbidden', t('library.error.writeNotAllowed'))
  }
  return { mode: 'share', instance: source.instance, token: source.token, password }
}

function extractPathAfterWebdavRoot (href: string): string {
  const marker = '/webdav/'
  const index = href.indexOf(marker)
  const relative = index === -1 ? href : href.slice(index + marker.length)
  return normalizePath(decodeURIComponent(relative))
}

type DavMethod = 'PROPFIND' | 'GET' | 'PUT' | 'DELETE' | 'MKCOL'

async function fetchFromProxy (method: DavMethod, access: WebdavAccess, path: string, content?: string): Promise<{ status: number, text: string }> {
  const chemin = normalizeDavPath(path)
  const identification = access.mode === 'share'
    ? { instance: access.instance, token: access.token, password: access.password ?? '' }
    : { mode: 'account', baseUrl: access.baseUrl, username: access.username, password: access.password }
  let response: Response
  try {
    response = await fetch(PROXY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest' // <--- L'en-tête attendu par votre proxy PHP
      },
      body: JSON.stringify({
        method,
        ...identification,
        path: chemin,
        ...(content !== undefined ? { content } : {})
      })
    })
  } catch (e) {
    throw new LibraryError('network', t('library.error.network'))
  }
  const text = await response.text()
  return { status: response.status, text }
}

// Le proxy signe ses refus avec "source":"proxy" et un code machine
// (voir proxy/nextcloud.php), ce qui permet de distinguer « hébergeur non
// autorisé » (instance-not-allowed) d'un 403 renvoyé tel quel par le
// serveur WebDAV amont (droit manquant sur le dossier) — ce dernier n'a
// aucune raison d'être du JSON avec ce marqueur. Exportée uniquement pour
// être testée directement (logique pure, sans réseau ni DOM) : le corps
// analysé n'est pas un `unknown` de confiance, un proxy injoignable, une
// page d'erreur HTML de l'hébergeur amont ou une réponse tronquée doivent
// tous retomber silencieusement sur `null`, jamais faire lever d'exception
// d'analyse.
export function refusDuProxy (text: string): string | null {
  let corps: unknown
  try {
    corps = JSON.parse(text)
  } catch (e) {
    return null
  }
  if (corps === null || typeof corps !== 'object') return null
  const { source, code } = corps as { source?: unknown, code?: unknown }
  return source === 'proxy' && typeof code === 'string' ? code : null
}

function parsePropfindXml (xml: string, requestedPath: string): LibraryEntry[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new LibraryError('network', t('library.error.unreadableResponse'))
  }
  const normalizedRequested = normalizePath(requestedPath)
  const entries: LibraryEntry[] = []
  for (const responseEl of Array.from(doc.getElementsByTagNameNS('DAV:', 'response'))) {
    const hrefEl = responseEl.getElementsByTagNameNS('DAV:', 'href')[0]
    if (hrefEl?.textContent === null || hrefEl?.textContent === undefined) continue
    const entryPath = extractPathAfterWebdavRoot(hrefEl.textContent)
    if (normalizePath(entryPath) === normalizedRequested) continue // le dossier interrogé s'inclut lui-même (Depth: 1)
    const propEl = responseEl.getElementsByTagNameNS('DAV:', 'prop')[0]
    const resourceTypeEl = propEl?.getElementsByTagNameNS('DAV:', 'resourcetype')[0]
    const isFolder = resourceTypeEl !== undefined && resourceTypeEl.getElementsByTagNameNS('DAV:', 'collection').length > 0
    const displayNameEl = propEl?.getElementsByTagNameNS('DAV:', 'displayname')[0]
    const contentLengthEl = propEl?.getElementsByTagNameNS('DAV:', 'getcontentlength')[0]
    const lastModifiedEl = propEl?.getElementsByTagNameNS('DAV:', 'getlastmodified')[0]
    const fallbackName = entryPath.split('/').filter((segment) => segment !== '').pop() ?? entryPath
    const name = (displayNameEl?.textContent !== null && displayNameEl?.textContent !== undefined && displayNameEl.textContent !== '')
      ? displayNameEl.textContent
      : fallbackName
    entries.push({
      name,
      path: entryPath,
      isFolder,
      size: (contentLengthEl?.textContent !== null && contentLengthEl?.textContent !== undefined) ? parseInt(contentLengthEl.textContent, 10) : 0,
      lastModified: lastModifiedEl?.textContent ?? ''
    })
  }
  return entries
}

export async function listFolder (access: WebdavAccess, path: string = ''): Promise<LibraryEntry[]> {
  const { status, text } = await fetchFromProxy('PROPFIND', access, path)
  if (status === 401 || status === 404) {
    throw new LibraryError('not-found', t('library.error.libraryNotFound'))
  }
  if (status === 403) {
    const code = refusDuProxy(text)
    throw new LibraryError('forbidden', code === 'instance-not-allowed'
      ? t('library.error.instanceNotAllowedAsk')
      : t('library.error.instanceNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new LibraryError('network', t('library.error.network'))
  }
  return parsePropfindXml(text, path)
}

export async function getFile (access: WebdavAccess, path: string): Promise<string> {
  const { status, text } = await fetchFromProxy('GET', access, path)
  if (status === 401 || status === 404) {
    throw new LibraryError('not-found', t('library.error.fileNotFound'))
  }
  if (status === 403) {
    const code = refusDuProxy(text)
    throw new LibraryError('forbidden', code === 'instance-not-allowed'
      ? t('library.error.instanceNotAllowedAsk')
      : t('library.error.instanceNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new LibraryError('network', t('library.error.network'))
  }
  return text
}

// Écriture — réservée au stockage personnel (access.password renseigné),
// voir docs/specs/nextcloud-user-storage.md. 401 y signifie très
// concrètement « mauvais mot de passe » (le seul champ variable de
// l'authentification Basic pour un token déjà validé côté formulaire) ;
// distingué de 'not-found' (403/404 générique de listFolder/getFile) pour
// que l'UI puisse afficher un message adapté plutôt que « bibliothèque
// plus accessible ».
export async function putFile (access: WebdavAccess, path: string, content: string): Promise<void> {
  const { status } = await fetchFromProxy('PUT', access, path, content)
  if (status === 401) {
    throw new LibraryError('unauthorized', t('library.error.wrongPassword'))
  }
  if (status === 403) {
    throw new LibraryError('forbidden', t('library.error.writeNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new LibraryError('network', t('library.error.sendFailed'))
  }
}

// Crée un dossier (sous-dossier de section, voir
// docs/specs/nextcloud-user-storage-extensions.md) — idempotent : 405
// (« déjà existant », renvoyé par Nextcloud pour un MKCOL sur un dossier
// présent) est traité comme un succès, pas seulement 201.
export async function ensureFolder (access: WebdavAccess, path: string): Promise<void> {
  const { status } = await fetchFromProxy('MKCOL', access, path)
  if (status === 201 || status === 405) return
  if (status === 401) {
    throw new LibraryError('unauthorized', t('library.error.wrongPassword'))
  }
  if (status === 403) {
    throw new LibraryError('forbidden', t('library.error.createFolderNotAllowed'))
  }
  throw new LibraryError('network', t('library.error.createFolderFailed'))
}

export async function deleteFile (access: WebdavAccess, path: string): Promise<void> {
  const { status } = await fetchFromProxy('DELETE', access, path)
  if (status === 401) {
    throw new LibraryError('unauthorized', t('library.error.wrongPassword'))
  }
  if (status === 403) {
    throw new LibraryError('forbidden', t('library.error.deleteNotAllowed'))
  }
  if (status === 404) {
    throw new LibraryError('not-found', t('library.error.fileGone'))
  }
  if (status < 200 || status >= 300) {
    throw new LibraryError('network', t('library.error.deleteFailed'))
  }
}

// Motif des instances relevant du proxy « historique » : elles restent
// étiquetées 'nextcloud' pour que les bibliothèques préconfigurées et les
// espaces personnels déjà configurés gardent exactement leur comportement.
const APPS_EDUCATION_PATTERN = /^([a-z0-9-]+\.)*apps\.education\.fr$/i

// Validation locale (confort d'UX, message immédiat) avant même de
// contacter le proxy — celui-ci refait le contrôle de son côté (seul
// contrôle qui compte réellement pour la sécurité). N'est plus utilisée que
// par nextcloudUserStorage.ts (validation du lien du dossier personnel) ;
// EleveApp.svelte s'en est débarrassée à la tâche 8 au profit du refus
// renvoyé par le proxy lui-même (voir instance-not-allowed et
// refusDuProxy), plus informatif. À retirer d'ici quand
// nextcloudUserStorage.ts sera restructuré (tâche ultérieure).
export function isAllowedInstance (instance: string): boolean {
  return APPS_EDUCATION_PATTERN.test(instance)
}

function creerProvider (id: 'nextcloud' | 'webdav'): LibraryProvider {
  return {
    id,
    parse (url: string) {
      const partage = parseShareUrl(url)
      if (partage === null) return null
      const estAppsEducation = APPS_EDUCATION_PATTERN.test(partage.instance)
      if (estAppsEducation !== (id === 'nextcloud')) return null
      return { provider: id, instance: partage.instance, token: partage.token }
    },
    defaultName (source) {
      return source.provider === 'nextcloud' || source.provider === 'webdav' ? source.instance : ''
    },
    async list (source, path) {
      return await listFolder(shareAccess(source), path)
    },
    async get (source, path) {
      return await getFile(shareAccess(source), path)
    }
  }
}

export const nextcloudProvider = creerProvider('nextcloud')
export const webdavProvider = creerProvider('webdav')
