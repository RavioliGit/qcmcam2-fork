# Spec — Extensions du stockage personnel Nextcloud (sync groupes/stats, envoi depuis la vue QCM, rangement par section)

## Objectif

Étendre le dossier de sauvegarde personnel (voir
[nextcloud-user-storage.md](./nextcloud-user-storage.md)) sur trois points :

1. Sauvegarder/restaurer aussi les **groupes** (classes/élèves) et les
   **stats** (sessions) dans ce même dossier, pas seulement les QCM.
2. Envoyer un QCM vers le dossier de sauvegarde **directement depuis la vue
   QCM**, sans repasser par « Bibliothèques » → Parcourir.
3. Ranger automatiquement un QCM dans un **sous-dossier nommé comme sa
   section** (catégorie) sur le nuage, pour retrouver côté Nextcloud la même
   organisation que dans l'appli.

## Dépendances

- S'appuie entièrement sur le stockage personnel déjà implémenté :
  `nextcloudUserStorage.ts` (config du dossier, mot de passe, test de
  connexion), `nextcloudClient.ts` (`putFile`/`deleteFile`/`listFolder`,
  proxy déjà étendu à PUT/DELETE/MKCOL), section « Votre dossier de
  sauvegarde » de `Library.svelte`.
- Aucune évolution du proxy PHP requise pour les points 2 et 3 (MKCOL déjà
  supporté côté proxy depuis la V1, seulement pas encore utilisé côté
  front). Voir « Questions ouvertes » pour le point 1.

## 1. Synchronisation des groupes et des stats

### Contexte

Groupes (classes/élèves, modèle `Group`/`Student`) et stats (sessions de
vote, modèle `Session`) ne vivent aujourd'hui que dans IndexedDB
(`db_qcmcam2`), sans aucune sauvegarde hors du poste — contrairement aux
QCM, qui peuvent déjà être exportés/importés en fichier. Un poste HS ou une
base locale corrompue fait perdre classes et historique de résultats.

### Format et emplacement

