// Liste des bibliothèques de QCM Nextcloud (préconfigurées + ajoutées par
// l'utilisateur) — voir docs/specs/nextcloud-library.md.
import storage from './storage'
import { parseShareLink, isAllowedInstance } from './nextcloudClient'
import preconfiguredLibrariesData from '../data/nextcloud-libraries.json'

const USER_LIBRARIES_KEY = 'QCMCamNextcloudLibraries'

export interface Library {
  id: string // = token du partage, unique par bibliothèque
  name: string
  instance: string
  token: string
  builtin: boolean
}

interface PreconfiguredLibrary {
  name: string
  instance: string
  token: string
}

// Livrée avec l'application : à compléter avec de vrais partages Apps
// Éducation avant déploiement (vide par défaut, aucun token public connu
// à ce jour) — voir src/lib/ts/data/nextcloud-libraries.json.
const preconfiguredLibraries: Library[] = (preconfiguredLibrariesData as PreconfiguredLibrary[]).map((lib) => ({
  ...lib,
  id: lib.token,
  builtin: true
}))

async function loadUserLibraries (): Promise<Library[]> {
  if (!storage.isAvailable()) return []
  const row = await storage.db.store_data.get(USER_LIBRARIES_KEY)
  if (row === undefined) return []
  try {
    const parsed = JSON.parse(row.data) as PreconfiguredLibrary[]
    return parsed.map((lib) => ({ ...lib, id: lib.token, builtin: false }))
  } catch (e) {
    return []
  }
}

async function saveUserLibraries (libraries: Library[]): Promise<void> {
  const serializable = libraries.map(({ name, instance, token }) => ({ name, instance, token }))
  await storage.db.store_data.put({ uid: USER_LIBRARIES_KEY, data: JSON.stringify(serializable) })
}

export async function loadLibraries (): Promise<Library[]> {
  const userLibraries = await loadUserLibraries()
  // addLibraryByLink() ne dédoublonne que parmi les bibliothèques déjà
  // ajoutées par l'utilisateur (même token) ; rien n'empêchait un jeton
  // ajouté ici de coïncider avec une bibliothèque préconfigurée, ce qui
  // donnait deux entrées de même `id` dans le {#each} de Library.svelte
  // (comportement Svelte non garanti sur des clés dupliquées). Les
  // bibliothèques préconfigurées ont toujours priorité d'affichage.
  const preconfiguredTokens = new Set(preconfiguredLibraries.map((lib) => lib.token))
  const dedupedUserLibraries = userLibraries.filter((lib) => !preconfiguredTokens.has(lib.token))
  return [...preconfiguredLibraries, ...dedupedUserLibraries]
}

export async function addLibraryByLink (shareUrl: string, displayName: string): Promise<Library> {
  const share = parseShareLink(shareUrl)
  if (share === null) {
    throw new Error("Lien de partage Nextcloud invalide (format attendu : https://<instance>/s/<jeton>).")
  }
  // Vérification immédiate côté client (confort d'UX uniquement — voir le
  // commentaire d'ALLOWED_INSTANCE_PATTERN dans nextcloudClient.ts) : sans
  // elle, une bibliothèque avec une instance hors liste blanche était quand
  // même enregistrée, et l'échec (403 du proxy) n'apparaissait qu'au moment
  // de "Parcourir", avec un message générique de proxy injoignable.
  if (!isAllowedInstance(share.instance)) {
    throw new Error("Cette instance Nextcloud n'est pas autorisée (seules les instances Apps Éducation sont acceptées).")
  }
  const userLibraries = await loadUserLibraries()
  const name = displayName.trim() !== '' ? displayName.trim() : share.instance
  const library: Library = { id: share.token, name, instance: share.instance, token: share.token, builtin: false }
  const withoutDuplicate = userLibraries.filter((lib) => lib.token !== share.token)
  await saveUserLibraries([...withoutDuplicate, library])
  return library
}

export async function removeLibrary (id: string): Promise<void> {
  const userLibraries = await loadUserLibraries()
  await saveUserLibraries(userLibraries.filter((lib) => lib.id !== id))
}
