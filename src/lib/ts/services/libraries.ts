// Liste des bibliothèques de QCM (préconfigurées + ajoutées par
// l'utilisateur) — voir docs/specs/nextcloud-library.md. Ouverte à plusieurs
// fournisseurs (voir src/lib/ts/services/library/) : chaque bibliothèque
// porte désormais une `source` typée (nextcloud/webdav/...) au lieu d'un
// couple instance/token à plat.
import storage from './storage'
import { detectSource, providerFor, sourceId } from './library/registry'
import { encodeGitPathSegments, gitlabCandidateFromUrl, probeGitlabDefaultBranch } from './library/git'
import type { LibrarySource } from './library/types'
import { t } from './i18n'
import preconfiguredLibrariesData from '../data/nextcloud-libraries.json'

const USER_LIBRARIES_KEY = 'QCMCamNextcloudLibraries'
// Surcharges de nom, indexées par id de source, appliquées après fusion des
// bibliothèques préconfigurées et utilisateur (voir loadLibraries()) —
// un mécanisme unique pour renommer aussi bien une bibliothèque
// préconfigurée (dont le nom vit dans nextcloud-libraries.json, livré
// avec l'appli, donc pas question de le réécrire par utilisateur) qu'une
// bibliothèque ajoutée par l'utilisateur.
const NAME_OVERRIDES_KEY = 'QCMCamNextcloudLibraryNames'
// Ids des bibliothèques préconfigurées que l'utilisateur a choisi de
// retirer de sa liste — une préconfigurée ne peut pas être supprimée du
// JSON livré avec l'appli (qui revient au prochain déploiement), donc on
// se contente de la masquer durablement à l'affichage, voir
// loadLibraries()/removeLibrary().
const HIDDEN_BUILTINS_KEY = 'QCMCamNextcloudHiddenLibraries'

export interface Library {
  id: string // = identifiant stable de la source (le jeton, pour WebDAV) — voir sourceId()
  name: string
  source: LibrarySource
  builtin: boolean
}

// Ce que LibraryBrowser.svelte/LibraryPreview.svelte acceptent réellement en
// prop `library` : soit une bibliothèque commune (source dans le registre de
// fournisseurs), soit le dossier personnel — voir StoredAccess
// (personalStorage.ts), qui n'est jamais un partage ni un dépôt et n'a donc
// aucune LibrarySource à porter. Un dossier personnel en mode compte n'a pas
// de token de partage à y mettre : plutôt qu'une LibrarySource fabriquée avec
// un token vide (jamais valide, potentiellement déréférencée par erreur lors
// d'un futur refactor), le champ `source` est absent — les deux composants
// ci-dessus le vérifient par `'source' in library` avant tout usage.
export type BrowsableLibrary = Library | { name: string }

interface PreconfiguredLibraryRaw {
  name: string
  instance: string
  token: string
}

// Une entrée déjà au nouveau format (`{ name, source }`) n'est pas pour
// autant sûre : donnée éditée à la main dans les DevTools, ancienne version
// de l'app ayant écrit un fournisseur depuis retiré, ou schéma tronqué par
// un crash pendant l'écriture. sourceId() (registry.ts) suppose en entrée
// une LibrarySource déjà valide — ce n'est pas son rôle de re-vérifier une
// donnée qui vient du disque — donc c'est ici, à la frontière avec le
// stockage, que chaque champ requis par le fournisseur annoncé doit être
// vérifié avant de faire confiance au cast. Un `provider` inconnu, ou connu
// mais avec un champ manquant, doit être rejeté plutôt que de produire une
// Library à moitié construite (id: undefined via le switch exhaustif de
// sourceId(), qui ne matche aucun cas et retombe silencieusement).
function isValidSource (raw: unknown): raw is LibrarySource {
  if (raw === null || typeof raw !== 'object') return false
  const brut = raw as Record<string, unknown>
  switch (brut.provider) {
    case 'nextcloud':
    case 'webdav':
      return typeof brut.instance === 'string' && typeof brut.token === 'string'
    case 'github':
    case 'gitlab':
      return typeof brut.host === 'string' && typeof brut.repo === 'string' &&
        typeof brut.ref === 'string' && typeof brut.basePath === 'string'
    default:
      return false
  }
}

