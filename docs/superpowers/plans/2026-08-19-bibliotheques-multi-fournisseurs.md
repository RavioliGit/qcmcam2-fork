# Bibliothèques et stockage personnel multi-fournisseurs — plan d'implémentation

> **Pour les agents :** SOUS-COMPÉTENCE REQUISE : utiliser
> superpowers:subagent-driven-development (recommandé) ou
> superpowers:executing-plans pour exécuter ce plan tâche par tâche. Les étapes
> utilisent des cases à cocher (`- [ ]`).

**But :** ouvrir les bibliothèques de QCM à tout serveur WebDAV et aux dépôts
publics GitHub/GitLab, et le stockage personnel à tout serveur WebDAV.

**Architecture :** une interface `LibraryProvider` (parse / list / get) derrière
laquelle vivent trois implémentations — WebDAV (via le proxy PHP existant),
GitHub et GitLab (appels directs, CORS permissif). L'écriture reste hors de
l'interface, dans le module WebDAV, et sert le stockage personnel avec deux
modes d'authentification (partage protégé, compte WebDAV).

**Pile technique :** TypeScript, Svelte 4, Dexie, Vite, PHP 8 (proxy),
Vitest (nouveau).

**Spec :** `docs/superpowers/specs/2026-08-19-bibliotheques-multi-fournisseurs-design.md`

## Contraintes globales

* **Français partout** : commentaires, messages, documentation (voir `CLAUDE.md`).
* **`npm run check` doit rester à 0 erreur.** C'est la barrière du projet.
* **Pas de globals Vitest.** `tsconfig.json` fixe `"types": []` pour empêcher
  `@types/node` de redéfinir `setInterval`/`setTimeout` ; ajouter
  `"vitest/globals"` rouvrirait ce bug. Chaque test importe donc explicitement :
  `import { describe, it, expect } from 'vitest'`.
* **Les fichiers `*.test.ts` vivent dans leur propre programme TypeScript**
  (`tsconfig.test.json`), et `tsconfig.json` les exclut. Raison, découverte à la
  tâche 1 : importer `vitest` tire transitivement `vite/dist/node/index.d.ts`,
  qui porte un `/// <reference types="node" />` s'appliquant à **tout** le
  programme TS — ce que `"types": []` ne bloque pas. Sans cette séparation, huit
  erreurs `Timeout n'est pas assignable à number` apparaissent dans des
  composants Svelte sans rapport. Ne pas défaire cette isolation ; `npm run check`
  enchaîne les trois passes.
* **Environnement de test `node`**, sans DOM. Ne pas écrire de test sur
  `parsePropfindXml()`, qui dépend de `DOMParser` : cette fonction reste
  vérifiée à la main. Tout le reste du code ajouté doit être testable sans DOM.
* **`src/lib/ts/services/library/` ne doit jamais importer `storage.ts`.**
  `eleve.html` est une entrée Vite séparée qui consomme ce module ; y faire
  entrer Dexie gonflerait le bundle élève et casserait sa règle d'isolation
  (voir `CLAUDE.md`).
* **5 langues obligatoires** pour toute clé i18n ajoutée :
  `src/lib/ts/locales/library/{fr,en,es,de,it}.ts`.
* **Ne jamais renommer `proxy/nextcloud.php`** : son URL est en dur dans les
  bundles déjà déployés (`PROXY_ENDPOINT`, y compris depuis GitLab Pages).
* **Commits fréquents**, un par tâche au minimum, en français, préfixés
  `feat:` / `refactor:` / `test:` / `fix:` / `docs:`.

---

## Phase A — Fondations (aucun changement visible)

### Tâche 1 : Outillage Vitest et filet sur `validateQcmContent`

**Fichiers :**
- Créer : `vitest.config.ts`
- Créer : `src/lib/ts/services/qcmContent.test.ts`
- Modifier : `package.json` (devDependencies, scripts)

**Interfaces :**
- Consomme : `validateQcmContent()` de `src/lib/ts/services/nextcloudClient.ts`, inchangé.
- Produit : la commande `npm test`, et un filet de tests qui doit rester vert
  pendant tout le déplacement de code des tâches 2 à 6.

- [ ] **Étape 1 : installer Vitest**

```bash
npm install --save-dev vitest@^2
```

- [ ] **Étape 2 : créer la configuration de test**

Fichier séparé plutôt que `test:` dans `vite.config.ts` : le build de
production a quatre points d'entrée et le plugin Svelte, rien de tout cela
n'est utile aux tests, et on évite de toucher au fichier qui produit `dist/`.

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config'

// Tests de modules purs uniquement (voir docs/superpowers/specs/…-design.md) :
// pas de composant Svelte, pas de DOM. environment 'node' est donc suffisant,
// et impose en retour de ne rien tester qui dépende de DOMParser.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node'
  }
})
```

- [ ] **Étape 3 : ajouter les scripts**

Dans `package.json`, section `scripts` :

```json
    "test": "vitest run",
    "test:watch": "vitest"
```

- [ ] **Étape 4 : écrire les tests de caractérisation**

Ils décrivent le comportement **actuel**, pour prouver qu'il ne change pas
quand le code déménagera.

```ts
// src/lib/ts/services/qcmContent.test.ts
import { describe, it, expect } from 'vitest'
import { validateQcmContent, NextcloudError } from './nextcloudClient'

describe('validateQcmContent', () => {
  it('reconnaît un export qcmcam2', () => {
    const contenu = JSON.stringify({
      type: 'qcmcam2',
      qcm: { _name: 'Vecteurs' },
      questions: [{ _content: 'Question ?', _displayMode: 'normal', _answers: [{ _content: 'A', _isCorrect: true }] }]
    })
    const resultat = validateQcmContent(contenu)
    expect(resultat.format).toBe('qcmcam2')
    expect(resultat.name).toBe('Vecteurs')
  })

  it('refuse un qcmcam2 annoncé mais sans questions exploitables', () => {
    const contenu = JSON.stringify({ type: 'qcmcam2', qcm: { _name: 'X' }, questions: [{ pasUneQuestion: true }] })
    expect(() => validateQcmContent(contenu)).toThrow(NextcloudError)
  })

  it('reconnaît le format v1 (objet à clés numériques) et prend le nom du fichier', () => {
    const contenu = JSON.stringify({ 0: { question: '<p>Q1</p>' }, 1: { question: '<p>Q2</p>' } })
    const resultat = validateQcmContent(contenu, 'ancien-qcm.json')
    expect(resultat.format).toBe('qcmcam1')
    expect(resultat.name).toBe('ancien-qcm')
  })

  it('reconnaît le Markdown QCMCam', () => {
    const contenu = '# Mon titre\n\n## Question ?\n\n- [x] Vrai\n- [ ] Faux\n'
    const resultat = validateQcmContent(contenu)
    expect(resultat.format).toBe('markdown')
  })

  it('rejette un contenu qui ne ressemble à aucun format', () => {
    expect(() => validateQcmContent('bonjour')).toThrow(NextcloudError)
  })
})
```

- [ ] **Étape 5 : lancer les tests**

Commande : `npm test`
Attendu : 5 tests passent. Si l'un échoue, **ne pas modifier le code source** —
corriger le test pour qu'il décrive le comportement réel, c'est son rôle.

- [ ] **Étape 6 : vérifier le typage**

Commande : `npm run check`
Attendu : 0 erreur. Si `describe`/`it` sont signalés comme inconnus, c'est que
l'import explicite de `vitest` manque en tête de fichier.

- [ ] **Étape 7 : commit**

```bash
git add package.json package-lock.json vitest.config.ts src/lib/ts/services/qcmContent.test.ts
git commit -m "test: filet de tests sur validateQcmContent avec Vitest"
```

---

### Tâche 2 : Types partagés et déplacement de `validateQcmContent`

**Fichiers :**
- Créer : `src/lib/ts/services/library/types.ts`
- Créer : `src/lib/ts/services/library/qcmContent.ts`
- Modifier : `src/lib/ts/services/nextcloudClient.ts`
- Modifier : `src/lib/ts/services/qcmContent.test.ts` (import)

**Interfaces :**
- Consomme : le filet de la tâche 1.
- Produit : `LibraryEntry`, `LibraryError`, `LibraryErrorKind`, `LibrarySource`,
  `WebdavAccess` depuis `library/types.ts` ; `validateQcmContent()`,
  `looksLikeQcmFile()` et les types `Raw*` depuis `library/qcmContent.ts`.

- [ ] **Étape 1 : créer les types**

```ts
// src/lib/ts/services/library/types.ts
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
```

- [ ] **Étape 2 : déplacer le contenu QCM**

Déplacer depuis `nextcloudClient.ts` vers
`src/lib/ts/services/library/qcmContent.ts`, **sans modifier une ligne de
logique ni un commentaire** : `RawAnswer`, `RawQuestion`, `RawQcmExport`,
`RawQcmV1Question`, `QcmPreviewData`, `isRawAnswer`, `isRawQuestion`,
`isRawQcmV1Question`, `extractV1Questions`, `nameFromFilename`,
`looksLikeQcmFile`, `validateQcmContent`.

Seul changement : les `throw new NextcloudError(...)` deviennent
`throw new LibraryError(...)`, importé de `./types`.

- [ ] **Étape 3 : faire de `nextcloudClient.ts` un ré-export**

En tête de `nextcloudClient.ts`, remplacer le code déplacé par :

```ts
// Compatibilité : ce module a été découpé en src/lib/ts/services/library/.
// Les ré-exports ci-dessous évitent de toucher d'un coup les dix fichiers
// qui l'importent ; ils sont migrés au fil des tâches suivantes.
export {
  validateQcmContent, looksLikeQcmFile,
  type RawAnswer, type RawQuestion, type RawQcmExport,
  type RawQcmV1Question, type QcmPreviewData
} from './library/qcmContent'
export { LibraryError as NextcloudError, type LibraryEntry as NextcloudEntry } from './library/types'
```

- [ ] **Étape 4 : pointer le test sur le nouveau module**

Dans `src/lib/ts/services/qcmContent.test.ts`, remplacer la ligne d'import par :

```ts
import { validateQcmContent } from './library/qcmContent'
import { LibraryError } from './library/types'
```

et remplacer les `toThrow(NextcloudError)` par `toThrow(LibraryError)`.
Déplacer le fichier en `src/lib/ts/services/library/qcmContent.test.ts`.

- [ ] **Étape 5 : lancer les tests et le typage**

Commandes : `npm test` puis `npm run check`
Attendu : 5 tests passent, 0 erreur de type. Les fichiers qui importaient
`NextcloudError` continuent de compiler grâce au ré-export.

- [ ] **Étape 6 : commit**

```bash
git add src/lib/ts/services/library src/lib/ts/services/nextcloudClient.ts
git rm --cached src/lib/ts/services/qcmContent.test.ts 2>/dev/null || true
git commit -m "refactor: extrait les types et la validation de contenu vers library/"
```

---

### Tâche 3 : Module WebDAV avec `WebdavAccess`

**Fichiers :**
- Créer : `src/lib/ts/services/library/webdav.ts`
- Créer : `src/lib/ts/services/library/webdav.test.ts`
- Modifier : `src/lib/ts/services/nextcloudClient.ts`

**Interfaces :**
- Consomme : `LibraryEntry`, `LibraryError`, `WebdavAccess` de `./types`.
- Produit : `parseShareUrl(url)`, `normalizeDavPath(path)`, `shareAccess(source, password?)`,
  `listFolder(access, path)`, `getFile(access, path)`, `putFile(access, path, content)`,
  `deleteFile(access, path)`, `ensureFolder(access, path)`.

- [ ] **Étape 1 : écrire les tests des fonctions pures**

```ts
// src/lib/ts/services/library/webdav.test.ts
import { describe, it, expect } from 'vitest'
import { parseShareUrl, normalizeDavPath } from './webdav'
import { LibraryError } from './types'

