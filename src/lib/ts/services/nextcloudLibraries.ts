// Liste des bibliothèques de QCM Nextcloud (préconfigurées + ajoutées par
// l'utilisateur) — voir docs/specs/nextcloud-library.md.
import storage from './storage'
import { parseShareLink, isAllowedInstance } from './nextcloudClient'
import preconfiguredLibrariesData from '../data/nextcloud-libraries.json'

const USER_LIBRARIES_KEY = 'QCMCamNextcloudLibraries'
// Surcharges de nom, indexées par token, appliquées après fusion des
// bibliothèques préconfigurées et utilisateur (voir loadLibraries()) —
// un mécanisme unique pour renommer aussi bien une bibliothèque
// préconfigurée (dont le nom vit dans nextcloud-libraries.json, livré
// avec l'appli, donc pas question de le réécrire par utilisateur) qu'une
// bibliothèque ajoutée par l'utilisateur.
const NAME_OVERRIDES_KEY = 'QCMCamNextcloudLibraryNames'
// Tokens des bibliothèques préconfigurées que l'utilisateur a choisi de
// retirer de sa liste — une préconfigurée ne peut pas être supprimée du
// JSON livré avec l'appli (qui revient au prochain déploiement), donc on
// se contente de la masquer durablement à l'affichage, voir
// loadLibraries()/removeLibrary().
const HIDDEN_BUILTINS_KEY = 'QCMCamNextcloudHiddenLibraries'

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

// Livrée avec l'application — voir src/lib/ts/data/nextcloud-libraries.json.
// Contrairement à une bibliothèque ajoutée par l'utilisateur, une entrée
// préconfigurée n'est jamais retirée du fichier lui-même (il revient au
// prochain déploiement) : la supprimer via l'interface ne fait que la
// masquer durablement (voir HIDDEN_BUILTINS_KEY plus haut).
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

async function loadNameOverrides (): Promise<Record<string, string>> {
  if (!storage.isAvailable()) return {}
  const row = await storage.db.store_data.get(NAME_OVERRIDES_KEY)
  if (row === undefined) return {}
  try {
    return JSON.parse(row.data) as Record<string, string>
  } catch (e) {
    return {}
  }
}

async function saveNameOverrides (overrides: Record<string, string>): Promise<void> {
  await storage.db.store_data.put({ uid: NAME_OVERRIDES_KEY, data: JSON.stringify(overrides) })
}

async function loadHiddenBuiltins (): Promise<Set<string>> {
  if (!storage.isAvailable()) return new Set()
  const row = await storage.db.store_data.get(HIDDEN_BUILTINS_KEY)
  if (row === undefined) return new Set()
  try {
    return new Set(JSON.parse(row.data) as string[])
  } catch (e) {
    return new Set()
  }
}

async function saveHiddenBuiltins (hidden: Set<string>): Promise<void> {
  await storage.db.store_data.put({ uid: HIDDEN_BUILTINS_KEY, data: JSON.stringify([...hidden]) })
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
  const hiddenBuiltins = await loadHiddenBuiltins()
  const visibleBuiltins = preconfiguredLibraries.filter((lib) => !hiddenBuiltins.has(lib.token))
  const overrides = await loadNameOverrides()
  return [...visibleBuiltins, ...dedupedUserLibraries].map((lib) => (
    overrides[lib.token] !== undefined ? { ...lib, name: overrides[lib.token] } : lib
  ))
}

export async function renameLibrary (id: string, newName: string): Promise<void> {
  const trimmed = newName.trim()
  if (trimmed === '') return
  const overrides = await loadNameOverrides()
  overrides[id] = trimmed
  await saveNameOverrides(overrides)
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
    throw new Error("Cette instance Nextcloud n'est pas autorisée par ce proxy.")
  }
  const userLibraries = await loadUserLibraries()
  const name = displayName.trim() !== '' ? displayName.trim() : share.instance
  const library: Library = { id: share.token, name, instance: share.instance, token: share.token, builtin: false }
  const withoutDuplicate = userLibraries.filter((lib) => lib.token !== share.token)
  await saveUserLibraries([...withoutDuplicate, library])
  return library
}

export async function removeLibrary (id: string): Promise<void> {
  const isBuiltin = preconfiguredLibraries.some((lib) => lib.token === id)
  if (isBuiltin) {
    const hidden = await loadHiddenBuiltins()
    hidden.add(id)
    await saveHiddenBuiltins(hidden)
  } else {
    const userLibraries = await loadUserLibraries()
    await saveUserLibraries(userLibraries.filter((lib) => lib.id !== id))
  }
  // Nettoie une éventuelle surcharge de nom orpheline pour ce token.
  const overrides = await loadNameOverrides()
  if (overrides[id] !== undefined) {
    delete overrides[id]
    await saveNameOverrides(overrides)
  }
}
