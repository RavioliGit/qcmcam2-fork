// Stockage personnel de l'utilisateur sur Nextcloud (partage protégé par
// mot de passe, lecture/écriture) — voir docs/specs/nextcloud-user-storage.md.
// Un seul espace configurable (v1, cf. « Questions ouvertes » de la spec).
import storage from './storage'
import { parseShareLink, isAllowedInstance, listFolder, putFile, deleteFile, NextcloudError, type NextcloudShare } from './nextcloudClient'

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
    throw new Error('Lien de partage Nextcloud invalide (format attendu : https://<instance>/s/<jeton>).')
  }
  if (!isAllowedInstance(share.instance)) {
    throw new Error("Cette instance Nextcloud n'est pas autorisée par ce proxy.")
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
export async function testConnection (share: NextcloudShare): Promise<ConnectionTestResult> {
  try {
    await listFolder(share, '')
  } catch (e) {
    if (e instanceof NextcloudError && e.kind === 'not-found') {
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

export function slugifyFilename (name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return (slug !== '' ? slug : 'qcm') + '.json'
}