describe('parseShareUrl', () => {
  it('extrait instance et jeton d’un lien de partage', () => {
    expect(parseShareUrl('https://nuage.apps.education.fr/s/AbCd1234'))
      .toEqual({ instance: 'nuage.apps.education.fr', token: 'AbCd1234' })
  })

  it('accepte un lien avec chemin supplémentaire après le jeton', () => {
    expect(parseShareUrl('https://cloud.exemple.fr/s/XyZ/download?path=/a'))
      .toEqual({ instance: 'cloud.exemple.fr', token: 'XyZ' })
  })

  it('renvoie null sur une URL sans jeton de partage', () => {
    expect(parseShareUrl('https://cloud.exemple.fr/remote.php/dav/files/sebc/')).toBeNull()
  })

  it('renvoie null sur une chaîne qui n’est pas une URL', () => {
    expect(parseShareUrl('nuage.apps.education.fr')).toBeNull()
  })
})

describe('normalizeDavPath', () => {
  it('retire les barres obliques de début et de fin', () => {
    expect(normalizeDavPath('/Dossier/QCM/')).toBe('Dossier/QCM')
  })

  it('réduit les barres obliques répétées', () => {
    expect(normalizeDavPath('a//b')).toBe('a/b')
  })

  it('accepte un chemin vide', () => {
    expect(normalizeDavPath('')).toBe('')
  })

  it('refuse tout segment de remontée', () => {
    expect(() => normalizeDavPath('a/../../etc/passwd')).toThrow(LibraryError)
  })

  it('refuse une remontée en tout début de chemin', () => {
    expect(() => normalizeDavPath('../secrets')).toThrow(LibraryError)
  })
})
```

- [ ] **Étape 2 : lancer les tests pour les voir échouer**

Commande : `npm test`
Attendu : ÉCHEC, `Failed to resolve import "./webdav"`.

- [ ] **Étape 3 : créer le module**

Déplacer depuis `nextcloudClient.ts` : `PROXY_ENDPOINT`, `extractPathAfterWebdavRoot`,
`parsePropfindXml`, `fetchFromProxy`, `listFolder`, `getFile`, `putFile`,
`deleteFile`, `ensureFolder` — commentaires compris. Les adaptations :

```ts
// src/lib/ts/services/library/webdav.ts
import { LibraryError, type LibraryEntry, type LibrarySource, type WebdavAccess } from './types'
import { t } from '../i18n'

export function parseShareUrl (url: string): { instance: string, token: string } | null {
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

// Normalise un chemin relatif au dossier racine du partage ou du compte.
// Le refus des segments « .. » est une vraie protection, pas un confort : en
// mode compte le chemin est concaténé à une URL de base, et une remontée
// sortirait du dossier que l'utilisateur a choisi d'exposer. Le proxy PHP
// refait ce contrôle de son côté — c'est celui-là qui compte réellement,
// celui-ci évite un aller-retour réseau pour une erreur évidente.
export function normalizeDavPath (path: string): string {
  const nettoye = path.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\/{2,}/g, '/')
  if (nettoye.split('/').includes('..')) {
    throw new LibraryError('forbidden', t('library.error.pathTraversal'))
  }
  return nettoye
}

