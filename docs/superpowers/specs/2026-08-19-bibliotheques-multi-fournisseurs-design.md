# Bibliothèques de QCM et stockage personnel multi-fournisseurs

Date : 2026-08-19
État : conception validée, implémentation à planifier

## Objectif

Aujourd'hui une bibliothèque de QCM est forcément un partage public Nextcloud
d'une instance `*.apps.education.fr`, et le stockage personnel de l'enseignant
l'est tout autant. Cette spec ouvre les deux à d'autres hébergeurs.

Fournisseurs retenus :

* **WebDAV** — n'importe quelle instance Nextcloud/ownCloud, et au-delà tout
  serveur WebDAV (kDrive, Infomaniak, Synology, Koofr…). En **lecture** comme
  bibliothèque, en **lecture/écriture** comme stockage personnel.
* **GitHub et GitLab** — dépôts publics, QCM versionnés, en lecture seule. La
  forge `forge.apps.education.fr` étant un GitLab, elle est couverte par le même
  code.

## Décisions cadrantes

| Sujet | Décision |
|---|---|
| Bibliothèques | Lecture seule, tous fournisseurs. |
| Stockage personnel | Lecture/écriture, WebDAV uniquement (voir « Stockage personnel »). |
| Secrets serveur | Hébergement PHP mutualisé (patron `turnconfig.php`), si un jour nécessaire. |
| Anti-SSRF | Liste blanche d'hôtes, complétée à la main dans un fichier hors dépôt. |
| Ajout d'une bibliothèque | Un seul champ URL, fournisseur détecté automatiquement. |
| Nombre d'espaces personnels | Un seul, comme aujourd'hui. |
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

**Écriture sur GitHub/GitLab.** Écrire supposerait un jeton d'accès personnel à
stocker et des commits à forger. Publier une bibliothèque git se fait avec les
outils natifs (`git push`), et le stockage personnel a déjà sa réponse en
WebDAV.

**Plusieurs espaces personnels.** Les sauvegardes de groupes et de sessions
(`groupes.json`, `sessions.json`) ainsi que l'indicateur « déjà sauvegardé »
supposent une cible unique. Rester à un espace évite d'avoir à trancher où ces
fichiers vivent.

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

L'authentification WebDAV est un type à part, car elle porte des secrets et ne
se stocke donc pas au même endroit que la source :

```ts
export type WebdavAccess =
  | { mode: 'share', instance: string, token: string, password?: string }
  | { mode: 'account', baseUrl: string, username: string, password: string }
```

Le mode `share` est l'existant : partage public Nextcloud/ownCloud, Basic
`token:password`, mot de passe absent pour une bibliothèque publique. Le mode
`account` vise tout serveur WebDAV : Basic `username:password` sur une URL de
base. Les **bibliothèques restent en mode `share`** (une bibliothèque est par
nature partagée) ; le mode `account` n'existe que pour le stockage personnel.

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
`ensureFolder` restent dans le module WebDAV, où ils prennent désormais un
`WebdavAccess` au lieu d'un `NextcloudShare`, et continuent de servir le
stockage personnel. Aucun provider git n'expose donc de méthode qui lèverait
« non supporté », et `LibraryBrowser.svelte` conserve son prop `writable` : il
n'appelle l'écriture que pour le dossier personnel, qui est WebDAV par
construction.

