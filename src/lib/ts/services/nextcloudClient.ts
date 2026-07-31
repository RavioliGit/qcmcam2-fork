// Client de la bibliothèque commune de QCM Nextcloud (lecture seule).
// Voir docs/specs/nextcloud-library.md et proxy/nextcloud.php : le
// navigateur ne parle jamais directement à une instance Nextcloud (CORS
// bloquant sur le WebDAV des partages publics), tout passe par ce proxy
// PHP hébergé sur le même domaine que l'application.

import { compileMarkdownQcm, looksLikeMarkdownQcm, type ParsedQcm } from './markdownQcm.js'
import { parseAikenQcm, looksLikeAiken } from './aikenQcm.js'
import { t } from './i18n'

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

export interface NextcloudEntry {
  name: string
  path: string
  isFolder: boolean
  size: number
  lastModified: string
}

export type NextcloudErrorKind = 'not-found' | 'invalid-format' | 'network' | 'forbidden' | 'unauthorized'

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
// _shuffleMode/_multipleAnswerMode existent réellement sur le JSON produit
// (Question a bien ces champs privés, question.ts:21-22, sérialisés tels
// quels) mais restaient non déclarés ici tant que rien ne les consommait —
// facultatifs pour ne pas exiger leur présence sur d'éventuels très vieux
// exports, voir eleveQcm.ts#toEleveQuestions qui en a besoin.
export interface RawQuestion { _content: string, _displayMode: string, _answers: RawAnswer[], _shuffleMode?: boolean, _multipleAnswerMode?: boolean }
export interface RawQcmExport { qcm: { _name: string }, questions: RawQuestion[] }

// Format v1 (ancienne version de QCMCam, voir Qcm.import()/
// Question.importQcmV1 dans qcm.ts/question.ts) : PAS un tableau JSON
// classique — un objet indexé par des clés numériques successives à
// partir de "0" (`{"0": {...}, "1": {...}, ...}`), confirmé sur de vrais
// exports v1. `json[0]`/`json[count]` fonctionnent identiquement sur un
// vrai tableau ou sur cet objet (l'accès par indice numérique d'un objet
// JS résout implicitement en clé chaîne), ce qui explique que
// Qcm.import() ne fasse jamais `Array.isArray` et se contente d'une
// boucle `while (json[count] !== undefined)`. Chaque question porte sa
// liste de réponses embarquée dans le HTML de `question` (un
// <ol><li>...</li></ol>, potentiellement absent si `reponse` ne l'est
// pas non plus) et les bonnes réponses sont indiquées séparément par une
// liste de lettres A-D dans `reponse` (champ souvent absent en pratique
// - aucune réponse marquée correcte dans ce cas, Question.importQcmV1 ne
// l'exige pas).
export interface RawQcmV1Question { question: string, reponse?: string }

// markdown/aiken : compileMarkdownQcm()/parseAikenQcm() (markdownQcm.ts/aikenQcm.ts)
// partagent la même forme ParsedQcm — son `questions: ParsedQuestion[]` a déjà
// exactement la forme PreviewQuestion[] attendue par renderQuestionsPreview()
// (content/displayMode/answers), donc LibraryPreview.svelte peut le passer tel quel,
// sans conversion dédiée comme parseQcmV1ToPreview() pour le format v1.
export type QcmPreviewData =
  | { format: 'qcmcam2', name: string, raw: RawQcmExport }
  | { format: 'qcmcam1', name: string, raw: RawQcmV1Question[] }
  | { format: 'markdown', name: string, raw: ParsedQcm }
  | { format: 'aiken', name: string, raw: ParsedQcm }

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
  return /\.(txt|json|md)$/i.test(name)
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
    throw new NextcloudError('network', t('library.error.network'))
  }
  const text = await response.text()
  return { status: response.status, text }
}