// Construit l'accès en mode partage à partir d'une source de bibliothèque.
// Le mot de passe est absent pour une bibliothèque publique, renseigné pour
// l'espace personnel configuré en partage protégé.
export function shareAccess (source: LibrarySource, password?: string): WebdavAccess {
  if (source.provider !== 'nextcloud' && source.provider !== 'webdav') {
    throw new LibraryError('forbidden', t('library.error.writeNotAllowed'))
  }
  return { mode: 'share', instance: source.instance, token: source.token, password }
}
```

`fetchFromProxy` prend désormais `access: WebdavAccess` et sérialise :

```ts
async function fetchFromProxy (method: DavMethod, access: WebdavAccess, path: string, content?: string): Promise<{ status: number, text: string }> {
  const chemin = normalizeDavPath(path)
  const identification = access.mode === 'share'
    ? { instance: access.instance, token: access.token, password: access.password ?? '' }
    : { mode: 'account', baseUrl: access.baseUrl, username: access.username, password: access.password }
  // … suite identique à l'existant : POST JSON vers PROXY_ENDPOINT avec
  // { method, ...identification, path: chemin, ...(content !== undefined ? { content } : {}) }
}
```

Le mode `'account'` n'est pas encore accepté par le proxy — c'est la tâche 9.
Le code client le sérialise déjà pour n'avoir à toucher qu'au PHP plus tard.

- [ ] **Étape 4 : lancer les tests**

Commande : `npm test`
Attendu : 14 tests passent (5 de la tâche 1, 9 ici).

- [ ] **Étape 5 : ajouter la clé i18n `library.error.pathTraversal`**

Dans les cinq fichiers `src/lib/ts/locales/library/*.ts` :

```ts
// fr.ts
'library.error.pathTraversal': 'Chemin de fichier invalide.',
// en.ts
'library.error.pathTraversal': 'Invalid file path.',
// es.ts
'library.error.pathTraversal': 'Ruta de archivo no válida.',
// de.ts
'library.error.pathTraversal': 'Ungültiger Dateipfad.',
// it.ts
'library.error.pathTraversal': 'Percorso del file non valido.',
```

- [ ] **Étape 6 : ré-exporter depuis `nextcloudClient.ts`**

```ts
export { listFolder, getFile, putFile, deleteFile, ensureFolder } from './library/webdav'
export { parseShareUrl as parseShareLink } from './library/webdav'
```

Les appelants passent encore un objet `{ instance, token, password }` : il est
structurellement compatible avec `{ mode: 'share', … }` **sauf** le champ
`mode`. Ajouter donc dans les appelants existants, sans changer leur logique,
`mode: 'share'` — un seul mot par site d'appel :
`nextcloudUserStorage.ts` (`personalShare()` et les fonctions qui construisent
un share), `LibraryBrowser.svelte:35`, `Library.svelte:37-38`.

- [ ] **Étape 7 : vérifier le typage**

Commande : `npm run check`
Attendu : 0 erreur. Les erreurs éventuelles pointent les sites d'appel où
`mode: 'share'` manque encore.

- [ ] **Étape 8 : commit**

```bash
git add src/lib/ts/services/library src/lib/ts/services/nextcloudClient.ts src/lib/ts/locales/library src/lib/ts/services/nextcloudUserStorage.ts src/components
git commit -m "refactor: transport WebDAV isolé, authentification typée WebdavAccess"
```

---

### Tâche 4 : Registre de fournisseurs et détection d'URL

**Fichiers :**
- Créer : `src/lib/ts/services/library/registry.ts`
- Créer : `src/lib/ts/services/library/registry.test.ts`
- Modifier : `src/lib/ts/services/library/webdav.ts` (ajout des deux providers)

**Interfaces :**
- Consomme : `parseShareUrl`, `listFolder`, `getFile` de `./webdav`.
- Produit : `detectSource(url)`, `providerFor(source)`, `sourceId(source)`,
  `libraryCacheKey(source, path)`, `LIST_CACHE_TTL_MS`.

- [ ] **Étape 1 : écrire les tests**

```ts
// src/lib/ts/services/library/registry.test.ts
import { describe, it, expect } from 'vitest'
import { detectSource, sourceId, libraryCacheKey } from './registry'

describe('detectSource', () => {
  it('reconnaît un partage Apps Éducation comme nextcloud', () => {
    expect(detectSource('https://nuage.apps.education.fr/s/AbCd'))
      .toEqual({ provider: 'nextcloud', instance: 'nuage.apps.education.fr', token: 'AbCd' })
  })

  it('reconnaît un partage d’une instance tierce comme webdav', () => {
    expect(detectSource('https://cloud.exemple.fr/s/AbCd'))
      .toEqual({ provider: 'webdav', instance: 'cloud.exemple.fr', token: 'AbCd' })
  })

  it('renvoie null sur une URL non reconnue', () => {
    expect(detectSource('https://exemple.fr/un/dossier')).toBeNull()
  })
})

describe('sourceId', () => {
  it('garde le jeton comme identifiant WebDAV, pour ne pas invalider l’existant', () => {
    expect(sourceId({ provider: 'nextcloud', instance: 'nuage.apps.education.fr', token: 'AbCd' })).toBe('AbCd')
  })
})

describe('libraryCacheKey', () => {
  it('distingue deux chemins de la même source', () => {
    const source = { provider: 'webdav', instance: 'cloud.exemple.fr', token: 'T' } as const
    expect(libraryCacheKey(source, 'a')).not.toBe(libraryCacheKey(source, 'b'))
  })
})
```

- [ ] **Étape 2 : lancer les tests pour les voir échouer**

Commande : `npm test`
Attendu : ÉCHEC, `Failed to resolve import "./registry"`.

- [ ] **Étape 3 : ajouter les deux providers WebDAV**

À la fin de `src/lib/ts/services/library/webdav.ts` :

```ts
// Motif des instances relevant du proxy « historique » : elles restent
// étiquetées 'nextcloud' pour que les bibliothèques préconfigurées et les
// espaces personnels déjà configurés gardent exactement leur comportement.
const APPS_EDUCATION_PATTERN = /^([a-z0-9-]+\.)*apps\.education\.fr$/i

function creerProvider (id: 'nextcloud' | 'webdav'): LibraryProvider {
  return {
    id,
    parse (url: string) {
      const partage = parseShareUrl(url)
      if (partage === null) return null
      const estAppsEducation = APPS_EDUCATION_PATTERN.test(partage.instance)
      if (estAppsEducation !== (id === 'nextcloud')) return null
      return { provider: id, instance: partage.instance, token: partage.token }
    },
    defaultName (source) {
      return source.provider === 'nextcloud' || source.provider === 'webdav' ? source.instance : ''
    },
    async list (source, path) {
      return await listFolder(shareAccess(source), path)
    },
    async get (source, path) {
      return await getFile(shareAccess(source), path)
    }
  }
}

export const nextcloudProvider = creerProvider('nextcloud')
// (ajouter `type LibraryProvider` à l'import de './types' en tête de fichier)
export const webdavProvider = creerProvider('webdav')
```

- [ ] **Étape 4 : créer le registre**

```ts
// src/lib/ts/services/library/registry.ts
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
  if (source.provider === 'nextcloud' || source.provider === 'webdav') return source.token
  return `${source.provider}:${source.host}/${source.repo}@${source.ref}/${source.basePath}`
}

export const LIST_CACHE_TTL_MS = 5 * 60 * 1000

export function libraryCacheKey (source: LibrarySource, path: string): string {
  return 'QCMCamLibraryCache:' + sourceId(source) + ':' + path
}
```

- [ ] **Étape 5 : lancer les tests**

Commande : `npm test`
Attendu : 19 tests passent (5 + 9 + 5).

- [ ] **Étape 6 : commit**

```bash
git add src/lib/ts/services/library
git commit -m "feat: registre de fournisseurs de bibliothèque et détection d'URL"
```

---

### Tâche 5 : `Library.source` et migration du stockage

**Fichiers :**
- Créer : `src/lib/ts/services/libraries.ts` (depuis `nextcloudLibraries.ts`)
- Créer : `src/lib/ts/services/libraries.test.ts`
- Supprimer : `src/lib/ts/services/nextcloudLibraries.ts`

**Interfaces :**
- Consomme : `detectSource`, `sourceId` de `library/registry`.
- Produit : `Library { id, name, source, builtin }`, `remakeLibraryEntry(raw)`,
  et les fonctions existantes `loadLibraries`, `addLibraryByLink`,
  `removeLibrary`, `renameLibrary`, inchangées côté signature sauf le type
  `Library`.

- [ ] **Étape 1 : écrire les tests de migration**

```ts
// src/lib/ts/services/libraries.test.ts
import { describe, it, expect } from 'vitest'
import { remakeLibraryEntry } from './libraries'

describe('remakeLibraryEntry', () => {
  it('remonte une entrée ancienne (sans provider) en source nextcloud', () => {
    const entree = remakeLibraryEntry({ name: 'Maths', instance: 'nuage.apps.education.fr', token: 'AbCd' })
    expect(entree).toEqual({
      id: 'AbCd',
      name: 'Maths',
      source: { provider: 'nextcloud', instance: 'nuage.apps.education.fr', token: 'AbCd' },
      builtin: false
    })
  })

  it('remonte une entrée ancienne d’instance tierce en source webdav', () => {
    const entree = remakeLibraryEntry({ name: 'Perso', instance: 'cloud.exemple.fr', token: 'XyZ' })
    expect(entree?.source).toEqual({ provider: 'webdav', instance: 'cloud.exemple.fr', token: 'XyZ' })
  })

  it('relit une entrée déjà au nouveau format', () => {
    const source = { provider: 'webdav', instance: 'cloud.exemple.fr', token: 'XyZ' }
    expect(remakeLibraryEntry({ name: 'Perso', source })?.source).toEqual(source)
  })

  it('ignore une entrée illisible plutôt que de faire échouer toute la liste', () => {
    expect(remakeLibraryEntry({ name: 'Cassée' })).toBeNull()
    expect(remakeLibraryEntry(null)).toBeNull()
  })
})
```

- [ ] **Étape 2 : lancer les tests pour les voir échouer**

Commande : `npm test`
Attendu : ÉCHEC, `remakeLibraryEntry is not a function`.

- [ ] **Étape 3 : renommer le module et écrire la migration**

```bash
git mv src/lib/ts/services/nextcloudLibraries.ts src/lib/ts/services/libraries.ts
```

Dans `libraries.ts`, remplacer le type `Library` et ajouter :

```ts
export interface Library {
  id: string
  name: string
  source: LibrarySource
  builtin: boolean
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
    const source = brut.source as LibrarySource
    return { id: sourceId(source), name: brut.name, source, builtin: false }
  }
  if (typeof brut.instance !== 'string' || typeof brut.token !== 'string') return null
  const source = detectSource(`https://${brut.instance}/s/${brut.token}`)
  if (source === null) return null
  return { id: sourceId(source), name: brut.name, source, builtin: false }
}
```

`loadUserLibraries()` applique `remakeLibraryEntry` et filtre les `null`.
`saveUserLibraries()` sérialise `{ name, source }`. `addLibraryByLink()`
remplace `parseShareLink` + `isAllowedInstance` par `detectSource()`, et lève
`new Error(t('library.error.invalidShareLink'))` quand la détection renvoie
`null`. Les bibliothèques préconfigurées de
`src/lib/ts/data/nextcloud-libraries.json` sont converties à la lecture par le
même `remakeLibraryEntry`, avec `builtin: true` forcé — le fichier JSON n'est
pas modifié.

- [ ] **Étape 4 : lancer les tests**

Commande : `npm test`
Attendu : 23 tests passent.

- [ ] **Étape 5 : mettre à jour les importateurs**

`Library.svelte` et `LibraryBrowser.svelte` importent `Library` depuis
`../../lib/ts/services/libraries`. Partout où ils lisaient `library.instance`
et `library.token`, ils lisent maintenant `library.source`.

- [ ] **Étape 6 : vérifier le typage**

Commande : `npm run check`
Attendu : 0 erreur.

- [ ] **Étape 7 : commit**

```bash
git add -A src/lib/ts/services src/components/library
git commit -m "refactor: Library porte une source de fournisseur, avec migration des entrées existantes"
```

---

### Tâche 6 : Composants branchés sur le registre

**Fichiers :**
- Modifier : `src/components/library/LibraryBrowser.svelte`
- Modifier : `src/components/library/LibraryPreview.svelte`
- Modifier : `src/components/library/Library.svelte`
- Modifier : `src/components/eleve/EleveApp.svelte`
- Modifier : `src/lib/ts/services/qcmPreview.ts`
- Supprimer : `src/lib/ts/services/nextcloudClient.ts`

**Interfaces :**
- Consomme : `providerFor`, `libraryCacheKey`, `LIST_CACHE_TTL_MS` du registre ;
  `listFolder`/`getFile`/`deleteFile` du module WebDAV.
- Produit : plus aucun import de `nextcloudClient.ts` dans le dépôt.

- [ ] **Étape 1 : remplacer les appels de lecture**

Dans `LibraryBrowser.svelte`, `listFolder(share, path)` devient
`providerFor(library.source).list(library.source, path)` pour une bibliothèque,
et reste `listFolder(access, path)` quand `writable` est vrai (espace personnel,
qui a besoin de l'accès authentifié). Le prop `password?: string` devient
`access?: WebdavAccess`. Idem `LibraryPreview.svelte` avec `.get()`.

Les clés de cache suivent : `nextcloudListCacheKey(share, path)` devient
`libraryCacheKey(library.source, path)` et `NEXTCLOUD_LIST_CACHE_TTL_MS` devient
`LIST_CACHE_TTL_MS`, importés du registre. Le préfixe de clé change, donc les
entrées de `sessionStorage` posées par l'ancienne version sont simplement
ignorées — sans conséquence, leur durée de vie étant de 5 minutes.

- [ ] **Étape 2 : migrer les imports restants**

Remplacer dans les six fichiers concernés :

```ts
// avant
import { NextcloudError, type NextcloudEntry } from '.../nextcloudClient'
// après
import { LibraryError, type LibraryEntry } from '.../library/types'
```

et les usages `e instanceof NextcloudError` → `e instanceof LibraryError`.
Dans `qcmPreview.ts`, `RawQcmV1Question` vient de `./library/qcmContent`.

- [ ] **Étape 3 : supprimer le module de compatibilité**

```bash
git rm src/lib/ts/services/nextcloudClient.ts
grep -rn "nextcloudClient" src && echo "IMPORTS RESTANTS" || echo "OK"
```

Attendu : `OK`. Sinon, migrer les imports affichés.

- [ ] **Étape 4 : vérifier**

Commandes : `npm test`, `npm run check`, puis `npx eslint` **sur les seuls
fichiers modifiés par cette tâche** (les listant explicitement).
Attendu : 23 tests, 0 erreur de type, aucune nouvelle erreur eslint.
Ne jamais lancer `npx eslint src` ni `npx eslint .` : aucun `.eslintignore` ne
protège les bibliothèques vendorisées de `src/lib/js/`, ce qui produit plus de
570 000 problèmes sans rapport avec le travail.

- [ ] **Étape 5 : test manuel**

Lancer `npm start`. Ouvrir la bibliothèque, parcourir une bibliothèque
préconfigurée, prévisualiser puis importer un QCM, vérifier que l'espace
personnel se connecte, envoie un QCM et affiche l'indicateur « déjà
sauvegardé ». **Rien ne doit avoir changé du point de vue de l'utilisateur** :
c'est le critère de fin de la phase A.

- [ ] **Étape 6 : commit**

```bash
git add -A src
git commit -m "refactor: composants branchés sur le registre de fournisseurs"
```

---

## Phase B — Bibliothèques WebDAV génériques

### Tâche 7 : Liste blanche externalisée dans le proxy

**Fichiers :**
- Modifier : `proxy/nextcloud.php`
- Créer : `proxy/webdavhosts.php.exemple`
- Modifier : `.gitignore`

**Interfaces :**
- Consomme : rien du code TypeScript.
- Produit : un refus au format `{"source":"proxy","code":"instance-not-allowed","error":"…"}`,
  consommé par la tâche 8.

- [ ] **Étape 1 : créer le modèle de configuration**

```php
<?php
// proxy/webdavhosts.php.exemple — copier en webdavhosts.php sur le serveur.
//
// Hôtes WebDAV autorisés EN PLUS des instances Apps Éducation. Noms d'hôte
// EXACTS, jamais de motif : un motif mal écrit rouvrirait le proxy à tout
// Internet, ce qui en ferait un relais de scan du réseau interne de
// l'hébergement. Ajouts à la demande des utilisateurs.
return [
    // 'cloud.exemple.fr',
];
```

- [ ] **Étape 2 : ignorer le fichier réel**

Ajouter à `.gitignore` :

```gitignore
# Configuration serveur, jamais versionnée (cf. proxy/turnconfig.php)
proxy/webdavhosts.php
```

- [ ] **Étape 3 : brancher la liste dans le proxy**

Dans `proxy/nextcloud.php`, remplacer la vérification d'instance par :

```php
/**
 * Hôtes autorisés : le motif Apps Éducation en socle, plus les hôtes exacts
 * listés dans webdavhosts.php s'il existe. Fichier absent = comportement
 * strictement identique à l'existant, donc rien à déployer pour que les
 * bibliothèques actuelles continuent de fonctionner.
 */
