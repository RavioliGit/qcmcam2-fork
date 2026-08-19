// Client de la bibliothèque commune de QCM Nextcloud (lecture seule).
// Voir docs/specs/nextcloud-library.md et proxy/nextcloud.php : le
// navigateur ne parle jamais directement à une instance Nextcloud (CORS
// bloquant sur le WebDAV des partages publics), tout passe par ce proxy
// PHP hébergé sur le même domaine que l'application.

// Compatibilité : ce module a été découpé en src/lib/ts/services/library/.
// Les ré-exports ci-dessous évitent de toucher d'un coup les dix fichiers
// qui l'importent ; ils sont migrés au fil des tâches suivantes.
export {
  validateQcmContent, looksLikeQcmFile,
  type RawAnswer, type RawQuestion, type RawQcmExport,
  type RawQcmV1Question, type QcmPreviewData
} from './library/qcmContent'
export { LibraryError as NextcloudError, type LibraryEntry as NextcloudEntry } from './library/types'
// Le transport WebDAV lui-même (proxy PHP, PROPFIND/GET/PUT/DELETE/MKCOL)
// a été déplacé dans library/webdav.ts, qui parle désormais WebdavAccess
// (mode 'share' ou 'account') plutôt que NextcloudShare — voir ce module
// pour les commentaires documentant le proxy, le MKCOL idempotent, etc.
export { listFolder, getFile, putFile, deleteFile, ensureFolder } from './library/webdav'
export { parseShareUrl as parseShareLink } from './library/webdav'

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
