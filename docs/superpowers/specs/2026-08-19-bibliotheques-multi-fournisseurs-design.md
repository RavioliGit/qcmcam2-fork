# Bibliothèques de QCM multi-fournisseurs

Date : 2026-08-19
État : conception validée, implémentation à planifier

## Objectif

Aujourd'hui une bibliothèque de QCM est forcément un partage public Nextcloud
d'une instance `*.apps.education.fr`. Cette spec ouvre la notion de
bibliothèque à d'autres hébergeurs, en **lecture seule** : parcourir un dépôt
distant et importer des QCM.

Fournisseurs retenus :

* **WebDAV générique** — n'importe quelle instance Nextcloud/ownCloud, pas
  seulement Apps Éducation.
* **GitHub et GitLab** — dépôts publics, QCM versionnés. La forge
  `forge.apps.education.fr` étant un GitLab, elle est couverte par le même code.

## Décisions cadrantes

| Sujet | Décision |
|---|---|
| Usage | Lecture seule. L'écriture reste le stockage personnel Nextcloud existant. |
| Secrets serveur | Hébergement PHP mutualisé (patron `turnconfig.php`), si un jour nécessaire. |
| Anti-SSRF | Liste blanche d'hôtes, complétée à la main dans un fichier hors dépôt. |
| Ajout d'une bibliothèque | Un seul champ URL, fournisseur détecté automatiquement. |
| Tests | Vitest sur les modules purs uniquement. |
| Dropbox | **Hors périmètre** — voir « Écartés ». |

## Écartés

**Dropbox.** Lister un dossier partagé passe par `sharing/list_shared_link_files`,
dans un namespace qui exige un token utilisateur ; aucun mode « app auth »
documenté. Le supporter imposerait un compte Dropbox lié à QCMCam dont le
refresh token vivrait dans le proxy — trop de maintenance pour un fournisseur.
Seul l'accès à un fichier unique (`?dl=1` via `dl.dropboxusercontent.com`) est
anonyme, ce qui ne permet aucune navigation.

**Google Drive.** OAuth obligatoire et vérification d'application Google pour
l'accès complet aux fichiers.

**Écriture chez les nouveaux fournisseurs.** Aucun besoin exprimé : publier une
bibliothèque se fait avec les outils natifs de l'hébergeur (client Nextcloud,
`git push`).

## Architecture

### Modèle de données

```ts
export type LibrarySource =
  | { provider: 'nextcloud' | 'webdav', instance: string, token: string }
  | { provider: 'github' | 'gitlab', host: string, repo: string, ref: string, basePath: string }

export interface Library {
  id: string          // dérivé de la source, stable
  name: string
  source: LibrarySource
  builtin: boolean
}
```

`sourceId(source)` :

* `nextcloud`/`webdav` → le token, **à l'identique de l'`id` actuel**. Les
  surcharges de nom (`QCMCamNextcloudLibraryNames`) et les masquages de
  bibliothèques préconfigurées (`QCMCamNextcloudHiddenLibraries`) restent donc
  valides sans migration.
* `github`/`gitlab` → `` `${provider}:${host}/${repo}@${ref}/${basePath}` ``.

Migration : une entrée stockée sans champ `provider` est un ancien
enregistrement Nextcloud et est remontée comme tel à la lecture. La réécriture
au nouveau format se fait au premier ajout ou retrait de bibliothèque. Pas de
numéro de version de schéma : l'ancienne forme est reconnaissable sans
ambiguïté.

### Contrainte de bundle

`eleve.html` est une entrée Vite séparée et `EleveApp.svelte` importe
`getFile`, `validateQcmContent` et `isAllowedInstance`. Le module providers doit
donc rester **sans dépendance à `storage.ts`**, comme l'est déjà
`nextcloudClient.ts`. La persistance de la liste des bibliothèques (Dexie) reste
isolée dans `libraries.ts`.

Conséquence heureuse : un lien élève vers un QCM hébergé sur GitHub devient
possible plus tard sans nouveau découpage.

### Interface

```ts
export interface LibraryEntry {
  name: string
  path: string
  isFolder: boolean
  size: number
  lastModified: string
}

export interface LibraryProvider {
  readonly id: LibrarySource['provider']
  parse: (url: string) => LibrarySource | null   // null = « pas mon format »
  defaultName: (source: LibrarySource) => string
  list: (source: LibrarySource, path: string) => Promise<LibraryEntry[]>
  get: (source: LibrarySource, path: string) => Promise<string>
}
```