function isAllowedHost(string $host): bool
{
    if (preg_match(ALLOWED_INSTANCE_PATTERN, $host) === 1) {
        return true;
    }
    $configPath = __DIR__ . '/webdavhosts.php';
    if (!is_file($configPath)) {
        return false;
    }
    $hosts = require $configPath;
    return is_array($hosts) && in_array(strtolower($host), array_map('strtolower', $hosts), true);
}
```

et le refus correspondant :

```php
if (!isAllowedHost($instance)) {
    fail(403, 'instance-not-allowed', "Cette instance n'est pas autorisée par ce proxy.");
}
```

- [ ] **Étape 4 : vérifier à la main**

Sans `webdavhosts.php` : une requête sur une instance Apps Éducation passe, une
requête sur `cloud.exemple.fr` renvoie 403 avec `"code":"instance-not-allowed"`.
Avec le fichier contenant `cloud.exemple.fr` : la seconde passe. Vérifier aussi
qu'un fichier au contenu invalide (`return 'oups';`) ne fait pas passer l'hôte.

- [ ] **Étape 5 : commit**

```bash
git add proxy/nextcloud.php proxy/webdavhosts.php.exemple .gitignore
git commit -m "feat(proxy): liste blanche d'hôtes WebDAV extensible hors dépôt"
```

---

### Tâche 8 : Message d'erreur dédié côté client

**Fichiers :**
- Modifier : `src/lib/ts/services/library/webdav.ts`
- Modifier : `src/components/eleve/EleveApp.svelte`
- Modifier : `src/lib/ts/locales/library/{fr,en,es,de,it}.ts`

**Interfaces :**
- Consomme : le code `instance-not-allowed` de la tâche 7.
- Produit : un `LibraryError` de kind `forbidden` portant
  `t('library.error.instanceNotAllowedAsk')`.

- [ ] **Étape 1 : ajouter la clé i18n dans les cinq langues**

```ts
// fr.ts
'library.error.instanceNotAllowedAsk': "Cet hébergeur n'est pas encore autorisé par QCMCam. Demandez son ajout en indiquant son adresse.",
// en.ts
'library.error.instanceNotAllowedAsk': 'This host is not allowed by QCMCam yet. Ask for it to be added, mentioning its address.',
// es.ts
'library.error.instanceNotAllowedAsk': 'Este servidor aún no está autorizado por QCMCam. Solicite que se añada indicando su dirección.',
// de.ts
'library.error.instanceNotAllowedAsk': 'Dieser Anbieter ist von QCMCam noch nicht zugelassen. Bitten Sie um Aufnahme und nennen Sie seine Adresse.',
// it.ts
'library.error.instanceNotAllowedAsk': "Questo host non è ancora autorizzato da QCMCam. Chiedine l'aggiunta indicando il suo indirizzo.",
```

- [ ] **Étape 2 : distinguer le refus dans le transport**

Dans `webdav.ts`, `fetchFromProxy` renvoie aussi le corps déjà analysé lorsqu'il
s'agit d'un refus du proxy ; les fonctions `listFolder`/`getFile`/… traduisent :

```ts
// Le proxy signe ses refus avec "source":"proxy" et un code machine, ce qui
// permet de distinguer « hébergeur non autorisé » d'un 403 renvoyé par le
// serveur WebDAV amont (droit manquant sur le dossier).
function refusDuProxy (text: string): string | null {
  try {
    const corps = JSON.parse(text) as { source?: string, code?: string }
    return corps.source === 'proxy' && typeof corps.code === 'string' ? corps.code : null
  } catch (e) {
    return null
  }
}
```

et dans chaque branche `status === 403` :

```ts
if (status === 403) {
  const code = refusDuProxy(text)
  throw new LibraryError('forbidden', code === 'instance-not-allowed'
    ? t('library.error.instanceNotAllowedAsk')
    : t('library.error.instanceNotAllowed'))
}
```

- [ ] **Étape 3 : retirer la validation locale du lecteur élève**

Dans `EleveApp.svelte`, supprimer l'import et l'appel de `isAllowedInstance` :
le refus vient désormais du proxy, avec un message plus utile. Vérifier que le
`catch` existant affiche bien `e.message` d'un `LibraryError`.

- [ ] **Étape 4 : vérifier**

Commandes : `npm test`, `npm run check`
Attendu : 23 tests, 0 erreur.

- [ ] **Étape 5 : test manuel**

Ajouter une bibliothèque par le lien de partage d'une instance Nextcloud tierce
non listée : le message doit inviter à demander l'ajout de l'hébergeur. Ajouter
l'hôte dans `webdavhosts.php`, recharger, parcourir : la bibliothèque
fonctionne et un QCM s'importe.

- [ ] **Étape 6 : commit**

```bash
git add src/lib/ts/services/library src/components/eleve/EleveApp.svelte src/lib/ts/locales/library
git commit -m "feat: bibliothèques sur toute instance WebDAV autorisée"
```

---

## Phase C — Stockage personnel sur WebDAV quelconque

### Tâche 9 : Mode compte dans le proxy

**Fichiers :**
- Modifier : `proxy/nextcloud.php`

**Interfaces :**
- Consomme : le champ `mode` déjà sérialisé par `fetchFromProxy` (tâche 3).
- Produit : la prise en charge de `{ mode: "account", baseUrl, username, password }`.

- [ ] **Étape 1 : valider et construire l'URL amont**

```php
/**
 * Mode compte : l'URL amont est la racine WebDAV fournie par l'utilisateur,
 * suivie du chemin demandé, avec l'authentification Basic de son compte
 * (mot de passe d'application — voir la spec).
 *
 * Contrôles indispensables AVANT toute concaténation : schéma https, port 443,
 * hôte en liste blanche. Le chemin est normalisé et tout segment « .. » est
 * refusé, sans quoi une remontée sortirait du dossier que l'utilisateur a
 * choisi d'exposer.
 */
