// Client de la bibliothèque commune de QCM Nextcloud (lecture seule).
// Voir docs/specs/nextcloud-library.md et proxy/nextcloud.php : le
// navigateur ne parle jamais directement à une instance Nextcloud (CORS
// bloquant sur le WebDAV des partages publics), tout passe par ce proxy
// PHP hébergé sur le même domaine que l'application.

// Chemin du proxy relatif à la racine de l'application déployée — le
// proxy est déployé à la main aux côtés de `dist/`, pas produit par
// `npm run build` (voir proxy/nextcloud.php).
const PROXY_ENDPOINT = 'proxy/nextcloud.php'

export interface NextcloudShare {
  instance: string
  token: string
}

export interface NextcloudEntry {
  name: string
  path: string
  isFolder: boolean
  size: number
  lastModified: string
}

export type NextcloudErrorKind = 'not-found' | 'invalid-format' | 'network' | 'forbidden'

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

export class NextcloudError extends Error {
  kind: NextcloudErrorKind

  constructor (kind: NextcloudErrorKind, message: string) {
    super(message)
    this.name = 'NextcloudError'
    this.kind = kind
  }
}

// Forme réelle d'un export qcmcam2 (voir Qcm.export()) : sérialisation
// brute des champs privés de Question/Answer, pas encore de vraies
// instances de classe — cf CLAUDE.md, note sur remake().
export interface RawAnswer { _content: string, _isCorrect: boolean }
export interface RawQuestion { _content: string, _displayMode: string, _answers: RawAnswer[] }
export interface RawQcmExport { qcm: { _name: string }, questions: RawQuestion[] }

// Format v1 (ancienne version de QCMCam, voir Qcm.import()/
// Question.importQcmV1 dans qcm.ts/question.ts) : un simple tableau
// d'objets, sans discriminant `type` — chaque question porte sa liste de
// réponses embarquée dans le HTML de `question` (un <ol><li>...</li></ol>)
// et les bonnes réponses sont indiquées séparément par une liste de
// lettres A-D dans `reponse`.
export interface RawQcmV1Question { question: string, reponse?: string }

export type QcmPreviewData =
  | { format: 'qcmcam2', name: string, raw: RawQcmExport }
  | { format: 'qcmcam1', name: string, raw: RawQcmV1Question[] }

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

export function looksLikeQcmFile (name: string): boolean {
  return /\.(txt|json)$/i.test(name)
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

async function fetchFromProxy (method: 'PROPFIND' | 'GET', share: NextcloudShare, path: string): Promise<{ status: number, text: string }> {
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
        path
      })
    })
  } catch (e) {
    throw new NextcloudError('network', 'Le proxy est injoignable, réessayez plus tard.')
  }
  const text = await response.text()
  return { status: response.status, text }
}

function parsePropfindXml (xml: string, requestedPath: string): NextcloudEntry[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new NextcloudError('network', 'Réponse du partage illisible.')
  }
  const normalizedRequested = normalizePath(requestedPath)
  const entries: NextcloudEntry[] = []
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

export async function listFolder (share: NextcloudShare, path: string = ''): Promise<NextcloudEntry[]> {
  const { status, text } = await fetchFromProxy('PROPFIND', share, path)
  if (status === 401 || status === 404) {
    throw new NextcloudError('not-found', "Cette bibliothèque n'est plus accessible.")
  }
  if (status === 403) {
    throw new NextcloudError('forbidden', "Cette instance Nextcloud n'est pas autorisée.")
  }
  if (status < 200 || status >= 300) {
    throw new NextcloudError('network', 'Le proxy est injoignable, réessayez plus tard.')
  }
  return parsePropfindXml(text, path)
}

export async function getFile (share: NextcloudShare, path: string): Promise<string> {
  const { status, text } = await fetchFromProxy('GET', share, path)
  if (status === 401 || status === 404) {
    throw new NextcloudError('not-found', "Ce fichier n'est plus accessible.")
  }
  if (status === 403) {
    throw new NextcloudError('forbidden', "Cette instance Nextcloud n'est pas autorisée.")
  }
  if (status < 200 || status >= 300) {
    throw new NextcloudError('network', 'Le proxy est injoignable, réessayez plus tard.')
  }
  return text
}

const INCOMPATIBLE_FILE_ERROR = "Ce fichier n'est pas un QCM compatible."

function isRawAnswer (value: unknown): value is RawAnswer {
  return value !== null && typeof value === 'object' &&
    typeof (value as RawAnswer)._content === 'string' &&
    typeof (value as RawAnswer)._isCorrect === 'boolean'
}

function isRawQuestion (value: unknown): value is RawQuestion {
  return value !== null && typeof value === 'object' &&
    typeof (value as RawQuestion)._content === 'string' &&
    typeof (value as RawQuestion)._displayMode === 'string' &&
    Array.isArray((value as RawQuestion)._answers) &&
    (value as RawQuestion)._answers.every(isRawAnswer)
}

function isRawQcmV1Question (value: unknown): value is RawQcmV1Question {
  return value !== null && typeof value === 'object' && typeof (value as RawQcmV1Question).question === 'string'
}

function nameFromFilename (filename: string | undefined): string {
  if (filename === undefined || filename === '') return 'QCM importé'
  return filename.includes('.') ? filename.split('.').slice(0, -1).join('.') : filename
}

// Valide qu'un contenu récupéré est bien un QCM importable, sans rien
// persister — utilisé pour la prévisualisation avant import (voir
// LibraryPreview.svelte). Reconnaît les deux formats que Qcm.import()
// accepte déjà : l'export qcmcam2 courant (discriminant `type`) et
// l'ancien format v1 de QCMCam (un simple tableau `[{question, reponse}]`,
// sans discriminant — filename sert alors de titre, comme Qcm.import() le
// fait déjà pour ce format). Va plus loin que Qcm.import() sur la forme du
// format qcmcam2 : un fichier tiers peut annoncer `type: "qcmcam2"` tout
// en ayant un `questions`/`_answers` absent ou malformé (fichier tronqué,
// généré à la main, etc.) — sans cette vérification structurelle,
// LibraryPreview.svelte plantait dans son .map() sur un champ manquant,
// capturé par un catch générique qui affichait alors le mauvais message
// ("proxy injoignable" plutôt que "fichier non compatible", pourtant
// explicitement prévu par la spec).
export function validateQcmContent (text: string, filename?: string): QcmPreviewData {
  let parsed: any
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    throw new NextcloudError('invalid-format', INCOMPATIBLE_FILE_ERROR)
  }
  if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.type === 'qcmcam2') {
    if (typeof parsed.qcm !== 'object' || parsed.qcm === null) {
      throw new NextcloudError('invalid-format', INCOMPATIBLE_FILE_ERROR)
    }
    if (!Array.isArray(parsed.questions) || !parsed.questions.every(isRawQuestion)) {
      throw new NextcloudError('invalid-format', INCOMPATIBLE_FILE_ERROR)
    }
    const name = typeof parsed.qcm._name === 'string' && parsed.qcm._name !== '' ? parsed.qcm._name : 'QCM importé'
    return { format: 'qcmcam2', name, raw: parsed as RawQcmExport }
  }
  if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isRawQcmV1Question)) {
    return { format: 'qcmcam1', name: nameFromFilename(filename), raw: parsed as RawQcmV1Question[] }
  }
  throw new NextcloudError('invalid-format', INCOMPATIBLE_FILE_ERROR)
}