`LibraryEntry` est l'actuel `NextcloudEntry` renommé. `NextcloudError` devient
`LibraryError`, avec les `kind` existants (`not-found`, `invalid-format`,
`network`, `forbidden`, `unauthorized`) plus `rate-limited`.

**L'écriture ne fait pas partie de l'interface.** `putFile`, `deleteFile` et
`ensureFolder` restent dans le module WebDAV et continuent de servir
`nextcloudUserStorage.ts`. Aucun provider n'expose donc de méthode qui lèverait
« non supporté », et `LibraryBrowser.svelte` conserve son prop `writable` : il
n'appelle l'écriture que pour le dossier personnel, qui est Nextcloud par
construction.

### Arborescence

```text
src/lib/ts/services/library/
  types.ts            LibraryEntry, LibrarySource, LibraryError
  registry.ts         PROVIDERS, detectSource(), providerFor(), libraryCacheKey()
  webdavProvider.ts   nextcloud + webdav (transport actuel)
  gitProvider.ts      github + gitlab (deux configurations d'un même code)
  qcmContent.ts       validateQcmContent + types Raw* (déplacés tels quels)

src/lib/ts/services/
  libraries.ts        ex-nextcloudLibraries.ts : persistance Dexie de la liste
```

`nextcloudClient.ts` devient un ré-export mince. Dix fichiers l'importent, dont
trois hors du dossier `library/` : les imports existants continuent de
fonctionner et sont migrés au fil de l'eau, sans big-bang.