function buildAccountUrl(string $baseUrl, string $path): string
{
    $parts = parse_url($baseUrl);
    if ($parts === false || ($parts['scheme'] ?? '') !== 'https' || !isset($parts['host'])) {
        fail(400, 'invalid-base-url', 'Adresse WebDAV invalide.');
    }
    if (isset($parts['port']) && $parts['port'] !== 443) {
        fail(403, 'port-not-allowed', 'Seul le port 443 est autorisé.');
    }
    if (!isAllowedHost($parts['host'])) {
        fail(403, 'instance-not-allowed', "Cet hébergeur n'est pas autorisé par ce proxy.");
    }
    foreach (explode('/', $path) as $segment) {
        if ($segment === '..') {
            fail(400, 'invalid-path', 'Chemin de fichier invalide.');
        }
    }
    return rtrim($baseUrl, '/') . '/' . ltrim($path, '/');
}
```

- [ ] **Étape 2 : aiguiller selon le mode**

```php
$mode = $input['mode'] ?? 'share';
if ($mode === 'account') {
    $username = (string) ($input['username'] ?? '');
    $password = (string) ($input['password'] ?? '');
    if ($username === '') {
        fail(400, 'missing-username', 'Identifiant manquant.');
    }
    $upstreamUrl = buildAccountUrl((string) ($input['baseUrl'] ?? ''), $path);
    $authUser = $username;
    $authPassword = $password;
} else {
    // … construction existante : https://<instance>/public.php/webdav/<path>,
    // Basic <token>:<password>
}
```

Le reste du script (méthodes autorisées, tailles maximales, timeout,
`follow_location => 0`, en-têtes de réponse) est **inchangé** et s'applique
identiquement aux deux modes.

- [ ] **Étape 3 : vérifier à la main**

Avec un compte Nextcloud de test et un mot de passe d'application :
`PROPFIND` sur la racine liste le dossier ; `PUT` puis `DELETE` d'un fichier
témoin fonctionnent ; un `path` contenant `..` renvoie 400 `invalid-path` ;
une `baseUrl` en `http://` renvoie 400 ; une `baseUrl` sur un hôte non listé
renvoie 403 `instance-not-allowed`.

- [ ] **Étape 4 : commit**

```bash
git add proxy/nextcloud.php
git commit -m "feat(proxy): authentification par compte WebDAV en plus du partage"
```

---

### Tâche 10 : `personalStorage.ts` en deux modes

**Fichiers :**
- Créer : `src/lib/ts/services/personalStorage.ts` (depuis `nextcloudUserStorage.ts`)
- Créer : `src/lib/ts/services/personalStorage.test.ts`
- Supprimer : `src/lib/ts/services/nextcloudUserStorage.ts`

**Interfaces :**
- Consomme : `WebdavAccess`, `normalizeDavPath`, les fonctions d'écriture WebDAV.
- Produit : `parsePersonalUrl(url)`, `withPassword(stored, password)`,
  `remakePersonalConfig(raw)`, et les fonctions existantes avec `WebdavAccess`
  en paramètre.

- [ ] **Étape 1 : écrire les tests**

```ts
// src/lib/ts/services/personalStorage.test.ts
import { describe, it, expect } from 'vitest'
import { parsePersonalUrl, withPassword, remakePersonalConfig } from './personalStorage'

describe('parsePersonalUrl', () => {
  it('reconnaît un lien de partage protégé', () => {
    expect(parsePersonalUrl('https://cloud.exemple.fr/s/AbCd'))
      .toEqual({ mode: 'share', instance: 'cloud.exemple.fr', token: 'AbCd' })
  })

  it('reconnaît une racine WebDAV comme un compte', () => {
    expect(parsePersonalUrl('https://cloud.exemple.fr/remote.php/dav/files/sebc/QCMCam/'))
      .toEqual({ mode: 'account', baseUrl: 'https://cloud.exemple.fr/remote.php/dav/files/sebc/QCMCam' })
  })

  it('refuse une adresse non https', () => {
    expect(parsePersonalUrl('http://cloud.exemple.fr/dav/')).toBeNull()
  })

  it('refuse une chaîne qui n’est pas une URL', () => {
    expect(parsePersonalUrl('mon nuage')).toBeNull()
  })
})

describe('withPassword', () => {
  it('complète un accès par compte avec identifiant et mot de passe', () => {
    const stocke = { mode: 'account', baseUrl: 'https://c.fr/dav', username: 'sebc' } as const
    expect(withPassword(stocke, 'motdepasse'))
      .toEqual({ mode: 'account', baseUrl: 'https://c.fr/dav', username: 'sebc', password: 'motdepasse' })
  })
})

describe('remakePersonalConfig', () => {
  it('remonte une configuration ancienne en mode partage', () => {
    const config = remakePersonalConfig({ shareUrl: 'https://n.apps.education.fr/s/AbCd', instance: 'n.apps.education.fr', token: 'AbCd' })
    expect(config).toEqual({
      url: 'https://n.apps.education.fr/s/AbCd',
      access: { mode: 'share', instance: 'n.apps.education.fr', token: 'AbCd' }
    })
  })

  it('renvoie null sur une configuration illisible', () => {
    expect(remakePersonalConfig({})).toBeNull()
  })
})
```

- [ ] **Étape 2 : lancer les tests pour les voir échouer**

Commande : `npm test`
Attendu : ÉCHEC, `Failed to resolve import "./personalStorage"`.

- [ ] **Étape 3 : renommer et implémenter**

```bash
git mv src/lib/ts/services/nextcloudUserStorage.ts src/lib/ts/services/personalStorage.ts
```