`LibraryBrowser.svelte` reçoit en conséquence `library: Library` plus
`access?: WebdavAccess` (au lieu de l'actuel `password?: string`), non défini
pour une bibliothèque publique.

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
  personalStorage.ts  ex-nextcloudUserStorage.ts : espace perso, WebdavAccess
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

## Stockage personnel

Le stockage personnel passe de « un partage Nextcloud Apps Éducation » à « un
dossier sur n'importe quel serveur WebDAV », toujours **un seul espace actif**.
Deux modes de connexion, choisis d'après l'URL collée :

**Mode partage** — l'URL contient `/s/<token>` : parcours actuel intact, un champ
mot de passe (celui du partage). Fonctionne sur toute instance
Nextcloud/ownCloud, plus seulement Apps Éducation.

**Mode compte** — toute autre URL, comprise comme une racine WebDAV
(`https://cloud.exemple.fr/remote.php/dav/files/sebc/QCMCam/`,
`https://connect.drive.infomaniak.com/…`) : deux champs supplémentaires,
identifiant et mot de passe.

```ts
export interface PersonalStorageConfig {
  url: string                       // ce que l'utilisateur a collé, pour réaffichage
  access: Omit<WebdavAccess, 'password'>   // mode + instance/token ou baseUrl/username
}
```

Règles de sécurité, à faire respecter par l'interface autant que par le code :

* **Exiger un mot de passe d'application**, jamais le mot de passe principal du
  compte. Nextcloud, Infomaniak et Synology en génèrent, révocables d'un clic.
  L'avertissement doit être visible dans le formulaire, pas enfoui dans une aide.
* **Recommander une URL pointant sur un sous-dossier dédié** plutôt que sur la
  racine du disque : en mode compte, le mot de passe d'application ouvre tout ce
  que l'URL couvre.
* Le mot de passe suit la règle existante, inchangée : `sessionStorage` par
  défaut, `localStorage` seulement si « Retenir sur cet appareil » est coché,
  avec l'avertissement déjà en place pour les postes partagés. L'identifiant, lui,
  n'est pas un secret et accompagne la configuration.
* L'hôte visé est soumis à la **même liste blanche** que les bibliothèques : un
  espace personnel ne doit pas devenir la porte dérobée du proxy.

Le reste de `personalStorage.ts` ne change pas de logique, seulement de type de
paramètre (`NextcloudShare` → `WebdavAccess`) : `testConnection()` et son fichier
témoin `.qcmcam-test`, `sendQcmToPersonalStorage()`, les dossiers de sections,
`fetchBackupPresence()`, les sauvegardes `groupes.json` et `sessions.json`.

Migration : une `PersonalStorageConfig` existante (`{shareUrl, instance, token}`)
est remontée en mode `share`. Le mot de passe déjà mémorisé reste valide, sa clé
de stockage ne bouge pas. Un utilisateur actuel ne doit rien reconfigurer.

## Sécurité du proxy

Les garde-fous existants de `proxy/nextcloud.php` sont conservés : POST
uniquement, en-tête `X-Requested-With` obligatoire, contrôle d'origine, 2 Mo max
en entrée comme en sortie, timeout 10 s, `X-Content-Type-Options: nosniff`, et
`follow_location => 0` — qui ferme déjà le détour « hôte autorisé qui redirige
le proxy vers une adresse interne ».

### Second mode d'authentification

Le corps JSON accepté gagne le mode compte. Aujourd'hui :

```json
{ "method": "PUT", "instance": "...", "token": "...", "password": "...", "path": "...", "content": "..." }
```

et l'URL amont est reconstruite en `https://<instance>/public.php/webdav/<path>`
avec Basic `token:password`. Le mode compte ajoute :

```json
{ "method": "PUT", "mode": "account", "baseUrl": "https://.../dav/files/sebc/QCMCam/", "username": "...", "password": "...", "path": "...", "content": "..." }
```

URL amont = `baseUrl` + `path`, Basic `username:password`. L'absence de `mode`
vaut `share`, donc les bundles déjà déployés continuent de fonctionner sans
changement.

Contrôles obligatoires sur `baseUrl`, en plus de la liste blanche : schéma
`https` imposé, hôte extrait par `parse_url()` et validé **avant** toute
concaténation, port 443 uniquement, et `path` normalisé avec refus de tout
segment `..` — sans quoi un chemin remontant sortirait du dossier visé. Le
POST garde identifiant et mot de passe hors des journaux d'accès, comme
aujourd'hui pour le mot de passe de partage.

### Liste blanche

Ajout conforme à la décision « liste blanche + demande » :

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
* Construction de l'URL amont en mode compte, y compris le refus des segments
  `..` et des schémas non `https`. Le test vit côté client sur la fonction qui
  normalise le chemin ; la validation PHP est vérifiée à la main, faute de banc
  de test PHP dans le projet.

## Lots

1. **Refactor à comportement constant** — abstraction provider, Nextcloud
   devient le premier provider, `WebdavAccess` remplace `NextcloudShare` (mode
   `share` seul à ce stade), Vitest et les tests de `validateQcmContent` /
   `detectSource`. Aucun changement visible pour l'utilisateur ; c'est le filet
   de sécurité des lots suivants.
2. **Bibliothèques WebDAV génériques** — quelques dizaines de lignes côté client,
   le fichier de configuration côté proxy, le nouveau message d'erreur. Le lot le
   plus rentable : toute instance Nextcloud/ownCloud s'ouvre en lecture.
3. **Stockage personnel sur WebDAV quelconque** — mode `account` dans le proxy et
   dans `personalStorage.ts`, formulaire à deux visages, avertissement sur le mot
   de passe d'application. Dépend du lot 2 pour la liste blanche.
4. **GitHub + GitLab** — indépendant des lots 2 et 3, aucune dépendance serveur.
   Peut être mené en parallèle une fois le lot 1 fini.

## Critères de succès

* Une bibliothèque Nextcloud existante fonctionne à l'identique après le lot 1,
  y compris ses surcharges de nom et ses préconfigurées masquées.
* Un stockage personnel déjà configuré continue de fonctionner sans
  reconfiguration ni ressaisie de mot de passe.
* Coller l'URL d'un dossier partagé d'un Nextcloud tiers autorisé permet de le
  parcourir et d'en importer un QCM.
* Coller une racine WebDAV avec identifiant et mot de passe d'application permet
  d'y envoyer un QCM, d'y créer un dossier de section, d'y supprimer un fichier
  et d'y sauvegarder groupes et sessions.
* Un chemin contenant `..` est refusé par le proxy, pas relayé au serveur amont.
* Coller l'URL d'un dépôt GitHub ou GitLab public permet de le parcourir et d'en
  importer un QCM aux quatre formats reconnus.
* Un QCM contenant des accents s'importe correctement depuis GitHub.
* Quota GitHub épuisé, instance non autorisée et dépôt inexistant produisent
  trois messages distincts et compréhensibles.
* `npm run check` reste à 0 erreur.