function parsePropfindXml (xml: string, requestedPath: string): NextcloudEntry[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new NextcloudError('network', t('library.error.unreadableResponse'))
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
    throw new NextcloudError('not-found', t('library.error.libraryNotFound'))
  }
  if (status === 403) {
    throw new NextcloudError('forbidden', t('library.error.instanceNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new NextcloudError('network', t('library.error.network'))
  }
  return parsePropfindXml(text, path)
}

export async function getFile (share: NextcloudShare, path: string): Promise<string> {
  const { status, text } = await fetchFromProxy('GET', share, path)
  if (status === 401 || status === 404) {
    throw new NextcloudError('not-found', t('library.error.fileNotFound'))
  }
  if (status === 403) {
    throw new NextcloudError('forbidden', t('library.error.instanceNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new NextcloudError('network', t('library.error.network'))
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
    throw new NextcloudError('unauthorized', t('library.error.wrongPassword'))
  }
  if (status === 403) {
    throw new NextcloudError('forbidden', t('library.error.writeNotAllowed'))
  }
  if (status < 200 || status >= 300) {
    throw new NextcloudError('network', t('library.error.sendFailed'))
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
    throw new NextcloudError('unauthorized', t('library.error.wrongPassword'))
  }
  if (status === 403) {
    throw new NextcloudError('forbidden', t('library.error.createFolderNotAllowed'))
  }
  throw new NextcloudError('network', t('library.error.createFolderFailed'))
}

export async function deleteFile (share: NextcloudShare, path: string): Promise<void> {
  const { status } = await fetchFromProxy('DELETE', share, path)
  if (status === 401) {
    throw new NextcloudError('unauthorized', t('library.error.wrongPassword'))
  }
  if (status === 403) {
    throw new NextcloudError('forbidden', t('library.error.deleteNotAllowed'))
  }
  if (status === 404) {
    throw new NextcloudError('not-found', t('library.error.fileGone'))
  }
  if (status < 200 || status >= 300) {
    throw new NextcloudError('network', t('library.error.deleteFailed'))
  }
}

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

// Reconstruit la liste ordonnée de questions v1 en parcourant les clés
// numériques successives à partir de 0 — cf le commentaire de
// RawQcmV1Question ci-dessus, `parsed` est un objet `{"0": ..., "1": ...}`,
// pas un tableau. N'exige que le premier élément (l'entrée "0") pour
// reconnaître le format ; les entrées suivantes qui ne ressembleraient
// pas à une question valide sont simplement ignorées (`count` avance
// quand même), exactement comme le fait déjà Qcm.import() en pratique :
// Question.importQcmV1() retourne `undefined` pour une entrée sans
// `question`, et l'appelant se contente de ne pas l'ajouter au qcm.
function extractV1Questions (parsed: unknown): RawQcmV1Question[] | null {
  if (parsed === null || typeof parsed !== 'object') return null
  const indexed = parsed as Record<number, unknown>
  if (!isRawQcmV1Question(indexed[0])) return null
  const questions: RawQcmV1Question[] = []
  let count = 0
  while (indexed[count] !== undefined) {
    if (isRawQcmV1Question(indexed[count])) questions.push(indexed[count] as RawQcmV1Question)
    count++
  }
  return questions
}

function nameFromFilename (filename: string | undefined): string {
  if (filename === undefined || filename === '') return t('library.defaultImportedName')
  return filename.includes('.') ? filename.split('.').slice(0, -1).join('.') : filename
}

// Valide qu'un contenu récupéré est bien un QCM importable, sans rien
// persister — utilisé pour la prévisualisation avant import (voir
// LibraryPreview.svelte). Reconnaît les quatre formats que Qcm.import()
// accepte : l'export qcmcam2 courant (discriminant `type`), l'ancien
// format v1 de QCMCam (objet à clés numériques successives, voir
// extractV1Questions ci-dessus — filename sert alors de titre, comme
// Qcm.import() le fait déjà pour ce format), le Markdown QCMCam et
// l'Aiken (tous deux détectés/compilés par les mêmes fonctions que
// Qcm.import(), cf markdownQcm.ts/aikenQcm.ts — un seul point de vérité
// pour la détection de format entre l'import classique et cette
// prévisualisation). Va plus loin que Qcm.import() sur la forme du
// format qcmcam2 : un fichier tiers peut annoncer `type: "qcmcam2"` tout
// en ayant un `questions`/`_answers` absent ou malformé (fichier tronqué,
// généré à la main, etc.) — sans cette vérification structurelle,
// LibraryPreview.svelte plantait dans son .map() sur un champ manquant,
// capturé par un catch générique qui affichait alors le mauvais message
// ("proxy injoignable" plutôt que "fichier non compatible", pourtant
// explicitement prévu par la spec).
export function validateQcmContent (text: string, filename?: string): QcmPreviewData {
  // Un échec de JSON.parse ne doit pas empêcher de tenter les formats texte
  // (Markdown, Aiken) juste en dessous — même logique que Qcm.import().
  let parsed: any
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    parsed = undefined
  }
  if (parsed !== undefined) {
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.type === 'qcmcam2') {
      if (typeof parsed.qcm !== 'object' || parsed.qcm === null) {
        throw new NextcloudError('invalid-format', t('library.error.incompatibleFile'))
      }
      if (!Array.isArray(parsed.questions) || !parsed.questions.every(isRawQuestion)) {
        throw new NextcloudError('invalid-format', t('library.error.incompatibleFile'))
      }
      const name = typeof parsed.qcm._name === 'string' && parsed.qcm._name !== '' ? parsed.qcm._name : t('library.defaultImportedName')
      return { format: 'qcmcam2', name, raw: parsed as RawQcmExport }
    }
    const v1Questions = extractV1Questions(parsed)
    if (v1Questions !== null) {
      return { format: 'qcmcam1', name: nameFromFilename(filename), raw: v1Questions }
    }
  }
  if (looksLikeMarkdownQcm(text)) {
    const raw = compileMarkdownQcm(text)
    const name = raw.name !== undefined && raw.name !== '' ? raw.name : nameFromFilename(filename)
    return { format: 'markdown', name, raw }
  }
  if (looksLikeAiken(text)) {
    return { format: 'aiken', name: nameFromFilename(filename), raw: parseAikenQcm(text) }
  }
  throw new NextcloudError('invalid-format', t('library.error.incompatibleFile'))
}