// Une entrée stockée avant l'ouverture multi-fournisseurs n'a pas de champ
// `source` mais un couple instance/token à plat. Elle est remontée en source
// WebDAV ; l'instance décide entre 'nextcloud' et 'webdav', exactement comme
// detectSource() le ferait sur son lien de partage. Renvoie null plutôt que de
// lever : une entrée corrompue ne doit pas rendre toute la liste illisible.
export function remakeLibraryEntry (raw: unknown): Library | null {
  if (raw === null || typeof raw !== 'object') return null
  const brut = raw as { name?: unknown, source?: unknown, instance?: unknown, token?: unknown }
  if (typeof brut.name !== 'string') return null
  if (brut.source !== null && typeof brut.source === 'object') {
    const source = brut.source
    if (!isValidSource(source)) return null
    return { id: sourceId(source), name: brut.name, source, builtin: false }
  }
  if (typeof brut.instance !== 'string' || typeof brut.token !== 'string') return null
  const source = detectSource(`https://${brut.instance}/s/${brut.token}`)
  if (source === null) return null
  return { id: sourceId(source), name: brut.name, source, builtin: false }
}

// Livrée avec l'application — voir src/lib/ts/data/nextcloud-libraries.json.
// Le fichier lui-même reste à l'ancien format (instance/token) : il est
// converti à la lecture par remakeLibraryEntry, avec `builtin: true` forcé.
// Contrairement à une bibliothèque ajoutée par l'utilisateur, une entrée
// préconfigurée n'est jamais retirée du fichier lui-même (il revient au
// prochain déploiement) : la supprimer via l'interface ne fait que la
// masquer durablement (voir HIDDEN_BUILTINS_KEY plus haut).
const preconfiguredLibraries: Library[] = (preconfiguredLibrariesData as PreconfiguredLibraryRaw[])
  .map((lib) => remakeLibraryEntry(lib))
  .filter((lib): lib is Library => lib !== null)
  .map((lib) => ({ ...lib, builtin: true }))

async function loadUserLibraries (): Promise<Library[]> {
  if (!storage.isAvailable()) return []
  const row = await storage.db.store_data.get(USER_LIBRARIES_KEY)
  if (row === undefined) return []
  try {
    const parsed = JSON.parse(row.data) as unknown[]
    return parsed.map((lib) => remakeLibraryEntry(lib)).filter((lib): lib is Library => lib !== null)
  } catch (e) {
    return []
  }
}

async function saveUserLibraries (libraries: Library[]): Promise<void> {
  const serializable = libraries.map(({ name, source }) => ({ name, source }))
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
  // ajoutées par l'utilisateur (même id) ; rien n'empêchait un id ajouté ici
  // de coïncider avec une bibliothèque préconfigurée, ce qui donnait deux
  // entrées de même `id` dans le {#each} de Library.svelte (comportement
  // Svelte non garanti sur des clés dupliquées). Les bibliothèques
  // préconfigurées ont toujours priorité d'affichage.
  const preconfiguredIds = new Set(preconfiguredLibraries.map((lib) => lib.id))
  const dedupedUserLibraries = userLibraries.filter((lib) => !preconfiguredIds.has(lib.id))
  const hiddenBuiltins = await loadHiddenBuiltins()
  const visibleBuiltins = preconfiguredLibraries.filter((lib) => !hiddenBuiltins.has(lib.id))
  const overrides = await loadNameOverrides()
  return [...visibleBuiltins, ...dedupedUserLibraries].map((lib) => (
    overrides[lib.id] !== undefined ? { ...lib, name: overrides[lib.id] } : lib
  ))
}

export async function renameLibrary (id: string, newName: string): Promise<void> {
  const trimmed = newName.trim()
  if (trimmed === '') return
  const overrides = await loadNameOverrides()
  overrides[id] = trimmed
  await saveNameOverrides(overrides)
}

// Lit `default_branch` dans la réponse JSON de `GET /repos/{repo}` de l'API
// GitHub. Extraite en fonction pure (comme classifyGitStatus dans git.ts)
// pour être testée sans mock de fetch.
export function extractDefaultBranch (json: unknown): string {
  if (json === null || typeof json !== 'object') return ''
  const brut = json as { default_branch?: unknown }
  return typeof brut.default_branch === 'string' ? brut.default_branch : ''
}