```ts
// Accès tel qu'il est persisté : sans le mot de passe, qui suit sa propre
// règle de stockage (session ou local selon « Retenir sur cet appareil »).
export type StoredAccess =
  | { mode: 'share', instance: string, token: string }
  | { mode: 'account', baseUrl: string, username?: string }

export interface PersonalStorageConfig {
  url: string
  access: StoredAccess
}

// Le mode se déduit de l'URL : un lien de partage porte /s/<jeton>, tout le
// reste est compris comme une racine WebDAV de compte. https est imposé — le
// mot de passe d'application ne doit jamais partir en clair.
export function parsePersonalUrl (url: string): StoredAccess | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch (e) {
    return null
  }
  if (parsed.protocol !== 'https:') return null
  const partage = parsed.pathname.match(/\/s\/([A-Za-z0-9]+)/)
  if (partage !== null) return { mode: 'share', instance: parsed.hostname, token: partage[1] }
  return { mode: 'account', baseUrl: (parsed.origin + parsed.pathname).replace(/\/+$/, '') }
}

export function withPassword (stored: StoredAccess, password: string): WebdavAccess {
  if (stored.mode === 'share') return { mode: 'share', instance: stored.instance, token: stored.token, password }
  return { mode: 'account', baseUrl: stored.baseUrl, username: stored.username ?? '', password }
}

// Une configuration enregistrée avant l'ouverture multi-fournisseurs a la forme
// { shareUrl, instance, token } : elle est remontée en mode partage, sans que
// l'utilisateur ait à reconfigurer quoi que ce soit ni à ressaisir son mot de
// passe (dont la clé de stockage ne change pas).
export function remakePersonalConfig (raw: unknown): PersonalStorageConfig | null {
  if (raw === null || typeof raw !== 'object') return null
  const brut = raw as { url?: unknown, access?: unknown, shareUrl?: unknown, instance?: unknown, token?: unknown }
  if (typeof brut.url === 'string' && brut.access !== null && typeof brut.access === 'object') {
    return { url: brut.url, access: brut.access as StoredAccess }
  }
  if (typeof brut.shareUrl !== 'string' || typeof brut.instance !== 'string' || typeof brut.token !== 'string') return null
  return { url: brut.shareUrl, access: { mode: 'share', instance: brut.instance, token: brut.token } }
}
```

`loadPersonalStorage()` applique `remakePersonalConfig`. `savePersonalStorage()`
prend `(url: string, username?: string)` et utilise `parsePersonalUrl`, en
levant `new Error(t('library.error.invalidShareLink'))` sur `null`. Toutes les
autres fonctions exportées (`testConnection`, `sendQcmToPersonalStorage`,
`fetchBackupPresence`, `sendGroupsBackup`, `fetchGroupsBackup`,
`sendSessionsBackup`, `restoreSessionsBackup`, `listFolderCached`) changent leur
premier paramètre de `NextcloudShare` en `WebdavAccess` — **aucune autre
modification de logique**.

- [ ] **Étape 4 : lancer les tests**

Commande : `npm test`
Attendu : 30 tests passent (23 + 7).

- [ ] **Étape 5 : mettre à jour les importateurs**

`Library.svelte`, `LibraryBrowser.svelte`, `QCMSelectionCard.svelte`,
`QCMSelectionLine.svelte` et `QCMSelection.svelte` importent depuis
`personalStorage`. Vérifier :

```bash
grep -rn "nextcloudUserStorage" src && echo "IMPORTS RESTANTS" || echo "OK"
```

- [ ] **Étape 6 : vérifier le typage**

Commande : `npm run check`
Attendu : 0 erreur.

- [ ] **Étape 7 : commit**

```bash
git add -A src
git commit -m "refactor: stockage personnel typé WebdavAccess, deux modes d'accès"
```

---

### Tâche 11 : Formulaire de connexion à deux visages

**Fichiers :**
- Modifier : `src/components/library/Library.svelte`
- Modifier : `src/lib/ts/locales/library/{fr,en,es,de,it}.ts`

**Interfaces :**
- Consomme : `parsePersonalUrl`, `savePersonalStorage`, `testConnection`,
  `withPassword` de `personalStorage`.
- Produit : le parcours de configuration complet, aucun nouvel export.

- [ ] **Étape 1 : ajouter les clés i18n dans les cinq langues**

```ts
// fr.ts
'library.personal.username': 'Identifiant',
'library.personal.appPasswordWarning': "Utilisez un mot de passe d'application, jamais le mot de passe principal de votre compte : il peut être révoqué à tout moment sans changer vos autres accès.",
'library.personal.accountUrlHint': 'Adresse WebDAV de votre hébergeur, de préférence celle d’un sous-dossier dédié à QCMCam.',
// en.ts
'library.personal.username': 'Username',
'library.personal.appPasswordWarning': 'Use an app password, never your account’s main password: it can be revoked at any time without affecting your other access.',
'library.personal.accountUrlHint': 'Your provider’s WebDAV address, preferably a subfolder dedicated to QCMCam.',
// es.ts
'library.personal.username': 'Identificador',
'library.personal.appPasswordWarning': 'Utilice una contraseña de aplicación, nunca la contraseña principal de su cuenta: puede revocarse en cualquier momento sin afectar a sus otros accesos.',
'library.personal.accountUrlHint': 'Dirección WebDAV de su proveedor, preferiblemente una subcarpeta dedicada a QCMCam.',
// de.ts
'library.personal.username': 'Benutzername',
'library.personal.appPasswordWarning': 'Verwenden Sie ein App-Passwort, niemals das Hauptpasswort Ihres Kontos: Es kann jederzeit widerrufen werden, ohne Ihre anderen Zugänge zu ändern.',
'library.personal.accountUrlHint': 'WebDAV-Adresse Ihres Anbieters, am besten ein eigener Unterordner für QCMCam.',
// it.ts
'library.personal.username': 'Nome utente',
'library.personal.appPasswordWarning': "Usa una password per applicazioni, mai la password principale del tuo account: può essere revocata in qualsiasi momento senza modificare gli altri accessi.",
'library.personal.accountUrlHint': 'Indirizzo WebDAV del tuo fornitore, preferibilmente una sottocartella dedicata a QCMCam.',
```

- [ ] **Étape 2 : afficher les champs selon le mode détecté**

Dans `Library.svelte`, le mode se recalcule à chaque frappe dans le champ URL :

```svelte
<script lang="ts">
  // Le mode se déduit de l'adresse saisie : un lien de partage n'a besoin que
  // du mot de passe du partage, une racine WebDAV réclame en plus un
  // identifiant. Recalculé en direct pour que les champs apparaissent pendant
  // la saisie plutôt qu'après validation.
  $: personalMode = parsePersonalUrl(personalUrlInput.trim())?.mode ?? null
</script>

{#if personalMode === 'account'}
  <div class="field">
    <label class="label" for="personal-username">{t('library.personal.username')}</label>
    <input id="personal-username" class="input" type="text" autocomplete="username" bind:value={personalUsernameInput} />
  </div>
  <p class="help">{t('library.personal.accountUrlHint')}</p>
{/if}
{#if personalMode !== null}
  <p class="help is-warning">{t('library.personal.appPasswordWarning')}</p>
{/if}
```

`onConnectPersonalStorage()` passe `personalUsernameInput` à
`savePersonalStorage()` et construit l'accès de test avec
`withPassword(config.access, personalPasswordInput)`.

- [ ] **Étape 3 : vérifier**

Commandes : `npm test`, `npm run check`
Attendu : 30 tests, 0 erreur.

- [ ] **Étape 4 : test manuel complet**

Sur un compte Nextcloud de test avec mot de passe d'application, adresse
pointant un sous-dossier : connecter, envoyer un QCM depuis la vue des QCM,
créer un dossier de section à l'envoi, supprimer un fichier depuis le
navigateur de bibliothèque, sauvegarder puis restaurer groupes et sessions.
Vérifier ensuite qu'un espace personnel configuré **avant** ce lot fonctionne
toujours sans reconfiguration ni ressaisie de mot de passe.

- [ ] **Étape 5 : commit**

```bash
git add src/components/library/Library.svelte src/lib/ts/locales/library
git commit -m "feat: stockage personnel sur tout serveur WebDAV, par compte ou par partage"
```

---

## Phase D — GitHub et GitLab

### Tâche 12 : Analyse des URL de dépôt

**Fichiers :**
- Créer : `src/lib/ts/services/library/git.ts`
- Créer : `src/lib/ts/services/library/git.test.ts`

**Interfaces :**
- Consomme : `LibrarySource` de `./types`.
- Produit : `parseGitUrl(url)`, `decodeBase64Utf8(b64)`.

- [ ] **Étape 1 : écrire les tests**

