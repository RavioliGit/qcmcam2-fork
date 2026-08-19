// Types partagés par tous les fournisseurs de bibliothèque. Aucun import de
// storage.ts ici ni dans le reste de library/ : ce module entre dans le bundle
// eleve.html, qui n'embarque pas Dexie (voir CLAUDE.md).

export interface LibraryEntry {
  name: string
  path: string
  isFolder: boolean
  size: number
  lastModified: string
}

export type LibraryErrorKind =
  | 'not-found' | 'invalid-format' | 'network'
  | 'forbidden' | 'unauthorized' | 'rate-limited'

export class LibraryError extends Error {
  kind: LibraryErrorKind

  constructor (kind: LibraryErrorKind, message: string) {
    super(message)
    this.name = 'LibraryError'
    this.kind = kind
  }
}

// Une bibliothèque est toujours un partage (mode 'share' côté WebDAV) ou un
// dépôt git public : jamais un compte, qui n'existe que pour l'espace personnel.
export type LibrarySource =
  | { provider: 'nextcloud' | 'webdav', instance: string, token: string }
  | { provider: 'github' | 'gitlab', host: string, repo: string, ref: string, basePath: string }

// Authentification WebDAV. Séparée de LibrarySource car elle porte un secret,
// qui ne se stocke pas au même endroit que la configuration.
export type WebdavAccess =
  | { mode: 'share', instance: string, token: string, password?: string }
  | { mode: 'account', baseUrl: string, username: string, password: string }

export interface LibraryProvider {
  readonly id: LibrarySource['provider']
  parse: (url: string) => LibrarySource | null
  defaultName: (source: LibrarySource) => string
  list: (source: LibrarySource, path: string) => Promise<LibraryEntry[]>
  get: (source: LibrarySource, path: string) => Promise<string>
}
