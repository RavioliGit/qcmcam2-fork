// Stockage personnel de l'utilisateur sur Nextcloud (partage protégé par
// mot de passe, lecture/écriture) — voir docs/specs/nextcloud-user-storage.md.
// Un seul espace configurable (v1, cf. « Questions ouvertes » de la spec).
import storage from './storage'
import type { StoreSessions } from './storage'
import { parseShareUrl as parseShareLink, isAllowedInstance, listFolder, getFile, putFile, deleteFile, ensureFolder } from './library/webdav'
import { LibraryError, type LibraryEntry, type WebdavAccess } from './library/types'
import { t } from './i18n'

// Le stockage personnel n'exploite aujourd'hui que le mode partage de
// WebdavAccess ; le mode 'account' (tâche 9) n'est pas encore câblé côté
// proxy. Restreint ici pour garder accès direct à instance/token (cache,
// message d'erreur 401) sans discrimination de mode à chaque appel.
type PersonalShareAccess = Extract<WebdavAccess, { mode: 'share' }>

// Cache sessionStorage partagé avec LibraryBrowser.svelte en mode écriture
// (voir ce composant) : même format de clé qu'avant l'introduction du
// registre de fournisseurs (tâche 6), volontairement distinct du préfixe
// QCMCamLibraryCache utilisé pour les bibliothèques en lecture seule
// (libraryCacheKey, library/registry.ts) — le dossier personnel n'est
// jamais un LibrarySource (pas de champ `provider`), aucune fusion possible
// avec ce registre ici.
export const PERSONAL_STORAGE_CACHE_TTL_MS = 5 * 60 * 1000
export function personalStorageCacheKey (share: PersonalShareAccess, path: string): string {
  return 'QCMCamNextcloudCache:' + share.instance + ':' + share.token + ':' + path
}

const CONFIG_KEY = 'QCMCamNextcloudUserStorage'
const PASSWORD_KEY = 'QCMCamNextcloudUserStoragePassword'
const REMEMBER_KEY = 'QCMCamNextcloudUserStorageRemember'
// Fichier témoin déposé puis aussitôt supprimé pour détecter un partage en
// lecture seule (droit de dépôt non accordé) — cf. parcours de test de
// connexion de la spec.
const WITNESS_FILE = '.qcmcam-test'

export interface PersonalStorageConfig {
  shareUrl: string
  instance: string
  token: string
}

export async function loadPersonalStorage (): Promise<PersonalStorageConfig | null> {
  if (!storage.isAvailable()) return null
  const row = await storage.db.store_data.get(CONFIG_KEY)
  if (row === undefined) return null
  try {
    return JSON.parse(row.data) as PersonalStorageConfig
  } catch (e) {
    return null
  }
}

export async function savePersonalStorage (shareUrl: string): Promise<PersonalStorageConfig> {
  const share = parseShareLink(shareUrl)
  if (share === null) {
    throw new Error(t('library.error.invalidShareLink'))
  }
  if (!isAllowedInstance(share.instance)) {
    throw new Error(t('library.error.instanceNotAllowedProxy'))
  }
  const config: PersonalStorageConfig = { shareUrl, instance: share.instance, token: share.token }
  await storage.db.store_data.put({ uid: CONFIG_KEY, data: JSON.stringify(config) })
  return config
}

export async function clearPersonalStorage (): Promise<void> {
  await storage.db.store_data.delete(CONFIG_KEY)
  forgetPassword()
}

// Par défaut le mot de passe ne survit pas à la fermeture de l'onglet
// (sessionStorage) — « Retenir sur cet appareil » bascule sur
// localStorage, avec l'avertissement affiché côté UI (poste partagé en
// salle des profs). Le lien de partage (sans mot de passe), lui, est
// toujours conservé via savePersonalStorage() ci-dessus.
export function isPasswordRemembered (): boolean {
  return localStorage.getItem(REMEMBER_KEY) === '1'
}

export function loadPassword (): string {
  if (isPasswordRemembered()) return localStorage.getItem(PASSWORD_KEY) ?? ''
  return sessionStorage.getItem(PASSWORD_KEY) ?? ''
}

export function savePassword (password: string, remember: boolean): void {
  sessionStorage.removeItem(PASSWORD_KEY)
  localStorage.removeItem(PASSWORD_KEY)
  if (remember) {
    localStorage.setItem(REMEMBER_KEY, '1')
    localStorage.setItem(PASSWORD_KEY, password)
  } else {
    localStorage.removeItem(REMEMBER_KEY)
    sessionStorage.setItem(PASSWORD_KEY, password)
  }
}

export function forgetPassword (): void {
  sessionStorage.removeItem(PASSWORD_KEY)
  localStorage.removeItem(PASSWORD_KEY)
  localStorage.removeItem(REMEMBER_KEY)
}