```ts
// src/lib/ts/services/library/git.test.ts
import { describe, it, expect } from 'vitest'
import { parseGitUrl, decodeBase64Utf8 } from './git'

describe('parseGitUrl', () => {
  it('reconnaît un dépôt GitHub sans branche', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: '', basePath: '' })
  })

  it('reconnaît un dossier GitHub avec branche', () => {
    expect(parseGitUrl('https://github.com/sebc/qcm/tree/main/quatrieme'))
      .toEqual({ provider: 'github', host: 'github.com', repo: 'sebc/qcm', ref: 'main', basePath: 'quatrieme' })
  })

  it('reconnaît un dossier GitLab, y compris sur une forge tierce', () => {
    expect(parseGitUrl('https://forge.apps.education.fr/sebc/qcm/-/tree/main/quatrieme'))
      .toEqual({ provider: 'gitlab', host: 'forge.apps.education.fr', repo: 'sebc/qcm', ref: 'main', basePath: 'quatrieme' })
  })

  it('reconnaît un sous-groupe GitLab', () => {
    expect(parseGitUrl('https://gitlab.com/groupe/sous/projet/-/tree/main')?.repo).toBe('groupe/sous/projet')
  })

  it('renvoie null sur une URL WebDAV', () => {
    expect(parseGitUrl('https://cloud.exemple.fr/s/AbCd')).toBeNull()
  })

  it('renvoie null sur un hôte inconnu sans marqueur GitLab', () => {
    expect(parseGitUrl('https://exemple.fr/sebc/qcm')).toBeNull()
  })
})

describe('decodeBase64Utf8', () => {
  it('restitue les accents', () => {
    // « Élève » encodé en UTF-8 puis en base64
    expect(decodeBase64Utf8('w4lsw6h2ZQ==')).toBe('Élève')
  })

  it('ignore les retours à la ligne insérés par l’API GitHub', () => {
    expect(decodeBase64Utf8('w4ls\nw6h2ZQ==')).toBe('Élève')
  })
})
```

- [ ] **Étape 2 : lancer les tests pour les voir échouer**

Commande : `npm test`
Attendu : ÉCHEC, `Failed to resolve import "./git"`.

- [ ] **Étape 3 : implémenter**

```ts
// src/lib/ts/services/library/git.ts
import type { LibrarySource } from './types'

// GitHub : /owner/repo[/tree/<ref>/<chemin>]
// GitLab : /groupe[/sous-groupe…]/projet/-/tree/<ref>[/<chemin>] — le segment
// « /-/ » est le seul marqueur fiable, un hôte GitLab pouvant être n'importe
// quelle forge auto-hébergée (dont forge.apps.education.fr).
export function parseGitUrl (url: string): LibrarySource | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch (e) {
    return null
  }
  const chemin = parsed.pathname.replace(/^\/+/, '').replace(/\/+$/, '')
  if (chemin === '') return null

  if (parsed.hostname === 'github.com' || parsed.hostname === 'www.github.com') {
    const segments = chemin.split('/')
    if (segments.length < 2) return null
    const repo = segments.slice(0, 2).join('/')
    if (segments[2] !== 'tree') return { provider: 'github', host: 'github.com', repo, ref: '', basePath: '' }
    return {
      provider: 'github',
      host: 'github.com',
      repo,
      ref: segments[3] ?? '',
      basePath: segments.slice(4).join('/')
    }
  }

  const separateur = chemin.indexOf('/-/tree/')
  if (separateur === -1) return null
  const repo = chemin.slice(0, separateur)
  const reste = chemin.slice(separateur + '/-/tree/'.length).split('/')
  if (repo === '' || reste[0] === undefined || reste[0] === '') return null
  return {
    provider: 'gitlab',
    host: parsed.hostname,
    repo,
    ref: reste[0],
    basePath: reste.slice(1).join('/')
  }
}

// L'API GitHub renvoie le contenu des fichiers en base64. atob() produit une
// chaîne d'unités de code latin-1 : la relire telle quelle détruit tout
// caractère non ASCII, et les QCM sont en français. Il faut donc repasser par
// les octets avant de décoder en UTF-8.
export function decodeBase64Utf8 (b64: string): string {
  const binaire = atob(b64.replace(/\s/g, ''))
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8').decode(octets)
}
```

- [ ] **Étape 4 : lancer les tests**

Commande : `npm test`
Attendu : 38 tests passent (30 + 8).

- [ ] **Étape 5 : commit**

```bash
git add src/lib/ts/services/library/git.ts src/lib/ts/services/library/git.test.ts
git commit -m "feat: analyse des adresses de dépôts GitHub et GitLab"
```

---

### Tâche 13 : Fournisseurs GitHub et GitLab

**Fichiers :**
- Modifier : `src/lib/ts/services/library/git.ts`
- Modifier : `src/lib/ts/services/library/git.test.ts`
- Modifier : `src/lib/ts/services/library/registry.ts`
- Modifier : `src/lib/ts/locales/library/{fr,en,es,de,it}.ts`

**Interfaces :**
- Consomme : `parseGitUrl`, `decodeBase64Utf8`, `LibraryEntry`, `LibraryError`.
- Produit : `entriesFromGithubContents(json)`, `entriesFromGitlabTree(json, basePath)`,
  `githubProvider`, `gitlabProvider`, ajoutés en tête de `PROVIDERS`.

- [ ] **Étape 1 : écrire les tests de conversion**

```ts
// à ajouter dans src/lib/ts/services/library/git.test.ts
import { entriesFromGithubContents, entriesFromGitlabTree } from './git'

describe('entriesFromGithubContents', () => {
  it('convertit fichiers et dossiers', () => {
    const reponse = [
      { name: 'quatrieme', path: 'qcm/quatrieme', type: 'dir', size: 0 },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', type: 'file', size: 421 }
    ]
    expect(entriesFromGithubContents(reponse)).toEqual([
      { name: 'quatrieme', path: 'qcm/quatrieme', isFolder: true, size: 0, lastModified: '' },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', isFolder: false, size: 421, lastModified: '' }
    ])
  })

  it('renvoie une liste vide si la réponse n’est pas un tableau', () => {
    expect(entriesFromGithubContents({ message: 'Not Found' })).toEqual([])
  })
})

describe('entriesFromGitlabTree', () => {
  it('convertit fichiers et dossiers', () => {
    const reponse = [
      { name: 'quatrieme', path: 'qcm/quatrieme', type: 'tree' },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', type: 'blob' }
    ]
    expect(entriesFromGitlabTree(reponse)).toEqual([
      { name: 'quatrieme', path: 'qcm/quatrieme', isFolder: true, size: 0, lastModified: '' },
      { name: 'vecteurs.md', path: 'qcm/vecteurs.md', isFolder: false, size: 0, lastModified: '' }
    ])
  })
})
```

- [ ] **Étape 2 : lancer les tests pour les voir échouer**

Commande : `npm test`
Attendu : ÉCHEC, `entriesFromGithubContents is not a function`.

- [ ] **Étape 3 : implémenter les conversions et les fournisseurs**

```ts
// L'API GitLab ne renseigne ni taille ni date dans l'arborescence, et l'API
// GitHub ne donne pas de date : les deux champs restent vides plutôt que
// d'inventer une valeur. L'interface les affiche déjà comme facultatifs.
export function entriesFromGithubContents (json: unknown): LibraryEntry[] {
  if (!Array.isArray(json)) return []
  return json.map((brut: { name?: unknown, path?: unknown, type?: unknown, size?: unknown }) => ({
    name: typeof brut.name === 'string' ? brut.name : '',
    path: typeof brut.path === 'string' ? brut.path : '',
    isFolder: brut.type === 'dir',
    size: typeof brut.size === 'number' ? brut.size : 0,
    lastModified: ''
  }))
}

export function entriesFromGitlabTree (json: unknown): LibraryEntry[] {
  if (!Array.isArray(json)) return []
  return json.map((brut: { name?: unknown, path?: unknown, type?: unknown }) => ({
    name: typeof brut.name === 'string' ? brut.name : '',
    path: typeof brut.path === 'string' ? brut.path : '',
    isFolder: brut.type === 'tree',
    size: 0,
    lastModified: ''
  }))
}

// (git.ts importe désormais LibraryError et LibraryEntry de './types', et t de '../i18n')
async function fetchGit (url: string): Promise<Response> {
  let reponse: Response
  try {
    reponse = await fetch(url, { headers: { Accept: 'application/json' } })
  } catch (e) {
    throw new LibraryError('network', t('library.error.network'))
  }
  if (reponse.status === 404) throw new LibraryError('not-found', t('library.error.repoNotFound'))
  // Quota épuisé : GitHub répond 403 avec un compteur à zéro, GitLab 429.
  // Message dédié, sinon l'utilisateur croit à une panne réseau et réessaie
  // en boucle, ce qui ne fait qu'entretenir le blocage.
  if (reponse.status === 429 || (reponse.status === 403 && reponse.headers.get('x-ratelimit-remaining') === '0')) {
    throw new LibraryError('rate-limited', t('library.error.rateLimited'))
  }
  if (!reponse.ok) throw new LibraryError('network', t('library.error.network'))
  return reponse
}
```

Puis les deux fournisseurs :