`nextcloudLibraries.ts` est renommé `libraries.ts` (persistance de la liste,
inchangée pour l'essentiel).

## Détection d'URL

`detectSource(url)` essaie chaque `parse()` dans l'ordre github → gitlab →
nextcloud → webdav ; le premier résultat non `null` gagne.

| URL collée | Source produite |
|---|---|
| `github.com/user/repo` | branche par défaut résolue une fois via `GET /repos/{o}/{r}`, puis figée dans la `Library` |
| `github.com/user/repo/tree/main/qcm` | `ref: 'main'`, `basePath: 'qcm'` |
| `gitlab.com/grp/projet/-/tree/main/qcm` | idem, tout hôte GitLab (dont `forge.apps.education.fr`) |
| `mon-cloud.fr/s/AbCd123` | `nextcloud` si l'hôte correspond au motif Apps Éducation, `webdav` sinon |

L'interface d'ajout de `Library.svelte` ne change pas : un champ URL, un champ
nom facultatif. `addLibraryByLink()` appelle `detectSource()` au lieu de
`parseShareLink()`, et le nom proposé par défaut vient de `defaultName()`
(`user/repo` pour git, l'hôte pour WebDAV comme aujourd'hui).

## Fournisseurs

### WebDAV / Nextcloud

Transport actuel réutilisé intégralement, via `proxy/nextcloud.php`.

Un changement : `isAllowedInstance()` disparaît côté client. Le code actuel
maintient à la main deux listes blanches synchronisées, ce que le commentaire de
`nextcloudClient.ts` signale déjà comme fragile ; avec des hôtes ajoutés à la
demande, la duplication devient ingérable. La requête est donc tentée
directement, et le proxy répond `403 {"code": "instance-not-allowed"}`, que
l'interface traduit en « cette instance n'est pas encore autorisée, demandez son
ajout ». Une seule source de vérité, celle qui compte pour la sécurité.

`EleveApp.svelte` importe aujourd'hui `isAllowedInstance` pour refuser un lien
élève avant même de le charger : cet appel disparaît, le refus vient désormais
de la réponse du proxy. Le lecteur élève doit donc savoir afficher le message
`library.error.instanceNotAllowedAsk` au retour d'un `LibraryError` de kind
`forbidden`.

### GitHub / GitLab

Appels directs depuis le navigateur, **sans proxy** : `api.github.com` renvoie
`Access-Control-Allow-Origin: *`, et GitLab v4 autorise le cross-origin sans
credentials.

* Lister — GitHub : `GET /repos/{o}/{r}/contents/{path}?ref=`.
  GitLab : `GET /api/v4/projects/{id encodé}/repository/tree?path=&ref=&per_page=100`.
* Lire — GitHub renvoie le contenu en base64 dans la réponse `contents` ; au-delà
  de 1 Mo, passer par `raw.githubusercontent.com` (CORS `*`).
  GitLab : `/repository/files/{chemin encodé}/raw?ref=`.
* **Décodage base64** : décoder en octets puis `TextDecoder('utf-8')`. `atob()`
  seul détruit les accents, et les QCM sont en français.
* **Quotas** : 60 requêtes/heure par IP sur GitHub, 60/minute sur GitLab, en
  non authentifié. Le cache de 5 minutes amortit la navigation. Sur un `403`
  avec `x-ratelimit-remaining: 0`, afficher `library.error.rateLimited` plutôt
  qu'une erreur réseau générique.
* Un dossier GitHub est plafonné à 1000 entrées par l'API `contents` ; au-delà,
  afficher un message invitant à ranger les QCM en sous-dossiers.

Passer GitHub/GitLab par le proxy PHP est explicitement **refusé** : le quota de
60 requêtes/heure serait alors consommé par l'IP unique du mutualisé pour tous
les utilisateurs de QCMCam à la fois.

## Sécurité du proxy

Les garde-fous existants de `proxy/nextcloud.php` sont conservés : POST
uniquement, en-tête `X-Requested-With` obligatoire, contrôle d'origine, 2 Mo max
en entrée comme en sortie, timeout 10 s, `X-Content-Type-Options: nosniff`, et
`follow_location => 0` — qui ferme déjà le détour « hôte autorisé qui redirige
le proxy vers une adresse interne ».

Seul ajout, conforme à la décision « liste blanche + demande » :

```php
// proxy/webdavhosts.php — NON versionné, patron de proxy/turnconfig.php
return ['cloud.example.org', 'nuage.college-x.fr'];
```

* `ALLOWED_INSTANCE_PATTERN` (les `*.apps.education.fr`) reste le socle en dur.
* Le fichier ajoute des **noms d'hôte exacts**, jamais des motifs : un motif mal
  écrit rouvre le proxy à tout Internet.
* Fichier absent = comportement actuel à l'identique, donc rien à déployer pour
  que l'existant continue de fonctionner.
* Le refus gagne un `code` machine, pour que le client distingue « instance non
  autorisée » de « partage introuvable ».

`proxy/nextcloud.php` **n'est pas renommé** : son URL est en dur dans le bundle
déployé, y compris sur GitLab Pages qui vise `q2.qcmcam.net` en absolu. Le gain
serait cosmétique, le risque de casser un déploiement réel ne l'est pas.

## Cache et internationalisation

`nextcloudListCacheKey(share, path)` devient `libraryCacheKey(source, path)`,
bâtie sur `sourceId`. Même TTL de 5 minutes, même partage entre
`LibraryBrowser.svelte` et l'indicateur « déjà sauvegardé ».

Clés i18n existantes conservées. Ajouts, dans les 5 langues (voir
`docs/specs/i18n.md`) : `library.error.rateLimited`,
`library.error.instanceNotAllowedAsk`, `library.error.repoNotFound`,
`library.error.folderTooLarge`, et les libellés de fournisseur.

## Tests

Vitest ajouté en devDependency, sur les **modules purs uniquement** — aucun test
de composant Svelte, aucune CI à monter :

* `detectSource()` et chaque `parse()` : formes d'URL acceptées, refusées, et
  priorité entre fournisseurs.
* Parsing des réponses d'API GitHub et GitLab (fixtures JSON figées).
* Décodage base64 → UTF-8, avec accents.
* `validateQcmContent()` sur les quatre formats — actuellement non testé alors
  qu'il est partagé par la bibliothèque, la prévisualisation et le lecteur élève.

## Lots

1. **Refactor à comportement constant** — abstraction provider, Nextcloud
   devient le premier provider, Vitest et les tests de `validateQcmContent` /
   `detectSource`. Aucun changement visible pour l'utilisateur ; c'est le filet
   de sécurité des lots suivants.
2. **WebDAV générique** — quelques dizaines de lignes côté client, le fichier de
   configuration côté proxy, le nouveau message d'erreur. Le lot le plus
   rentable : toute instance Nextcloud/ownCloud s'ouvre.
3. **GitHub + GitLab** — indépendant du lot 2, aucune dépendance serveur.

## Critères de succès

* Une bibliothèque Nextcloud existante fonctionne à l'identique après le lot 1,
  y compris ses surcharges de nom et ses préconfigurées masquées.
* Coller l'URL d'un dossier partagé d'un Nextcloud tiers autorisé permet de le
  parcourir et d'en importer un QCM.
* Coller l'URL d'un dépôt GitHub ou GitLab public permet de le parcourir et d'en
  importer un QCM aux quatre formats reconnus.
* Un QCM contenant des accents s'importe correctement depuis GitHub.
* Quota GitHub épuisé, instance non autorisée et dépôt inexistant produisent
  trois messages distincts et compréhensibles.
* `npm run check` reste à 0 erreur.
