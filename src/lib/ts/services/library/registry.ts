// Registre des fournisseurs de bibliothèque : à partir d'une URL collée par
// l'enseignant, détecte quel fournisseur sait la traiter. Aucun import de
// storage.ts ici (voir types.ts) : ce module entre dans le bundle eleve.html.

import type { LibraryProvider, LibrarySource } from './types'
import { nextcloudProvider, webdavProvider } from './webdav'

// Ordre d'essai : les fournisseurs les plus spécifiques d'abord. Les providers
// git s'insèrent en tête à la tâche 12 ; nextcloud avant webdav car ils
// reconnaissent la même forme d'URL et se départagent sur l'instance.
const PROVIDERS: LibraryProvider[] = [nextcloudProvider, webdavProvider]

export function detectSource (url: string): LibrarySource | null {
  for (const provider of PROVIDERS) {
    const source = provider.parse(url)
    if (source !== null) return source
  }
  return null
}

export function providerFor (source: LibrarySource): LibraryProvider {
  const provider = PROVIDERS.find((p) => p.id === source.provider)
  if (provider === undefined) throw new Error('Fournisseur inconnu : ' + source.provider)
  return provider
}

// Identifiant stable d'une source. Pour WebDAV c'est le jeton, à l'identique
// de l'ancien `id` : les surcharges de nom (QCMCamNextcloudLibraryNames) et les
// préconfigurées masquées (QCMCamNextcloudHiddenLibraries) restent valides.
export function sourceId (source: LibrarySource): string {
  // switch plutôt que if/else : le champ discriminant `provider` porte une
  // union de deux littéraux dans chaque branche de LibrarySource, un cas où
  // le contrôle de flux de TypeScript ne resserre pas le type via une
  // comparaison d'égalité niée (`!==` combiné en `&&`) — seul un switch sur
  // toutes les valeurs littérales narrows correctement ici.
  switch (source.provider) {
    case 'nextcloud':
    case 'webdav':
      return source.token
    case 'github':
    case 'gitlab':
      return `${source.provider}:${source.host}/${source.repo}@${source.ref}/${source.basePath}`
  }
}

export const LIST_CACHE_TTL_MS = 5 * 60 * 1000

export function libraryCacheKey (source: LibrarySource, path: string): string {
  return 'QCMCamLibraryCache:' + sourceId(source) + ':' + path
}