// Une URL GitHub sans `/tree/` ni `/blob/` (dépôt collé tel quel depuis la
// page d'accueil du dépôt) donne un `ref` vide — voir parseGitUrl(). Résolu
// une seule fois, à l'ajout de la bibliothèque, et figé dans la source
// enregistrée : la bibliothèque ne dépend ainsi pas d'un renommage ultérieur
// de la branche par défaut, et la navigation (githubProvider.list/get) ne
// redemande pas cette information à chaque dossier parcouru.
// GitLab n'est pas concerné : ses URL portent toujours une référence
// explicite (voir parseGitUrl(), marqueur `/-/tree/` ou `/-/blob/`).
// Sur échec (dépôt inexistant, quota GitHub atteint, réseau coupé), on
// renvoie une chaîne vide plutôt que de faire échouer l'ajout de la
// bibliothèque : le fournisseur github sait déjà fonctionner avec un `ref`
// vide (l'API prend alors la branche par défaut à chaque requête) — l'échec
// de cette résolution ne coûte que le figeage, jamais la fonctionnalité.
async function resolveGithubDefaultBranch (repo: string): Promise<string> {
  try {
    const reponse = await fetch(`https://api.github.com/repos/${encodeGitPathSegments(repo)}`, {
      headers: { Accept: 'application/json' }
    })
    if (!reponse.ok) return ''
    return extractDefaultBranch(await reponse.json())
  } catch (e) {
    return ''
  }
}

// Dernier recours quand aucun fournisseur n'a reconnu l'adresse : elle ressemble
// peut-être à un dépôt GitLab « nu » (https://<forge>/<groupe>/<projet>), la forme
// qu'on copie dans la barre du navigateur et donc celle que colle spontanément un
// enseignant. Aucune analyse de l'adresse ne peut l'affirmer — une forge GitLab
// vit sur un domaine quelconque — alors on demande à l'hôte lui-même. Une seule
// requête, uniquement au moment de l'ajout, et seulement si tout le reste a échoué.
async function detectGitlabByProbe (url: string): Promise<LibrarySource | null> {
  const candidat = gitlabCandidateFromUrl(url)
  if (candidat === null) return null
  const branche = await probeGitlabDefaultBranch(candidat.host, candidat.repo)
  if (branche === null) return null
  return { provider: 'gitlab', host: candidat.host, repo: candidat.repo, ref: branche, basePath: '' }
}

export async function addLibraryByLink (shareUrl: string, displayName: string): Promise<Library> {
  // detectSource() remplace parseShareLink()+isAllowedInstance() : la
  // vérification de liste blanche d'instance ne concernait que le
  // fournisseur nextcloud historique (proxy o2switch) — un fournisseur
  // webdav générique accepte désormais n'importe quelle instance tierce,
  // c'est tout l'objet de l'ouverture multi-fournisseurs.
  const parsedSource = detectSource(shareUrl) ?? await detectGitlabByProbe(shareUrl)
  if (parsedSource === null) {
    throw new Error(t('library.error.invalidLibraryUrl'))
  }
  const source: LibrarySource = parsedSource.provider === 'github' && parsedSource.ref === ''
    ? { ...parsedSource, ref: await resolveGithubDefaultBranch(parsedSource.repo) }
    : parsedSource
  const id = sourceId(source)
  const userLibraries = await loadUserLibraries()
  const name = displayName.trim() !== '' ? displayName.trim() : providerFor(source).defaultName(source)
  const library: Library = { id, name, source, builtin: false }
  const withoutDuplicate = userLibraries.filter((lib) => lib.id !== id)
  await saveUserLibraries([...withoutDuplicate, library])
  return library
}

export async function removeLibrary (id: string): Promise<void> {
  const isBuiltin = preconfiguredLibraries.some((lib) => lib.id === id)
  if (isBuiltin) {
    const hidden = await loadHiddenBuiltins()
    hidden.add(id)
    await saveHiddenBuiltins(hidden)
  } else {
    const userLibraries = await loadUserLibraries()
    await saveUserLibraries(userLibraries.filter((lib) => lib.id !== id))
  }
  // Nettoie une éventuelle surcharge de nom orpheline pour cet id.
  const overrides = await loadNameOverrides()
  if (overrides[id] !== undefined) {
    delete overrides[id]
    await saveNameOverrides(overrides)
  }
}
