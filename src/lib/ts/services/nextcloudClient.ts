// Client de la bibliothèque commune de QCM Nextcloud (lecture seule).
// Voir docs/specs/nextcloud-library.md et proxy/nextcloud.php : le
// navigateur ne parle jamais directement à une instance Nextcloud (CORS
// bloquant sur le WebDAV des partages publics), tout passe par ce proxy
// PHP hébergé sur le même domaine que l'application.

import { t } from './i18n'
import { LibraryError, type LibraryEntry } from './library/types'

// Compatibilité : ce module a été découpé en src/lib/ts/services/library/.
// Les ré-exports ci-dessous évitent de toucher d'un coup les dix fichiers
// qui l'importent ; ils sont migrés au fil des tâches suivantes.
export {
  validateQcmContent, looksLikeQcmFile,
  type RawAnswer, type RawQuestion, type RawQcmExport,
  type RawQcmV1Question, type QcmPreviewData
} from './library/qcmContent'
export { LibraryError as NextcloudError, type LibraryEntry as NextcloudEntry } from './library/types'

// Adresse complète (pas un chemin relatif) : le proxy est déployé à la main aux
// côtés de `dist/` sur qcmcam.net, pas produit par `npm run build` (voir
// proxy/nextcloud.php) — un chemin relatif ne fonctionne que quand le front est
// lui-même servi depuis ce même domaine. Ce n'est pas le cas de GitLab Pages
// (aucun PHP disponible sur ce domaine), qui doit donc toujours viser le proxy
// réel sur qcmcam.net, quelle que soit l'origine depuis laquelle l'app tourne.
const PROXY_ENDPOINT = 'https://q2.qcmcam.net/proxy/nextcloud.php'

export interface NextcloudShare {
  instance: string
  token: string
  // Uniquement pour le stockage personnel (partage protégé par mot de
  // passe, lecture/écriture) — absent/vide pour la bibliothèque commune
  // (partages publics sans mot de passe), voir docs/specs/nextcloud-user-storage.md.
  password?: string
}

// Clé de cache sessionStorage partagée par tout appelant qui liste un même
// dossier (LibraryBrowser.svelte, indicateur « déjà sauvegardé » de la vue
// QCM, voir nextcloudUserStorage.ts#fetchBackupPresence) : mêmes
// instance/token/chemin => même entrée, un composant profite du cache posé
// par l'autre au lieu de refaire un PROPFIND. TTL 5 min.
export const NEXTCLOUD_LIST_CACHE_TTL_MS = 5 * 60 * 1000
export function nextcloudListCacheKey (share: NextcloudShare, path: string): string {
  return 'QCMCamNextcloudCache:' + share.instance + ':' + share.token + ':' + path
}

// Doit rester synchronisée avec ALLOWED_INSTANCE_PATTERN dans
// proxy/nextcloud.php : la validation ici n'est qu'un confort d'UX (message
// d'erreur immédiat et clair au moment d'ajouter une bibliothèque) — la
// validation côté PHP reste la seule qui compte réellement pour la sécurité,
// celle-ci ne fait qu'éviter un aller-retour réseau pour une erreur de
// saisie évidente (lien mal collé, instance hors liste blanche).
export const ALLOWED_INSTANCE_PATTERN = /^([a-z0-9-]+\.)*apps\.education\.fr$/i

export function isAllowedInstance (instance: string): boolean {
  return ALLOWED_INSTANCE_PATTERN.test(instance)
}

export function parseShareLink (url: string): NextcloudShare | null {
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

function normalizePath (path: string): string {
  return path.replace(/^\/+/, '').replace(/\/+$/, '')
}

function extractPathAfterWebdavRoot (href: string): string {
  const marker = '/webdav/'
  const index = href.indexOf(marker)
  const relative = index === -1 ? href : href.slice(index + marker.length)
  return normalizePath(decodeURIComponent(relative))
}

type DavMethod = 'PROPFIND' | 'GET' | 'PUT' | 'DELETE' | 'MKCOL'

async function fetchFromProxy (method: DavMethod, share: NextcloudShare, path: string, content?: string): Promise<{ status: number, text: string }> {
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
        instance: share.instance,
        token: share.token,
        password: share.password ?? '',
        path,
        ...(content !== undefined ? { content } : {})
      })
    })
  } catch (e) {
    throw new LibraryError('network', t('library.error.network'))
  }
  const text = await response.text()
  return { status: response.status, text }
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

export async function listFolder (share: NextcloudShare, path: string = ''): Promise<LibraryEntry[]> {
  const { status, text } = await fetchFromProxy('PROPFIND', share, path)
  if (status === 401 || status === 404) {
    throw new LibraryError('not-found', t('library.error.libraryNotFound'))
  }
  if (status === 403) {
    throw new LibraryError('forbidden', t('library.error.instanceNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new LibraryError('network', t('library.error.network'))
  }
  return parsePropfindXml(text, path)
}

export async function getFile (share: NextcloudShare, path: string): Promise<string> {
  const { status, text } = await fetchFromProxy('GET', share, path)
  if (status === 401 || status === 404) {
    throw new LibraryError('not-found', t('library.error.fileNotFound'))
  }
  if (status === 403) {
    throw new LibraryError('forbidden', t('library.error.instanceNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new LibraryError('network', t('library.error.network'))
  }
  return text
}

// Écriture — réservée au stockage personnel (share.password renseigné),
// voir docs/specs/nextcloud-user-storage.md. 401 y signifie très
// concrètement « mauvais mot de passe » (le seul champ variable de
// l'authentification Basic pour un token déjà validé côté formulaire) ;
// distingué de 'not-found' (403/404 générique de listFolder/getFile) pour
// que l'UI puisse afficher un message adapté plutôt que « bibliothèque
// plus accessible ».
export async function putFile (share: NextcloudShare, path: string, content: string): Promise<void> {
  const { status } = await fetchFromProxy('PUT', share, path, content)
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
export async function ensureFolder (share: NextcloudShare, path: string): Promise<void> {
  const { status } = await fetchFromProxy('MKCOL', share, path)
  if (status === 201 || status === 405) return
  if (status === 401) {
    throw new LibraryError('unauthorized', t('library.error.wrongPassword'))
  }
  if (status === 403) {
    throw new LibraryError('forbidden', t('library.error.createFolderNotAllowed'))
  }
  throw new LibraryError('network', t('library.error.createFolderFailed'))
}

export async function deleteFile (share: NextcloudShare, path: string): Promise<void> {
  const { status } = await fetchFromProxy('DELETE', share, path)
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