- Deux fichiers fixes à la racine du dossier de sauvegarde (pas de
  sélection de nom par l'utilisateur, contrairement aux QCM) :
  - `groupes.json` — même structure que l'export existant de
    `Group.svelte` (`downloadGroups()`, sérialisation brute de
    `$groups`) ; réutiliser cette même sérialisation.
  - `sessions.json` — **nouveau** format d'export JSON complet des
    `Session` (actuellement seul un export CSV par session existe, pensé
    pour tableur, pas pour réimport ; il faut un export fidèle,
    équivalent à `QcmList.export()` pour les QCM).
- Écrasement simple à chaque sauvegarde (pas de fusion/versionnage en v1,
  cohérent avec le choix déjà fait pour les QCM : remplacer ou dupliquer
  n'a pas de sens pour un backup applicatif complet).

### Interface

Dans la section « Votre dossier de sauvegarde » de `Library.svelte`,
une fois connecté, deux paires de boutons :

- « Sauvegarder mes groupes » / « Restaurer mes groupes »
- « Sauvegarder mes stats » / « Restaurer mes stats »

Chaque action affiche une confirmation avant d'écraser (sauvegarde :
écrase le fichier distant s'il existe déjà ; restauration : écrase la base
locale, cf. « Questions ouvertes »).

### Restauration

- Remplace entièrement les groupes/sessions locaux par le contenu du
  fichier distant (pas de fusion élève par élève ou session par session en
  v1 — trop ambigu sans identifiants stables partagés entre postes).
  Confirmation explicite obligatoire avant d'écraser (`confirm()`, même
  convention que le reste de l'appli).

## 2. Envoi d'un QCM vers le dossier de sauvegarde depuis la vue QCM

### Contexte

Aujourd'hui, envoyer un QCM vers le nuage personnel impose d'aller dans
« Bibliothèques » → « Votre dossier de sauvegarde » → « Parcourir » → menu
déroulant. Depuis la vue QCM (`QCMSelectionLine.svelte`,
`QCMSelectionCard.svelte`), seul un export local (téléchargement) existe
aujourd'hui (`downloadQcm()`).

### Interface

- Nouveau bouton « Envoyer vers mon dossier de sauvegarde »
  (`ri-upload-cloud-2-line`) à côté du bouton « Exporter » existant, dans
  `QCMSelectionLine.svelte` et `QCMSelectionCard.svelte`.
- Si aucun dossier personnel n'est configuré, ou si le mot de passe n'est
  plus en cache (session expirée) : message clair invitant à se rendre
  dans « Bibliothèques » pour (re)configurer/se reconnecter, plutôt qu'un
  échec silencieux.
- Réutilise directement `putFile()`/`slugifyFilename()` déjà en place
  (aucun nouveau module réseau) ; même logique de collision que dans
  `LibraryBrowser.svelte` (proposer remplacer / dupliquer avec suffixe si
  un fichier du même nom existe déjà à l'emplacement cible).
- Retour visuel de succès/échec cohérent avec les autres actions de la
  vue QCM (`alert()`).

## 3. Rangement par sous-dossier = section du QCM

### Contexte

Les QCM peuvent être classés en sections locales (modèle `Section`,
`Qcm.sectionId`). Ce classement n'a aujourd'hui aucun équivalent côté
dossier de sauvegarde Nextcloud : tous les QCM envoyés atterrissent à la
racine.

### Comportement

- Si le QCM envoyé a une section (`sectionId !== 0`) : destination
  `<slug-section>/<slug-qcm>.json` au lieu de `<slug-qcm>.json` à la
  racine. Sans section (`sectionId === 0`) : racine, comportement actuel
  inchangé.
- Le nom du sous-dossier est le nom de la section slugifié (même fonction
  `slugifyFilename()`/logique de slug déjà utilisée pour les fichiers,
  sans l'extension `.json`).
- Le sous-dossier est créé à la volée via MKCOL s'il n'existe pas déjà
  (le proxy le supporte déjà) ; aucune action manuelle requise de
  l'enseignant.
- S'applique aux deux points d'entrée d'envoi : le nouveau bouton de la
  vue QCM (point 2) et l'envoi existant depuis `LibraryBrowser.svelte` en
  mode écriture (qui navigue déjà dans les dossiers — il suffit d'y
  pré-naviguer vers le sous-dossier de section avant l'envoi, ou de
  calculer directement le chemin cible sans changer `currentPath`).
- Détection de collision (remplacer/dupliquer) et cache de listing
  (`LibraryBrowser`) doivent porter sur le sous-dossier réellement ciblé,
  pas sur la racine.

### Sous-sections (implémenté)

Une section peut être rangée dans une autre (`Section.parentId`, 0 =
racine), sur une profondeur libre. L'arborescence et sa traduction en
chemin de dossiers sont centralisées dans
`src/lib/ts/services/sections.ts` (`flattenSections()`,
`sectionFolderPath()`, `sectionLabel()`, `descendantIds()`,
`ensureSectionPath()`).

- **Envoi** : le chemin cible est le chemin complet de la section, un
  dossier par niveau (`maths/6e/fractions/<slug-qcm>.json`). Chaque
  niveau est créé de la racine vers la feuille (MKCOL n'en crée qu'un à
  la fois), dans `sendQcmToPersonalStorage()`.
- **Réception** : à l'import d'un fichier du **stockage personnel**, les
  dossiers parents du fichier sont retrouvés — ou recréés — comme chaîne
  de sections/sous-sections, et le QCM importé y est rangé
  (`ensureSectionPath()`, appelé par `LibraryPreview.svelte`). La
  correspondance se fait sur le slug, pas sur le nom brut : c'est lui qui
  a nommé le dossier distant, donc « Maths 6e » et `maths-6e` désignent
  la même section et n'en créent pas deux.
- Une **bibliothèque commune** (lecture seule) ne déclenche pas cette
  création : ses dossiers sont le rangement de quelqu'un d'autre, on ne
  fabrique pas de sections chez l'utilisateur à partir d'eux
  (`mapFoldersToSections={writable}`).
- **Affichage** : chaque section est repliable dans la vue QCM ; l'état
  replié est une préférence persistée (`Config.collapsedSections`), au
  même titre que le tri et le mode cartes/liste. Replier masque les QCM
  de la section et ses sous-sections.
- **Suppression** : supprimer une section supprime aussi ses
  sous-sections (confirmation explicite en indiquant leur nombre) ; tous
  les QCM concernés repassent « Sans section ». Laisser des
  sous-sections orphelines les ferait réapparaître à la racine sans que
  l'utilisateur l'ait demandé.

### Limite connue (v1)

- Pas de synchronisation continue : renommer une section localement, ou
  déplacer un QCM d'une section à une autre, ne déplace pas les fichiers
  déjà envoyés sur le nuage (qui restent dans l'ancien sous-dossier tant
  qu'ils n'y sont pas renvoyés manuellement). À documenter dans l'aide
  utilisateur. Idem pour une section déplacée sous une autre : les
  fichiers déjà envoyés restent à leur ancien chemin.
- Les dossiers distants ne sont jamais supprimés depuis l'appli quand une
  section locale disparaît (suppression de fichiers réservée à la
  navigation explicite dans `LibraryBrowser`).

## Sécurité / RGPD

- Mêmes garanties que le stockage personnel de base : passage strict par
  le proxy, aucune conservation côté qcmcam.net, mot de passe jamais
  loggé.
- `groupes.json`/`sessions.json` contiennent des données d'élèves
  (noms/prénoms) — à rappeler explicitement dans l'UI au moment de la
  sauvegarde (ces fichiers atterrissent sur le nuage personnel de
  l'enseignant, sous sa seule responsabilité, mais l'appli doit être
  claire sur ce qui y transite).

## Critères de done

- [ ] Sauvegarde puis restauration de `groupes.json` sur un autre
      navigateur : classes et élèves identiques.
- [ ] Sauvegarde puis restauration de `sessions.json` sur un autre
      navigateur : historique de résultats identique, exploitable dans
      Stats.
- [ ] Bouton d'envoi depuis la vue QCM fonctionnel, y compris message
      clair si le dossier personnel n'est pas configuré/connecté.
- [ ] QCM avec section envoyé dans le bon sous-dossier (créé s'il
      n'existait pas) ; QCM sans section toujours à la racine.
- [ ] Renvoi d'un QCM déjà présent (même section, même nom) déclenche
      bien le choix remplacer/dupliquer, au bon endroit (sous-dossier ou
      racine selon le cas).

## Questions ouvertes

- Restauration groupes/stats : remplacement total assumé en v1
  (proposition ci-dessus) — une fusion plus fine (par nom de classe, par
  date de session) est-elle nécessaire en v2 ?
- Faut-il une sauvegarde combinée en un clic (« Tout sauvegarder » :
  QCM + groupes + stats) en plus des actions unitaires, ou est-ce
  suffisant de les garder séparées comme proposé ?
- Sessions : `sessions.json` doit-il inclure les `Group`/`Student`
  imbriqués tels que sérialisés dans `Session._constructedGroups`
  (redondant avec `groupes.json`) ou seulement les identifiants, avec
  reconstruction à la restauration ? À trancher à l'implémentation en
  regardant la sérialisation réelle de `Session`.