export type ConnectionTestResult =
  | { ok: true, writable: boolean }
  | { ok: false, reason: 'unauthorized' | 'not-found' | 'network' }

// PROPFIND racine pour valider lien + mot de passe, puis PUT/DELETE d'un
// fichier témoin pour détecter un partage en lecture seule — cf. parcours
// de test de connexion de la spec.
export async function testConnection (share: PersonalShareAccess): Promise<ConnectionTestResult> {
  try {
    await listFolder(share, '')
  } catch (e) {
    if (e instanceof LibraryError && e.kind === 'not-found') {
      // Un mot de passe est toujours fourni pour cet espace : un 401/404
      // à ce stade signifie en pratique un mauvais mot de passe plutôt
      // qu'un token invalide (déjà validé par parseShareLink côté saisie).
      return { ok: false, reason: (share.password ?? '') !== '' ? 'unauthorized' : 'not-found' }
    }
    return { ok: false, reason: 'network' }
  }
  try {
    await putFile(share, WITNESS_FILE, 'test')
    await deleteFile(share, WITNESS_FILE)
    return { ok: true, writable: true }
  } catch (e) {
    return { ok: true, writable: false }
  }
}

// Base commune à slugifyFilename() (nom de fichier) et
// slugifyFolderName() (sous-dossier de section, voir
// docs/specs/nextcloud-user-storage-extensions.md point 3) — un seul
// point de vérité pour la translittération.
export function slugify (name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug !== '' ? slug : 'qcm'
}

export function slugifyFilename (name: string): string {
  return slugify(name) + '.json'
}

export function slugifyFolderName (name: string): string {
  return slugify(name)
}

function uniqueFilename (base: string, existingNames: Set<string>): string {
  const stem = base.replace(/\.json$/, '')
  let i = 2
  while (existingNames.has(`${stem}-${i}.json`)) i++
  return `${stem}-${i}.json`
}

// Envoi d'un QCM vers un dossier du stockage personnel, avec la même
// logique de collision que LibraryBrowser.svelte en mode écriture :
// remplacer ou dupliquer avec suffixe si un fichier du même nom existe
// déjà à l'emplacement cible — point d'entrée partagé par le bouton
// d'envoi de la vue QCM et par le rangement par sous-dossier de section,
// voir docs/specs/nextcloud-user-storage-extensions.md. folderPath vide =
// racine du dossier de sauvegarde ; sinon créé à la volée (MKCOL,
// idempotent) avant l'envoi.
export async function sendQcmToPersonalStorage (share: PersonalShareAccess, folderPath: string, qcmName: string, content: string): Promise<string> {
  const filename = slugifyFilename(qcmName)
  // MKCOL ne crée qu'un niveau : pour un chemin de sous-section ("maths/6e/fractions"),
  // chaque niveau est créé de la racine vers la feuille (MKCOL idempotent, 405 si présent).
  if (folderPath !== '') {
    const segments = folderPath.split('/').filter((segment) => segment !== '')
    let accumulated = ''
    for (const segment of segments) {
      accumulated = accumulated === '' ? segment : accumulated + '/' + segment
      await ensureFolder(share, accumulated)
    }
  }
  // Un PROPFIND immédiatement après un MKCOL peut renvoyer 404 sur
  // certaines instances (le dossier vient d'être créé, sa vue côté partage
  // public n'est pas toujours à jour dans la même seconde) — observé en
  // pratique (Sabre\DAV\Exception\NotFound « File with name <dossier>
  // could not be located ») alors que l'envoi qui suit réussit bien. Un
  // dossier introuvable à cet instant n'a de toute façon aucune chance de
  // contenir un fichier en collision : on le traite comme vide plutôt que
  // de faire échouer tout l'envoi pour une simple vérification de confort.
  let existingNames = new Set<string>()
  try {
    const entries = await listFolder(share, folderPath)
    existingNames = new Set(entries.filter((e) => !e.isFolder).map((e) => e.name))
  } catch (e) {
    if (!(e instanceof LibraryError && e.kind === 'not-found')) throw e
  }
  let target = filename
  if (existingNames.has(filename)) {
    const replace = confirm(t('library.confirm.fileExists', { filename }))
    if (!replace) target = uniqueFilename(filename, existingNames)
  }
  const targetPath = folderPath === '' ? target : folderPath + '/' + target
  await putFile(share, targetPath, content)
  // Le dossier vient de changer : évite qu'un contrôle de présence juste
  // après l'envoi (fetchBackupPresence ci-dessous) reste sur une entrée en
  // cache périmée jusqu'à expiration du TTL.
  sessionStorage.removeItem(personalStorageCacheKey(share, folderPath))
  return target
}