```ts
// Chemin réellement interrogé : le dossier racine choisi à l'ajout de la
// bibliothèque, suivi du chemin de navigation courant.
function cheminComplet (basePath: string, path: string): string {
  return [basePath, path].filter((segment) => segment !== '').join('/')
}

export const githubProvider: LibraryProvider = {
  id: 'github',
  parse: (url) => { const source = parseGitUrl(url); return source?.provider === 'github' ? source : null },
  defaultName: (source) => source.provider === 'github' ? source.repo : '',
  async list (source, path) {
    if (source.provider !== 'github') return []
    const chemin = cheminComplet(source.basePath, path)
    // ref vide = dépôt ajouté sans branche explicite : l'API prend alors la
    // branche par défaut. La tâche 14 la résout une fois pour toutes à l'ajout.
    const parametre = source.ref === '' ? '' : `?ref=${encodeURIComponent(source.ref)}`
    const reponse = await fetchGit(`https://api.github.com/repos/${source.repo}/contents/${chemin}${parametre}`)
    const json: unknown = await reponse.json()
    // L'API plafonne un dossier à 1000 entrées : au-delà elle tronque en
    // silence, d'où le message explicite plutôt qu'une liste incomplète.
    if (Array.isArray(json) && json.length >= 1000) {
      throw new LibraryError('network', t('library.error.folderTooLarge'))
    }
    return entriesFromGithubContents(json)
  },
  async get (source, path) {
    if (source.provider !== 'github') return ''
    const parametre = source.ref === '' ? '' : `?ref=${encodeURIComponent(source.ref)}`
    const reponse = await fetchGit(`https://api.github.com/repos/${source.repo}/contents/${path}${parametre}`)
    const json = await reponse.json() as { content?: string, download_url?: string }
    // Au-delà de 1 Mo, GitHub renvoie un `content` vide : il faut repasser par
    // raw.githubusercontent.com, dont le CORS est également permissif.
    if (typeof json.content === 'string' && json.content !== '') return decodeBase64Utf8(json.content)
    if (typeof json.download_url === 'string') return await (await fetchGit(json.download_url)).text()
    throw new LibraryError('not-found', t('library.error.fileNotFound'))
  }
}

export const gitlabProvider: LibraryProvider = {
  id: 'gitlab',
  parse: (url) => { const source = parseGitUrl(url); return source?.provider === 'gitlab' ? source : null },
  defaultName: (source) => source.provider === 'gitlab' ? source.repo : '',
  async list (source, path) {
    if (source.provider !== 'gitlab') return []
    const projet = encodeURIComponent(source.repo)
    const chemin = encodeURIComponent(cheminComplet(source.basePath, path))
    const reponse = await fetchGit(`https://${source.host}/api/v4/projects/${projet}/repository/tree?path=${chemin}&ref=${encodeURIComponent(source.ref)}&per_page=100`)
    return entriesFromGitlabTree(await reponse.json())
  },
  async get (source, path) {
    if (source.provider !== 'gitlab') return ''
    const projet = encodeURIComponent(source.repo)
    const fichier = encodeURIComponent(path)
    const reponse = await fetchGit(`https://${source.host}/api/v4/projects/${projet}/repository/files/${fichier}/raw?ref=${encodeURIComponent(source.ref)}`)
    return await reponse.text()
  }
}
```

- [ ] **Étape 4 : ajouter les clés i18n dans les cinq langues**

```ts
// fr.ts
'library.error.rateLimited': 'Trop de requêtes vers cet hébergeur. Réessayez dans quelques minutes.',
'library.error.repoNotFound': 'Dépôt ou dossier introuvable. Vérifiez que le dépôt est public.',
'library.error.folderTooLarge': 'Ce dossier contient trop de fichiers pour être affiché en entier. Rangez les QCM en sous-dossiers.',
// en.ts
'library.error.rateLimited': 'Too many requests to this host. Try again in a few minutes.',
'library.error.repoNotFound': 'Repository or folder not found. Check that the repository is public.',
'library.error.folderTooLarge': 'This folder holds too many files to be listed in full. Split the QCMs into subfolders.',
// es.ts
'library.error.rateLimited': 'Demasiadas solicitudes a este servidor. Inténtelo de nuevo en unos minutos.',
'library.error.repoNotFound': 'Repositorio o carpeta no encontrados. Compruebe que el repositorio sea público.',
'library.error.folderTooLarge': 'Esta carpeta contiene demasiados archivos para mostrarse completa. Organice los QCM en subcarpetas.',
// de.ts
'library.error.rateLimited': 'Zu viele Anfragen an diesen Anbieter. Versuchen Sie es in einigen Minuten erneut.',
'library.error.repoNotFound': 'Repository oder Ordner nicht gefunden. Prüfen Sie, ob das Repository öffentlich ist.',
'library.error.folderTooLarge': 'Dieser Ordner enthält zu viele Dateien für eine vollständige Anzeige. Ordnen Sie die QCM in Unterordner.',
// it.ts
'library.error.rateLimited': 'Troppe richieste verso questo host. Riprova tra qualche minuto.',
'library.error.repoNotFound': 'Repository o cartella non trovati. Verifica che il repository sia pubblico.',
'library.error.folderTooLarge': 'Questa cartella contiene troppi file per essere mostrata per intero. Organizza i QCM in sottocartelle.',
```

- [ ] **Étape 5 : enregistrer les fournisseurs**

Dans `registry.ts` :

```ts
import { githubProvider, gitlabProvider } from './git'

const PROVIDERS: LibraryProvider[] = [githubProvider, gitlabProvider, nextcloudProvider, webdavProvider]
```

- [ ] **Étape 6 : lancer les tests**

Commande : `npm test`
Attendu : 41 tests passent (38 + 3).

- [ ] **Étape 7 : commit**

```bash
git add src/lib/ts/services/library src/lib/ts/locales/library
git commit -m "feat: bibliothèques hébergées sur GitHub et GitLab"
```

---

### Tâche 14 : Intégration et vérification de bout en bout

**Fichiers :**
- Modifier : `src/lib/ts/services/libraries.ts` (`addLibraryByLink`)
- Modifier : `CLAUDE.md`
- Modifier : `docs/specs/nextcloud-library.md`

**Interfaces :**
- Consomme : tout ce qui précède.
- Produit : la fonctionnalité livrée et documentée.

- [ ] **Étape 1 : résoudre la branche par défaut à l'ajout**

Une URL GitHub sans `/tree/` donne `ref: ''`. Dans `addLibraryByLink()`, si la
source est `github` avec `ref` vide, appeler
`https://api.github.com/repos/{repo}` une seule fois et stocker
`json.default_branch` dans la source. Ainsi la bibliothèque ne dépend pas d'un
renommage ultérieur de la branche par défaut, et la navigation ne redemande pas
cette information à chaque dossier.

- [ ] **Étape 2 : vérifier l'ensemble**

Commandes : `npm test`, `npm run check`, puis `npx eslint` sur les seuls
fichiers modifiés par cette tâche (cf. tâche 6 : ne jamais linter `src` entier).
Attendu : 41 tests, 0 erreur de type, aucune nouvelle erreur eslint.

- [ ] **Étape 3 : parcours manuel complet**

1. Ajouter une bibliothèque par l'URL d'un dépôt GitHub public contenant des
   QCM aux quatre formats : parcourir, prévisualiser, importer.
2. Importer un QCM dont le texte contient des accents, et vérifier qu'ils
   s'affichent correctement — c'est le piège du décodage base64.
3. Même chose depuis un projet public de `forge.apps.education.fr`.
4. Ajouter une bibliothèque WebDAV tierce autorisée, et vérifier le message
   d'invitation à demander l'ajout sur un hébergeur non listé.
5. Vérifier qu'une bibliothèque préconfigurée et un espace personnel
   configurés avant ces travaux fonctionnent sans reconfiguration.

- [ ] **Étape 4 : mettre à jour la documentation**

Dans `CLAUDE.md`, remplacer la ligne « **Nextcloud :** Import distant WebDAV via
`proxy/nextcloud.php` » par une description des trois familles de fournisseurs,
en mentionnant `src/lib/ts/services/library/` et le fichier
`proxy/webdavhosts.php` non versionné. Ajouter `npm test` à la section
« Cmds ». Dans `docs/specs/nextcloud-library.md`, ajouter un renvoi vers la
spec de conception.

- [ ] **Étape 5 : commit**

```bash
git add -A
git commit -m "docs: documente les bibliothèques multi-fournisseurs"
```

---

## Vérification finale

- [ ] `npm test` — 41 tests passent
- [ ] `npm run check` — 0 erreur
- [ ] `npx eslint` sur les fichiers ajoutés ou modifiés par le chantier — aucune erreur
- [ ] `npm run build` — build réussi, `dist/` produit ses quatre entrées
- [ ] Aucune occurrence de `nextcloudClient`, `nextcloudLibraries` ou
      `nextcloudUserStorage` : `grep -rn "nextcloudClient\|nextcloudLibraries\|nextcloudUserStorage" src`
- [ ] Le bundle élève n'embarque pas Dexie :
      `grep -rn "storage" src/lib/ts/services/library/` ne renvoie rien
- [ ] Tous les critères de succès de la spec sont vérifiés à la main