async function listFolderCached (share: PersonalShareAccess, path: string): Promise<LibraryEntry[]> {
  const key = personalStorageCacheKey(share, path)
  const cached = storage.session.get(key)
  if (cached !== undefined) {
    try {
      const parsedCache = JSON.parse(cached) as { timestamp: number, entries: LibraryEntry[] }
      if (Date.now() - parsedCache.timestamp < PERSONAL_STORAGE_CACHE_TTL_MS) return parsedCache.entries
    } catch (e) {
      // cache corrompu : on ignore et on recharge depuis le proxy
    }
  }
  const entries = await listFolder(share, path)
  storage.session.set(key, JSON.stringify({ timestamp: Date.now(), entries }))
  return entries
}

// Indicateur « déjà présent dans le dossier de sauvegarde » pour la vue
// QCM — voir docs/specs/nextcloud-user-storage-extensions.md, point 1
// (minimisation des requêtes). Un PROPFIND par dossier DISTINCT (racine +
// un par section réellement utilisée), pas un par QCM : pour une
// quinzaine de QCM répartis sur trois sections, c'est 3-4 requêtes plutôt
// que 15, en s'appuyant en plus sur le même cache sessionStorage que
// LibraryBrowser.svelte (5 min de TTL — un dossier déjà parcouru
// récemment ne redéclenche aucune requête). Un dossier de section jamais
// envoyé (404) ou une erreur proxy ponctuelle laisse simplement les QCM de
// ce dossier non marqués plutôt que de faire échouer tout l'indicateur.
// Retourne, par dossier demandé, l'ensemble des noms de fichiers présents.
export async function fetchBackupPresence (share: PersonalShareAccess, folderPaths: string[]): Promise<Map<string, Set<string>>> {
  const distinctFolders = [...new Set(folderPaths)]
  const present = new Map<string, Set<string>>()
  for (const folderPath of distinctFolders) {
    let entries: LibraryEntry[]
    try {
      entries = await listFolderCached(share, folderPath)
    } catch (e) {
      continue
    }
    present.set(folderPath, new Set(entries.filter((e) => !e.isFolder).map((e) => e.name)))
  }
  return present
}

// Sauvegarde/restauration des groupes et des stats à la racine du dossier
// de sauvegarde (fichiers à nom fixe, écrasés à chaque sauvegarde — pas de
// fusion/versionnage en v1) — voir
// docs/specs/nextcloud-user-storage-extensions.md, point 1.
export const GROUPS_BACKUP_FILE = 'groupes.json'
export const SESSIONS_BACKUP_FILE = 'sessions.json'
// Marqueur de format dans sessions.json, sur le même principe que le
// 'QCMCamQcms' de QcmList.export()/importQcmList() — permet de rejeter
// clairement un fichier qui ne serait pas une sauvegarde de stats QCMCam
// plutôt que de planter silencieusement à la restauration.
const SESSIONS_BACKUP_FORMAT = 'QCMCamSessions'

// content = JSON.stringify($groups) côté appelant, même sérialisation que
// Group.svelte#downloadGroups() — la restauration réutilise Group.import(),
// qui sait déjà lire ce format (choix remplacer/fusionner/annuler via son
// propre dialogue).
export async function sendGroupsBackup (share: PersonalShareAccess, groupsJson: string): Promise<void> {
  await putFile(share, GROUPS_BACKUP_FILE, groupsJson)
}

export async function fetchGroupsBackup (share: PersonalShareAccess): Promise<string> {
  return await getFile(share, GROUPS_BACKUP_FILE)
}

// Dump brut de store_sessions (pas de passage par le modèle Session) :
// préserve les uid d'origine, seule façon de garder les références
// numériques de Session._groups/_questions cohérentes si les groupes/QCM
// concernés n'ont pas changé depuis — limite connue si les groupes ont
// entre-temps été réimportés (nouveaux id, cf. Group.import()), documentée
// dans la spec comme question ouverte plutôt que résolue ici.
export async function sendSessionsBackup (share: PersonalShareAccess): Promise<void> {
  const rows = await storage.db.store_sessions.toArray()
  const content = JSON.stringify({ uid: SESSIONS_BACKUP_FORMAT, sessions: rows }, null, 2)
  await putFile(share, SESSIONS_BACKUP_FILE, content)
}

// Remplace entièrement l'historique local (pas de fusion en v1) — l'appelant
// doit avoir obtenu confirmation explicite avant d'appeler cette fonction.
export async function restoreSessionsBackup (share: PersonalShareAccess): Promise<number> {
  const text = await getFile(share, SESSIONS_BACKUP_FILE)
  let parsed: { uid?: string, sessions?: StoreSessions[] }
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    throw new Error(t('library.error.sessionsBackupUnreadable'))
  }
  if (parsed.uid !== SESSIONS_BACKUP_FORMAT || !Array.isArray(parsed.sessions)) {
    throw new Error(t('library.error.sessionsBackupInvalid'))
  }
  await storage.db.store_sessions.clear()
  for (const row of parsed.sessions) {
    await storage.db.store_sessions.put(row)
  }
  return parsed.sessions.length
}
