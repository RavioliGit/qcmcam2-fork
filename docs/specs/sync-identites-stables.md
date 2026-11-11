# Spec — Identités stables et migration des sauvegardes entre postes

- **Statut :** proposition (révision 2 — remplace la révision du 2026-11-11 ; l'ancienne version est conservée hors dépôt)
- **Date :** 2026-11-11
- **Périmètre :** identité des QCM, questions, sections, groupes, élèves et sessions ; sauvegarde fichier ; synchronisation WebDAV/Nextcloud entre plusieurs postes.
- **Objectif prioritaire :** migration simple et sans perte pour les utilisateurs déjà en production, y compris ceux qui utilisent deux ordinateurs.

---

## 1. Résumé

QCMCam 2 utilise les clés auto-incrémentées de Dexie/IndexedDB (`uid`) comme identité métier. Ces clés sont propres à chaque navigateur : deux postes ont des `uid` identiques pour des objets différents, ou des `uid` différents pour le même objet. Les sauvegardes actuelles (`groupes.json`, `sessions.json`, fichiers QCM) sont des dumps contenant ces clés locales ; elles ne sont donc pas portables.

**Solution :** séparer l'identité de la clé de stockage.

- `_syncId` : UUID stable, **champ du modèle** (donc stocké dans `data`, recopié par `remake()`), créé une fois, jamais réutilisé. Seul identifiant qui traverse une frontière machine.
- `uid` : clé Dexie, locale, jamais exportée.
- Les références (`_questionsList`, `_subgroups`, `Session._groups`…) **restent locales** dans la base. Elles sont traduites en `syncId` à l'export et retraduites en `uid` à l'import.

La spec est livrée en **trois étapes**, chacune apportant de la valeur seule et sans prérequis cloud :

| Étape | Contenu | Visible par l'utilisateur |
|---|---|---|
| **1 — Identité et sauvegarde fichier portable** | `_syncId` dans les modèles, format de graphe v2, moteur de fusion idempotent, export/import d'un fichier de sauvegarde complet, correctif des sous-groupes | « Sauvegarde complète » en fichier, restaurable sur un poste vierge |
| **2 — Synchronisation cloud et migration** | dossier `qcmcam-sync/` à fichiers immuables + manifeste, rapprochement de deux postes déjà remplis, conversion des anciennes sauvegardes, assistant en un clic | Bannière « Mettre à jour vos sauvegardes », bouton « Synchroniser » |
| **3 — Suppressions et finitions** | tombes via hooks Dexie, instantané d'affichage des sessions, « Remplacer tout », diagnostic | Les suppressions se propagent ; stats lisibles après suppression d'un élève |

La migration reste **additive** : aucun ancien fichier n'est supprimé ni réécrit, aucune ligne métier n'est supprimée, et **l'étape 1 ne change pas la version du schéma Dexie** (rollback du déploiement sans risque, voir 10.2).

### Changements par rapport à la révision précédente

| Avant | Maintenant | Pourquoi |
|---|---|---|
| Table `sync_map` + `sync_alias`, détection des changements par diff de hashes | `_syncId` dans le modèle ; plus de table, plus d'alias | Une table parallèle à garder cohérente avec six autres ; l'adoption d'un `syncId` distant devient une simple affectation |
| Fichiers cloud écrasés en place + archive incrémentale | Fichiers immuables nommés par contenu ; seul `manifest.json` est modifié | Commit réellement atomique ; plus de rollback d'archive |
| `syncedHash`/`localHash`/`rev`/`cloudReady` | Aucun état par entité : on compare le contenu exporté au manifeste distant | Une panne réseau se rattrape toute seule |
| Tout en v2.0 | Trois étapes | Les correctifs et la valeur « poste vierge » n'ont pas besoin du cloud ni des tombes |
| Tombes détectées par diff | Tombes enregistrées par hooks Dexie (étape 3) | Plus de garde-fou heuristique ; les suppressions sont vues au moment où elles ont lieu |

---

## 2. Contexte et problème

### 2.1 État du code (vérifié)

- Schéma Dexie : version 5, tables `++uid,data` (`storage.ts:75-95`). Chaque ligne est `{ uid, data }` où **`data` est l'instance du modèle** (`store_qcms.put({ data: this, uid })`, `qcm.ts:127`). Tout champ ajouté à un modèle est donc persisté automatiquement, à condition que `remake()` le recopie.
- `Qcm._uniqueId = uuidv4()` est créé dans le constructeur (`qcm.ts:34`) mais **n'est pas recopié par `Qcm.remake()`** (`qcm.ts:298-307`) : il change à chaque chargement. Il ne peut pas servir d'identité (piège à ne pas reproduire, voir 5.1).
- La dépendance `uuid` est déjà présente.
- Aucune notion de `syncId`/`updatedAt` n'existe dans `src/`.

### 2.2 Ce qui casse aujourd'hui

| Référence | Sens actuel |
|---|---|
| `Qcm._questionsList` | liste ordonnée de `Question._id` |
| `Qcm._sectionId` | `Section._id` |
| `Group._subgroups` | listes de `Student._id` |
| `links_groups_students` | `groupid` + `studentid` |
| `Session._groups` | `[groupIds, studentsA, studentsB]` |
| `Session._results` | `[questionIndex, studentId, answer]` |
| `Session._qcms` | `Qcm._id` sous forme de chaînes |
| `Session._questions` | `Question._id` + ordre des réponses |

```text
Poste A                          Poste B après restauration
Groupe 6eA   _id=3        →      Groupe 6eA   _id=8
Élève Alice  _id=10       →      Élève Alice  _id=41
Session A : _groups = [3, 10]
Session B : _groups = [3, 10]    ← objets absents ou, pire, sans rapport
```

Trois mécanismes actuels, incompatibles :

1. **QCM** : `Qcm.import()` remet `_id = 0` puis `Qcm.remake()` (`qcm.ts:197-199`) et recrée avec de nouvelles clés. Pas de lien entre l'original et l'import.
2. **Groupes** : `Group.createGroupsFromJson()` recrée groupes et élèves avec de nouveaux `uid` mais affecte `newGroup._subgroups = group._subgroups` avec les **anciens** IDs d'élèves (`group.ts:277-294`). Les sous-groupes sont cassés même par une restauration de `groupes.json` seul. (À noter : le chemin « mise à jour » `updateGroupsFromJson` fait déjà correspondre les groupes par nom et les élèves par nom/prénom/carte via `syncStudents` ; il ne restaure pas les sous-groupes.)
3. **Sessions** : `restoreSessionsBackup()` fait `store_sessions.clear()` puis `put(row)` avec les clés et références brutes de la machine source (`personalStorage.ts:343-358`). Aucun remappage ; si le poste cible possède déjà la clé `3`, un objet sans rapport est écrasé.

### 2.3 Les sauvegardes cloud actuelles ne sont pas portables

- `groupes.json` : sérialisation brute de `$groups` (`_id` locaux, `_subgroups` locaux).
- `sessions.json` : enveloppe `QCMCamSessions` contenant un dump brut de `store_sessions` (peut contenir `_constructedGroups`, sérialisé par accident ; `Session.remake()` l'ignore).
- Fichiers QCM : `_id` et `_questionsList` locaux.
- `sendGroupsBackup()`/`sendSessionsBackup()` écrasent des fichiers fixes : deux postes qui sauvegardent se remplacent mutuellement.

### 2.4 Contraintes de production

- **Proxy WebDAV** (`proxy/nextcloud.php`) : méthodes autorisées `PROPFIND`, `GET`, `PUT`, `DELETE`, `MKCOL` (ligne 197) — **ni `MOVE`, ni `COPY`, ni `If-Match`**. `MAX_UPLOAD_BYTES` et `MAX_RESPONSE_BYTES` valent 2 Mo (lignes 198-199), y compris pour les réponses `PROPFIND`. Le format cloud doit être **multi-fichiers**, fichiers cibles < 1,5 Mo, et n'utiliser que ces cinq méthodes.
- **Anciens clients** : un onglet ou un autre poste peut encore tourner avec l'ancienne version.
- **Données existantes** : groupes, sessions et sauvegardes déjà en place ; la migration doit être non destructive et rejouable.
- **Simplicité** : l'utilisateur est un enseignant. Aucun identifiant technique, aucun choix de « source de vérité », aucun déplacement de fichier.
- **Rollback de déploiement** : un changement de version Dexie rend la base illisible pour le code précédent (`VersionError`). Il est donc évité tant que possible (10.2).

---

## 3. Objectifs et non-objectifs

### 3.1 Objectifs

1. Sauvegardes **portables** entre navigateurs/postes, sans collision de clés.
2. Restauration **idempotente** : deux imports successifs ne créent pas de doublons.
3. Migration en production **sans perte et sans action technique** (locale silencieuse, cloud en un clic par poste, anciens fichiers conservés).
4. Lecture des anciennes sauvegardes conservée.
5. Un ancien client ne peut pas écraser le nouveau format.
6. Respect de la limite de 2 Mo du proxy.
7. Base saine pour une synchronisation bidirectionnelle ultérieure.

### 3.2 Non-objectifs

- Synchronisation temps réel ou collaborative multi-utilisateurs.
- Serveur de base de données centralisé.
- CRDT ou résolution complexe de conflits.
- Chiffrement de bout en bout (étude séparée).
- Préférences locales (`Config`, caméra, jeu de cartes…) : elles restent spécifiques au poste.
- Bibliothèques publiques en lecture seule.
- Synchronisation en arrière-plan : toujours déclenchée par l'utilisateur.

---

## 4. Principes directeurs

1. **Une clé locale ne traverse jamais une frontière machine.** Aucun `uid`, `_id` ou index local dans un fichier de sauvegarde.
2. **L'identité est un champ du modèle.** `_syncId` est créé une fois, ne change ni au renommage, ni au déplacement, ni à l'édition. Il n'est jamais éphémère (5.1).
3. **Seul le moteur de fusion introduit un `syncId` étranger.** Tout autre chemin de création (import de fichier, import de bibliothèque, duplication, panier de questions) génère un `syncId` neuf.
4. **La migration est additive.** On ne supprime, ne renomme ni ne réécrit les anciens fichiers.
5. **Par défaut, on conserve tout.** En cas de doute sur un doublon, on garde les deux et on le signale. Les seules suppressions sont les suppressions volontaires propagées par tombe (étape 3), et uniquement si elles sont plus récentes que l'édition locale.
6. **Un clic, pas un formulaire.** Fusion par défaut ; pas de question « remplacer ou fusionner » pendant la migration.
7. **Fichiers cloud immuables, manifeste en dernier.** Un fichier de données porte dans son nom l'empreinte de son contenu et n'est jamais réécrit. Le seul fichier modifié en place est `manifest.json`, écrit en dernier. Tant qu'il n'est pas écrit, les lecteurs ne voient rien de nouveau.
8. **Pas d'état de synchronisation par entité.** Ce qu'il reste à envoyer se déduit en comparant les fichiers exportés au manifeste distant ; une panne se rattrape au passage suivant.

---

## 5. Étape 1 — Identité stable et sauvegarde fichier portable

**But :** poser l'identité, corriger les bugs de restauration, et offrir une sauvegarde complète portable en fichier. Aucun changement du cloud ni du schéma Dexie.

### 5.1 `_syncId` dans les modèles

Modèles concernés : `Section`, `Question`, `Qcm`, `Student`, `Group` (y compris `SerializableGroup` dans `storage.ts`), `Session`.

Règles :

- **Constructeur** : `_syncId = uuidv4()`.
- **`remake()` / `Group.load()` / `Student.load()` / `Session.remake()`** : recopier `_syncId` du brut quand il existe. Aucun `remake` ne doit laisser un `_syncId` régénéré sans le persister (c'est exactement le défaut de `_uniqueId`).
- **Chemins de création qui ne doivent pas hériter d'un `syncId` étranger** — à régénérer explicitement :
  - `Qcm.import()` et l'import des questions : ils appellent `Qcm.remake(thingToImport.qcm)` après `_id = 0` (`qcm.ts:197-199`, `218-223`) ; `export()` écrivant `qcm: this`, les fichiers exportés contiendront désormais `_syncId`, qui serait recopié. Remettre `_syncId` à neuf comme `_id`.
  - import d'une bibliothèque distante, duplication d'un QCM, copie d'une question vers un autre QCM (`questionBasket.ts`), import de groupes (`createGroupsFromJson`).
- **Garde-fou à l'export** : si deux objets d'un même type ont le même `_syncId` (copie oubliée), le second reçoit un `syncId` neuf et l'anomalie est journalisée.
- `_updatedAt` (timestamp ms) : mis à jour dans chaque `save()`. Sert uniquement à départager deux versions lors d'une fusion (5.5). Un `save()` sans changement réel est sans conséquence : la fusion compare d'abord le contenu.

### 5.2 Attribution sur les données existantes (sans changer la version Dexie)

Au démarrage, **avant** le chargement des stores :

1. Pour chaque ligne de `store_sections`, `store_questions`, `store_qcms`, `store_students`, `store_groups`, `store_sessions` dont `data._syncId` est absent : générer un UUID et l'écrire par chemin (`table.update(uid, { 'data._syncId': id })`), sans réécrire la ligne.
2. Aucune clé locale, aucune autre donnée n'est modifiée.
3. Idempotent : une reprise après interruption continue où elle s'est arrêtée.
4. Le balayage est refait avant tout export/import, pour rattraper des lignes créées par un onglet resté sur l'ancienne version.

Risque accepté : un onglet resté sur l'ancienne version qui réécrit un objet efface son `_syncId` (son `remake` ne le recopie pas). Le balayage suivant lui en donne un nouveau. Sans effet tant que l'objet n'a pas été publié dans le cloud (l'étape 2 réconcilie de toute façon par clés naturelles, 6.3).

### 5.3 État local

Une clé dédiée dans `store_data` (pas de nouvelle table) :

```json
{ "schemaVersion": 2, "deviceId": "dev_<uuid>", "lastBundleAt": 0 }
```

- `deviceId` : créé au premier lancement, stable pour ce navigateur, exporté comme `updatedBy` des entités.
- L'étape 2 y ajoute `lastManifestRevision` et `lastSyncAt`.

### 5.4 Format de graphe v2

Toutes les entités sont décrites sans aucune clé locale ; chaque référence est un `syncId`. Le **fichier de sauvegarde** de l'étape 1 est un graphe unique ; l'étape 2 réutilise exactement les mêmes sérialiseurs pour découper ce graphe en fichiers cloud (section 7).

```json
{
  "format": "QCMCamSyncBundle",
  "version": 2,
  "createdAt": "2026-11-11T18:00:00.000Z",
  "deviceId": "dev_…",
  "appVersion": "2.x.y",
  "sections": [ … ],
  "groups":   [ … ],
  "students": [ … ],
  "qcms":     [ … ],
  "sessions": [ … ]
}
```

Les formes ci-dessous sont **indicatives** : la liste exacte des champs se fige en lisant les modèles au moment de l'implémentation (par exemple `size` d'un groupe est probablement dérivable).

**Section**

```json
{ "id": "<syncId>", "name": "Maths", "parentId": null, "updatedAt": 0, "updatedBy": "dev_…" }
```
`parentId: null` ⇔ `_parentId = 0`.

**Groupe / Élève**

```json
{ "id": "<syncId>", "name": "6eA", "studentIds": ["<syncId>"], "subgroups": [["<syncId>"], ["<syncId>"]], "updatedAt": 0, "updatedBy": "dev_…" }
{ "id": "<syncId>", "name": "Martin", "firstname": "Alice", "markerId": 1, "groupIds": ["<syncId>"], "updatedAt": 0, "updatedBy": "dev_…" }
```
`Student._groups` (noms) et `links_groups_students` sont reconstruits à l'import depuis `groupIds`/`studentIds`.

**QCM (questions incluses, dans l'ordre du tableau)**

```json
{
  "id": "<syncId>", "name": "Fractions", "type": "qcmcam2", "sectionId": null,
  "coloredAnswers": false, "colors": ["", "", "", ""], "vignette": "", "markdownSource": "",
  "questions": [
    { "id": "<syncId>", "content": "…", "type": "text", "displayMode": "classic",
      "shuffleMode": true, "multipleAnswerMode": false, "timedMode": false, "duration": 0, "textSize": 1,
      "answers": [ { "content": "2/4", "correct": true } ] }
  ],
  "updatedAt": 0, "updatedBy": "dev_…"
}
```
`sectionId: null` ⇔ `_sectionId = 0`. Aucun `_id`, `_uniqueId`, `_constructedGroups`.

**Session**

```json
{
  "id": "<syncId>", "date": 0, "mode": "normal",
  "qcms": [["<qcmSyncId>"]],
  "questions": [[ { "questionId": "<syncId>", "answerOrder": "ABCD" } ]],
  "groups": { "groupIds": ["<syncId>"], "studentsA": ["<syncId>"], "studentsB": [] },
  "results": [[ { "studentId": "<syncId>", "questionIndex": 0, "answer": "A" } ]],
  "shuffleAnswersMode": [false], "shuffleQuestionsMode": [false],
  "updatedAt": 0, "updatedBy": "dev_…"
}
```
- `answerOrder` reprend le second élément du tuple actuel de `Session._questions` (chaîne ou tableau de chaînes selon le mode) ; l'adaptateur le traduit dans les deux sens.
- `studentsA`/`studentsB` peuvent être absents côté ancien format : traités comme vides.
- L'instantané `display` (noms, bonnes réponses) arrive à l'étape 3.

### 5.5 Moteur de fusion (`merge.ts`)

Un seul moteur, utilisé pour le fichier (étape 1), le cloud (étape 2) et les anciennes sauvegardes converties (étape 2).

```text
1. Valider le graphe (format, version, références internes).
2. Construire en mémoire les index syncId → ligne locale pour chaque type
   (quelques centaines d'objets : aucun index Dexie nécessaire).
3. Une transaction Dexie 'rw' couvre toutes les tables métier + links_groups_students.
   Dans l'ordre : section (parents d'abord) → question → qcm → student → group → session
   - syncId inconnu : créer la ligne (nouveau uid), réhydrater via Model.remake(), mémoriser syncId → uid.
   - syncId connu et contenu canonique identique : rien.
   - syncId connu, contenu différent : règles 5.6.
4. Deuxième passe : réécrire les références locales avec les uid du poste
   (_questionsList, _sectionId, _subgroups, links_groups_students, Student._groups,
   Session._groups/_qcms/_questions/_results).
5. Valider : aucune référence orpheline non déclarée. Sinon rollback complet de la transaction.
```

Règles :

- **Jamais de `clear()`** en fusion ; jamais de réutilisation d'un `uid` étranger.
- Les lignes sont toujours réhydratées via `Model.remake(raw)` (règle Dexie du projet), jamais écrites brutes.
- **Idempotence** : relancer le même import ne change rien.
- L'empreinte canonique de comparaison est calculée **en mémoire** à partir de la forme exportée (JSON à clés triées), en excluant `updatedAt`, `updatedBy` et tout identifiant local. Elle n'est jamais stockée.
- Une session reçue dont une référence est introuvable est conservée et marquée `incomplete` ; elle reste visible dans Stats avec les données disponibles.

### 5.6 Conflits (même `syncId`, contenu différent)

- **Sections, groupes, élèves** : le plus grand `updatedAt` gagne ; départage lexicographique sur `updatedBy`. Le conflit est signalé dans le rapport. Une édition simultanée du même objet peut donc être perdue (limite documentée).
- **QCM et questions** : la version la plus récente devient canonique ; l'autre est conservée comme **copie** avec un nouveau `syncId` pour le QCM et pour chacune de ses questions (aucune version perdue ; la copie ne partage aucun identifiant avec l'original).
- **Sessions** : union par `syncId`. Si le même `syncId` a des résultats différents, union des résultats par (élève, question) ; en cas de réponse différente pour le même couple, on garde celle de la session dont `updatedAt` est le plus grand. La notion de « session terminée » n'existe pas explicitement dans le modèle ; la règle s'appuie donc sur les résultats et `updatedAt`, pas sur un état.

### 5.7 Sauvegarde fichier et correctifs visibles

- **« Sauvegarde complète »** (Options avancées de Bibliothèque/Groupes) : télécharge `qcmcam-sauvegarde-<AAAAMMJJ>.json` (graphe 5.4). Pas de limite de taille (fichier local).
- **« Restaurer une sauvegarde complète »** : choisit un fichier, applique le moteur de fusion (5.5), affiche le rapport (10.3). Poste vierge : tout est recréé. Poste non vierge : fusion par `syncId`.
- **Garde-fou** : si le poste n'est pas vierge et qu'aucun `syncId` du fichier n'existe localement, afficher une seule confirmation (« Aucun élément en commun : tout sera ajouté à côté de vos données ») plutôt que de créer silencieusement des doublons. Deux postes déjà remplis se rapprochent proprement à l'étape 2.
- **Correctif `createGroupsFromJson`** : traduire `_subgroups` avec la correspondance ancien id → nouvel id d'élève construite pendant la création (indépendant du reste de l'étape 1 ; livrable seul). Un id de sous-groupe sans élève correspondant est ignoré et signalé.
- Les boutons cloud actuels (`groupes.json`, `sessions.json`) **ne changent pas** à l'étape 1, y compris le comportement de `restoreSessionsBackup` ; leur remplacement est l'objet de l'étape 2.
- Les fichiers QCM et `groupes.json` exportés après l'étape 1 contiennent des `_syncId` ; l'étape 2 les utilise en priorité quand ils existent et sont uniques.

### 5.8 Découpage technique de l'étape 1

- `models/*.ts` : `_syncId`, `_updatedAt`, `remake` ; régénération aux points de 5.1.
- `services/storage.ts` : `SerializableGroup._syncId` ; attribution de démarrage (5.2). **Pas de `version(6)`.**
- `services/sync/identity.ts` : `deviceId`, empreintes canoniques, garde-fou de doublons.
- `services/sync/format.ts` : sérialisation/désérialisation du graphe, traduction `uid` ↔ `syncId`.
- `services/sync/merge.ts` : moteur de fusion et rapport.
- `components/library/Library.svelte` (+ groupes) : boutons Sauvegarde complète / Restaurer.
- `lib/ts/locales/library/*` : microcopy (convention existante `library.*`).
- Tests (6.8 et 11.1).

---

## 6. Étape 2 — Synchronisation cloud et migration

**But :** un dossier cloud `qcmcam-sync/` partagé par plusieurs postes, rapprochement de deux postes déjà remplis, conversion des anciennes sauvegardes, migration en un clic.

### 6.1 Arborescence (fichiers immuables)

```text
qcmcam-sync/
  manifest.json                          ← seul fichier modifié en place, écrit en dernier
  manifests/<revision>.json              ← copies des 5 dernières révisions
  data/
    sections-<h8>.json
    groups-<h8>.json                     ← groupes + élèves
    qcm-<syncId>-<h8>.json               ← un fichier par QCM
    sessions-<shard>-<h8>.json
```

- `<h8>` : 8 premiers caractères hexadécimaux du SHA-256 du contenu (`crypto.subtle.digest`).
- Un fichier de `data/` n'est **jamais réécrit** : un nouveau contenu produit un nouveau nom. Si le nom existe déjà dans le manifeste distant, il n'est pas renvoyé.
- Les anciens fichiers (`groupes.json`, `sessions.json`, QCM) restent à leur place, intacts, et ne sont plus écrits après migration.
- Le nom du fichier QCM contient le `syncId`, jamais un slug du titre.
- Les écritures n'utilisent que `MKCOL`, `PUT`, `GET`, `PROPFIND`, `DELETE` (2.4).

### 6.2 Manifeste

```json
{
  "format": "QCMCamSync",
  "version": 2,
  "revision": 42,
  "deviceId": "dev_…",
  "updatedAt": "2026-11-11T18:02:00.000Z",
  "appVersion": "2.x.y",
  "counts": { "sections": 5, "groups": 6, "students": 152, "qcms": 34, "sessions": 210 },
  "files": [
    { "path": "data/groups-1a2b3c4d.json", "kind": "groups", "sha256": "…", "bytes": 12345 },
    { "path": "data/qcm-<syncId>-9f8e7d6c.json", "kind": "qcm", "id": "<syncId>", "sha256": "…", "bytes": 4567 }
  ],
  "warnings": []
}
```

- `revision` s'incrémente à chaque écriture ; `manifests/<revision>.json` en garde la copie.
- Aucun identifiant local. `warnings` liste les objets non synchronisables (QCM trop volumineux, fichier illisible) pour que les autres postes sachent qu'une session peut être incomplète.
- Un fichier absent du manifeste est ignoré à la lecture (orphelin).

### 6.3 Protocole de synchronisation (bouton « Synchroniser »)

```text
1. GET manifest.json. Absent ⇒ migration (6.5).
2. Si manifest.revision ≠ lastManifestRevision (un autre poste a écrit) :
   lire les fichiers listés, vérifier sha256 (une relecture en cas d'écart, sinon abandon sans rien écrire),
   puis fusionner dans la base locale avec le moteur 5.5 + rapprochement 6.4.
3. Exporter l'état local complet en fichiers (mêmes sérialiseurs que 5.4), calculer les noms.
4. PUT uniquement les fichiers dont le nom n'existe pas dans le manifeste courant.
5. Re-GET manifest.json : si la révision a encore changé depuis l'étape 1, revenir à 2 (2 tentatives maximum),
   puis abandonner avec un message simple sans rien committer.
6. PUT manifests/<revision+1>.json puis PUT manifest.json (commit).
7. Enregistrer lastManifestRevision et lastSyncAt ; supprimer (DELETE) les fichiers de data/
   non référencés par les 5 dernières révisions.
```

Conséquences :

- **Panne réseau ou onglet fermé à n'importe quel moment avant l'étape 6** : rien de visible n'a changé côté cloud ; les fichiers déjà envoyés sont des orphelins sans conséquence, réutilisés au passage suivant. Pas de mode « réparation ».
- **Revision plus ancienne que `lastManifestRevision`** (dossier restauré à une version antérieure) : ne pas l'appliquer automatiquement, demander une confirmation.
- **Manifeste ou checksum invalide** : ne rien écrire localement ; proposer de restaurer une révision antérieure via `manifests/<n>.json`, ou une sauvegarde complète locale (étape 1).
- **Concurrence** : le proxy n'offre pas de `PUT` conditionnel ; l'étape 5 réduit la fenêtre de course sans la supprimer. Suffisant pour un enseignant sur deux postes rarement simultanés ; limite documentée.
- **Atomicité de `PUT manifest.json`** : à vérifier sur Nextcloud/Apps Éducation (qui écrit en fichier temporaire puis renomme) et sur les autres serveurs autorisés ; la vérification des checksums à la lecture couvre un serveur qui ne le garantirait pas.
- Sur un poste vide, l'action s'affiche « Restaurer ».

### 6.4 Rapprochement initial entre deux jeux déjà remplis

Quand un poste synchronise pour la première fois face à un cloud qui contient déjà des données, ses objets locaux et les objets distants portent des `syncId` indépendants. Avant de créer quoi que ce soit, le moteur applique une **réconciliation** par clés naturelles (jamais pour l'identité permanente).

| Type | Clé de rapprochement |
|---|---|
| Section | nom normalisé + chemin parent |
| Groupe | nom normalisé |
| Élève | nom + prénom normalisés dans le groupe ; `markerId` seulement pour départager des homonymes |
| QCM | nom normalisé + empreinte canonique du contenu |
| Question | à l'intérieur d'un QCM rapproché : position + empreinte |
| Session | date + mode + empreinte des résultats |

Règles :

1. Correspondance exacte et unique ⇒ l'objet **local adopte le `syncId` distant** : simple affectation de `_syncId` (aucune table d'alias, aucune réécriture de référence, puisque les références locales sont des `uid`).
2. Rapprochement ambigu (plusieurs candidats, homonymes) ⇒ **conserver les deux** et l'inscrire au rapport.
3. Même nom mais contenu différent (groupe aux élèves différents, QCM modifié) ⇒ **pas de fusion**, les deux sont conservés.
4. Un `markerId` différent pour un élève rapproché est une modification (règle 5.6), pas un nouvel élève : une carte réattribuée en cours d'année ne coupe pas l'historique.
5. « Normalisé » : espaces de début/fin supprimés, espaces multiples réduits, insensible à la casse. Les accents ne sont pas supprimés (« Léa » ≠ « Lea »).
6. Les empreintes de contenu portent sur une forme canonique (ordre des questions, HTML normalisé, couleurs et options normalisées), pas sur le JSON brut.
7. Aucune suppression pendant la réconciliation.

Rapport type : « 2 groupes portent le même nom et ont été conservés séparément. 1 QCM existait en deux versions : les deux ont été conservés. »

Un hash du contenu n'est **jamais** l'identité permanente : il casserait les références à la moindre édition et fusionnerait à tort deux objets identiques.

### 6.5 Migration depuis les anciennes sauvegardes

Principe : un **adaptateur legacy** convertit les anciens fichiers en un graphe v2 virtuel, puis le moteur ordinaire (5.5 + 6.4) le fusionne. Aucun code de fusion spécifique.

Détection (à l'ouverture de « Votre dossier de sauvegarde » ou au clic sur un ancien bouton) :

| `qcmcam-sync/manifest.json` | Anciens fichiers | Action |
|---|---|---|
| présent | — | synchronisation normale (6.3) |
| absent | présents | proposer la migration (bannière) |
| absent | absents | rien à migrer, première synchronisation normale |

`qcmcam-sync/` sans manifeste (migration interrompue) n'est pas un état particulier : le manifeste est le commit, les fichiers déjà envoyés sont des orphelins réutilisables. Relancer la migration suffit.

**Groupes** (`groupes.json`, lecture directe sans passer par `Group.import()` ni son dialogue) :

- lire `_id`, `_name`, `_size`, `_subgroups`, `_students` ; les clés de `_students` sont les anciens IDs d'élèves, à conserver pour la correspondance ;
- rapprocher chaque groupe local par nom, chaque élève local par nom + prénom dans le groupe ; l'objet local garde son `syncId`, sinon un `syncId` neuf est créé et l'objet est ajouté localement ;
- si le fichier porte des `_syncId` (exporté après l'étape 1) et qu'ils sont uniques, ils sont utilisés en priorité ;
- réécrire `subgroups` avec des `syncId` d'élèves ; un ancien id sans élève correspondant est ignoré et signalé.

**QCM** : scanner récursivement le dossier personnel en excluant `qcmcam-sync/`, ignorer `groupes.json`, `sessions.json` et tout JSON sans `type: "qcmcam2"` ni structure de QCM reconnaissable.

1. Lire sans passer par `Qcm.import()`.
2. Construire `ancien id de QCM → syncId`, `ancien id de question → syncId` (par position et empreinte), `ancien id de section → syncId` quand la section locale correspond.
3. QCM déjà présent localement (nom + empreinte) : adopter l'identité locale. Sinon, le créer à partir du fichier avec de nouveaux `syncId`.
4. Les anciennes sauvegardes ne contiennent pas les sections : un `_sectionId` n'est fiable que s'il correspond à une section locale connue ; sinon `sectionId = null` et avertissement.
5. Fichier illisible ou absent : les sessions qui le référencent sont marquées incomplètes ; ne bloque pas le reste.

**Sessions** (`sessions.json`, enveloppe `QCMCamSessions`) : traduire `_groups[0]`, `_groups[1]`, `_groups[2]`, `_results[][1]`, `_qcms` et le premier élément de chaque tuple de `_questions` avec les correspondances ci-dessus ; conserver l'ordre des réponses ; ignorer `_constructedGroups` ; appliquer la clé de rapprochement de session (6.4) pour ne pas doubler deux anciennes sauvegardes ; ne jamais réutiliser `uid`/`data._id` de la machine source comme clé locale. Référence manquante ou ambiguë : session conservée, marquée `incomplete`, listée au rapport.

Après conversion et fusion, la première synchronisation (6.3) publie l'état. Les anciens fichiers ne sont ni supprimés ni réécrits.

### 6.6 Parcours utilisateur

**Principes** : aucun jargon (« UUID », « IndexedDB », « clé primaire »…) ; aucune suppression ; aucun choix technique ; un clic par poste ; reprise possible ; l'application locale reste utilisable si la migration est reportée ; seul geste supplémentaire possible : ressaisir le mot de passe du dossier cloud s'il n'est plus mémorisé.

**Déclencheurs**

1. Démarrage : attribution des `syncId` silencieuse (5.2), sans fenêtre.
2. Ouverture de « Votre dossier de sauvegarde » : si anciens fichiers et pas de manifeste, bannière.
3. Clic sur un ancien bouton (« Sauvegarder mes groupes », « Sauvegarder mes stats », « Restaurer… ») avant migration : ouvrir l'assistant au lieu d'écrire l'ancien format.
4. Clic sur « Synchroniser » : migration automatique si nécessaire, puis synchronisation.

**Bannière**

```text
Mettez à jour vos sauvegardes

QCMCam va convertir vos groupes, QCM et statistiques pour que vous puissiez
les retrouver sur vos différents ordinateurs. Vos anciennes sauvegardes sont
conservées. Aucune donnée ne sera supprimée.

[ Mettre à jour maintenant ]   [ Plus tard ]
```

« Plus tard » ferme la bannière ; elle revient à la prochaine ouverture. Sans dossier cloud configuré, elle n'apparaît pas.

**Après le clic** (« Mettre à jour maintenant » est la seule action nécessaire) :

1. *Sauvegarde de sécurité automatique* : téléchargement de `qcmcam-sauvegarde-<date>.json` — la sauvegarde complète de l'étape 1, réellement restaurable. Si le téléchargement est bloqué, continuer (la migration est additive) et proposer le lien dans le résumé final.
2. *Progression* : « Préparation », « Groupes et élèves », « QCM », « Statistiques », « Envoi vers le nuage ». Bouton désactivé, verrou entre onglets (Web Locks ou équivalent), avertissement si l'utilisateur tente de quitter, annonce `aria-live`.
3. *Résultat* : « 6 groupes, 152 élèves, 34 QCM et 210 sessions sont prêts. Vos anciennes sauvegardes sont conservées. » Doublons conservés et QCM non synchronisables listés sans bloquer. Le bouton « Fermer » ne valide rien.
4. *Erreur* : message clair, « Réessayer », « Télécharger le rapport ». Aucun identifiant technique affiché.

**Scénarios**

| Situation | Ce que voit l'utilisateur | Résultat |
|---|---|---|
| Un poste, pas de cloud | Rien | Attribution silencieuse ; données inchangées |
| Un poste, ancien cloud | Bannière | `qcmcam-sync/` créé ; anciens fichiers conservés |
| Deux postes remplis | Bannière sur le premier ; « Sauvegarde trouvée » sur le second | Un clic par poste ; rapprochement 6.4 ; doublons éventuels conservés |
| Nouveau poste vide | « Sauvegarde trouvée » → « Restaurer » | Tout est recréé |
| Autre poste sur l'ancienne version | Rien côté poste ancien | Il continue d'écrire ses anciens fichiers, ignorés tant que le poste n'a pas été mis à jour ; sa mise à jour le rapproche par 6.4 |
| Migration interrompue | « Réessayer » | Reprise idempotente, aucun doublon |
| Utilisateur reporte | Bannière fermée | Application utilisable ; sauvegarde cloud en attente |

**À ne jamais demander** : « Quel ordinateur est la source de vérité ? », « Remplacer ou fusionner ? », « Voulez-vous conserver les anciennes clés ? », « Téléchargez ce fichier et déplacez-le dans votre nuage. », « Sélectionnez les groupes à migrer un par un. »

**Après migration** : les anciens boutons deviennent des alias de « Synchroniser » ou passent sous « Options avancées » ; `groupes.json` et `sessions.json` ne sont plus écrits mais restent lisibles ; l'envoi manuel d'un QCM met aussi à jour sa copie dans `data/`.

### 6.7 Limites connues de l'étape 2 (levées à l'étape 3)

- **Les suppressions ne se propagent pas** : un élément supprimé sur un poste réapparaît à la synchronisation suivante depuis l'autre poste. C'est conforme au principe « on conserve tout », mais doit figurer dans l'aide et les notes de version.
- Une suppression faite avant la première réconciliation ne peut de toute façon pas être reliée à l'objet de l'autre poste.
- Pas d'instantané d'affichage des sessions : Stats se comporte comme aujourd'hui pour un élève ou un QCM supprimé.

### 6.8 Découpage technique de l'étape 2

- `services/sync/cloud.ts` : arborescence `qcmcam-sync/`, lecture/écriture, vérification des checksums, nettoyage des orphelins, détection des fichiers legacy.
- `services/sync/shards.ts` : découpage des sessions (6.9).
- `services/sync/reconcile.ts` : clés naturelles (6.4).
- `services/sync/legacy.ts` : adaptateur ancien format → graphe v2 (6.5).
- `services/personalStorage.ts` : les anciens boutons délèguent à l'assistant avant migration.
- `components/library/Library.svelte` : bannière, assistant, bouton « Synchroniser ».
- Microcopy dans les cinq langues (`fr`, `en`, `de`, `es`, `it`).

### 6.9 Découpage des fichiers et limite de taille

- **Sessions** : un fichier par mois (`sessions-2025-2026-09`), puisque le découpage doit être **stable** : une session ajoutée ne doit pas déplacer les autres et réécrire tous les fichiers. Un mois qui dépasse ~1 Mo se subdivise de façon déterministe sur la date (quinzaine, puis jour), jamais sur le rang.
- **QCM** : un fichier chacun, cible < 1,5 Mo. Au-delà de la limite du proxy, le QCM est signalé dans `warnings` et non listé, sans bloquer les autres. **Condition d'entrée de l'étape 2** : mesurer sur des QCM réels la taille d'un export (le champ `vignette` est une image en base64 ; des images en data URI dans le contenu des questions sont possibles). Si les dépassements ne sont pas exceptionnels, prévoir l'extraction des images dans des fichiers adressés par contenu avant d'aller plus loin.
- **Groupes** : un seul fichier `groups-<h8>.json` (quelques centaines d'objets au plus).
- **Archives** : les anciennes révisions se retrouvent par `manifests/<n>.json` (5 conservées) ; les fichiers qu'elles référencent sont conservés, les autres supprimés. Plus de dossier `archive/` à gérer.

---

## 7. Étape 3 — Suppressions et finitions

**But :** propager les suppressions volontaires sans jamais ressusciter ni détruire à tort ; rendre les statistiques lisibles après suppression ; outils de diagnostic.

### 7.1 Tombes

Une suppression ne peut pas se déduire de l'absence d'un fichier. Les tombes sont enregistrées **au moment de la suppression**, par des hooks Dexie centraux (`table.hook('deleting', …)` sur les six tables métier), ce qui couvre tous les chemins, y compris ceux qui appellent directement `db.store_*` (par exemple `Group.deleteGroup`) sans modifier chaque `delete()`.

- Le hook lit `obj.data._syncId` et inscrit `{ entityType, id, deletedAt, deletedBy }` dans une liste en attente de `store_data` (pas de nouvelle table, donc pas de `version(6)`). Si le hook ne peut pas écrire hors de la portée de la transaction, utiliser `this.onsuccess`. **À valider par un prototype** : accès à `store_data` depuis le hook, comportement des hooks pour `clear()` et `bulkDelete`.
- Les tombes publiées vivent dans `data/tombstones-<h8>.json` (liste cumulative, petite), listé dans le manifeste. Une fois la révision committée, les tombes en attente sont retirées de la liste locale.
- Supprimer un QCM ajoute aussi les tombes de ses questions ; retirer une question d'un QCM ajoute sa tombe ; supprimer un groupe ajoute les tombes de ses élèves (comportement actuel de `Group.deleteGroup`, à auditer séparément) ; supprimer une section replace ses enfants à la racine (`parentId = null`) et passe à `sectionId = null` les QCM qui y sont rangés, avec signalement.
- Application d'une tombe distante : après l'upsert, l'objet local est supprimé si `deletedAt` est **plus récent** que son `updatedAt` ; sinon il est conservé et signalé. Un `syncId` supprimé n'est jamais réutilisé.
- Tombe pour un `syncId` inconnu localement : ignorée.
- **Garde-fou** : des suppressions de masse (plus de 50 % d'une table et plus de 10 objets depuis la dernière synchronisation, ou base vidée) ne sont pas propagées automatiquement ; un message propose de restaurer depuis le cloud ou une sauvegarde complète.
- Purge des tombes après acquittement par tous les appareils : hors périmètre (section 9).

### 7.2 Instantané d'affichage des sessions

- À l'enregistrement d'une session, stocker dans le modèle un champ `_display` : noms des groupes, noms des élèves, noms des QCM, bonnes réponses (`goodAnswers` suit la structure QCM → question → réponses).
- Stats l'utilise en secours quand une référence (groupe, élève, QCM) a été supprimée, sans dépendre de `Session.remake()` ; `remake` doit recopier le champ.
- **Rattrapage au déploiement** : pour les sessions existantes dont les références sont encore résolvables, calculer `_display` une fois ; les sessions déjà orphelines restent affichées comme aujourd'hui.
- Le champ est exporté dans les sessions du graphe (champ optionnel `display`).

### 7.3 Autres éléments

- **« Remplacer tout par le nuage »** : action avancée, jamais le défaut, avec confirmation forte et sauvegarde complète préalable (étape 1). C'est le seul chemin qui peut supprimer des données locales non synchronisées.
- **Diagnostic de synchronisation** (options avancées) : version du format, `revision` distante et locale, nombre d'objets mappés, tombes en attente, dernières erreurs, rapport téléchargeable, « Refaire l'attribution des identifiants » (idempotent). Ne doit pas être nécessaire à la migration normale.
- **Anciens fichiers modifiés après migration** (optionnel, à décider selon les retours terrain) : détecter une modification de `groupes.json`, `sessions.json` ou d'un fichier QCM (`lastModified` + empreinte) et proposer « Importer les anciennes sauvegardes », qui passe par la même fusion. L'intérêt est limité : le poste concerné, une fois mis à jour, se rapproche de toute façon par 6.4.

---

## 8. Ce que garantit chaque étape

| | Étape 1 | Étape 2 | Étape 3 |
|---|---|---|---|
| Pas de collision de clés entre postes | ✔ | ✔ | ✔ |
| Restauration idempotente | ✔ (fichier) | ✔ (cloud) | ✔ |
| Sous-groupes restaurés | ✔ | ✔ | ✔ |
| Poste vierge restauré avec stats exploitables | ✔ (fichier) | ✔ (cloud) | ✔ |
| Deux postes déjà remplis sans doublon | ✘ (signalé) | ✔ (rapprochement) | ✔ |
| Anciennes sauvegardes converties | ✘ | ✔ | ✔ |
| Panne en cours d'envoi sans effet visible | n/a | ✔ | ✔ |
| Suppressions propagées | ✘ | ✘ | ✔ |
| Rollback du déploiement sans risque pour la base | ✔ | ✔ | à confirmer (7.1) |

**Jamais garanti en v2 :** fusion parfaite de deux éditions simultanées du même groupe/élève/section (signalée, une version peut être perdue) ; concurrence stricte entre deux envois simultanés (fenêtre réduite, pas supprimée) ; synchronisation automatique en arrière-plan ; résolution intelligente de tous les doublons de noms. Ces limites vont dans l'aide utilisateur, pas dans l'assistant.

---

## 9. Au-delà (hors périmètre, dans l'ordre probable)

1. **Journaux par appareil** (`ops/<deviceId>.jsonl`) si les envois réellement simultanés deviennent fréquents ; sans effet sur les formats d'entités.
2. **Purge des tombes** après acquittement par tous les appareils.
3. **Écran « Fusionner les doublons »** (groupes, QCM).
4. **Chiffrement de bout en bout** avec phrase de passe.
5. **Optimisation du stockage** si le quota cloud pose problème (aujourd'hui, la copie canonique des QCM dans `data/` double le stockage des QCM déjà rangés par l'utilisateur).

---

## 10. Compatibilité, déploiement et rollback

### 10.1 Calendrier

| Version | Contenu | Visible |
|---|---|---|
| A | Étape 1 | Sauvegarde complète/restauration fichier ; sous-groupes réparés |
| B | Étape 2 | Bannière de migration, « Synchroniser » |
| C | Étape 3 | Suppressions propagées, diagnostic |

Chaque version se déploie seule ; A n'a aucun prérequis cloud.

### 10.2 Rollback

- **Étape 1** : aucun changement de version Dexie ni de ligne autre que le champ `data._syncId`. Revenir au code précédent est sans risque : l'ancien code ignore le champ (et le perd s'il réécrit un objet, ce que l'attribution de démarrage rattrape au retour).
- **Étape 2** : supprimer `qcmcam-sync/` ; les anciens fichiers sont intacts. Limite : les données créées ou modifiées après la migration ne sont que dans le format v2 ; télécharger une sauvegarde complète avant de supprimer `qcmcam-sync/`. Un retour à une révision antérieure du dossier se fait aussi en republiant `manifests/<n>.json`.
- **Étape 3** : si les tombes exigent une table dédiée (et donc `version(6)`), un retour de code deviendrait impossible sans réinitialiser la base (`VersionError`). C'est la raison pour laquelle les tombes en attente vivent dans `store_data` ; à confirmer par le prototype de 7.1.

### 10.3 Coexistence avec les anciens clients

- Le format v2 vit dans `qcmcam-sync/` que les anciens clients ignorent : ils ne peuvent pas l'écraser.
- Un ancien client continue d'écrire `groupes.json`/`sessions.json` ; ces fichiers ne sont plus la référence après migration. Les notes de version demandent de mettre à jour tous les ordinateurs avant de synchroniser.
- Un onglet resté sur l'ancienne version peut effacer un `_syncId` (5.2) : sans conséquence tant que l'objet n'est pas publié, rattrapé par la réconciliation sinon.

### 10.4 Rapport de fusion

```text
Fusion terminée
Ajoutés : 3 groupes, 12 élèves, 2 QCM, 5 sessions
Mis à jour : 1 groupe, 4 QCM
Conservés en double : 1 groupe, 1 QCM
Aucune donnée supprimée hors suppressions volontaires.
```

Un rapport détaillé téléchargeable peut contenir les identifiants techniques pour le support ; l'interface principale ne les affiche pas.

---

## 11. Tests et critères de done

Les tests de service tournent sous Vitest. Les scénarios à deux postes demandent `fake-indexeddb` (**nouvelle dépendance de développement**, absente aujourd'hui de `package.json`), avec deux instances `MyDatabase` indépendantes. Les fichiers de test restent sous `src/**/*.test.ts` : le piège TypeScript de `CLAUDE.md` (exclusion par `tsconfig.json`, passe dédiée `tsconfig.test.json`) s'applique.

### 11.1 Étape 1

**Unitaires**
- `_syncId` créé au constructeur, recopié par chaque `remake`/`load`, stable sur plusieurs chargements successifs.
- `Qcm.import` d'un fichier contenant un `_syncId` produit un QCM avec un `syncId` **différent** ; idem pour les questions, la copie d'une question vers un autre QCM et la duplication d'un QCM.
- Attribution de démarrage : idempotente, reprise après interruption, aucune autre donnée modifiée, aucune clé locale changée.
- Détection de doublon de `syncId` à l'export.
- Empreinte canonique stable et insensible à `updatedAt`/`updatedBy`/identifiants locaux.
- Sérialisation du graphe : aucun `uid` ni `_id` dans la sortie ; round-trip sans perte.

**Intégration (deux bases)**
1. A vide, B rempli → restauration → graphe identique, sous-groupes et sessions compris.
2. Clés locales qui entrent en collision (même `uid`, objets différents) → aucun écrasement.
3. Restauration deux fois → aucun doublon, aucun changement.
4. Groupe renommé sur A, fichier restauré sur B (même `syncId`) → nom mis à jour, sessions toujours liées.
5. QCM modifié des deux côtés → version la plus récente canonique, l'autre conservée en copie avec de nouveaux `syncId`.
6. Session dont le QCM est absent du fichier → session importée, `incomplete`.
7. Référence orpheline dans le fichier → rollback complet de la transaction, base inchangée.
8. Poste non vierge sans `syncId` en commun → confirmation unique, aucun écrasement.
9. `createGroupsFromJson` : sous-groupes corrects après import d'un ancien `groupes.json`.

**Critères de done**
- [ ] Tout objet existant reçoit un `_syncId` stable au premier lancement, sans autre modification ni changement de version Dexie.
- [ ] Aucun chemin d'import/duplication ne propage un `syncId` étranger.
- [ ] Une sauvegarde complète restaurée sur un poste vierge restitue groupes, élèves, QCM, sections et sessions, avec des stats exploitables.
- [ ] Une restauration sur un poste rempli ne réutilise jamais les clés locales du fichier.
- [ ] Deux imports successifs sont idempotents.
- [ ] Les sous-groupes sont correctement restaurés.
- [ ] Aucun identifiant local dans le fichier de sauvegarde.
- [ ] Messages traduits dans les cinq langues.

### 11.2 Étape 2

**Unitaires**
- Nommage par contenu : même contenu ⇒ même nom ⇒ non renvoyé.
- Protocole : échec avant le commit ⇒ manifeste distant et base locale inchangés, reprise sans doublon (orphelins ignorés).
- Checksum invalide ⇒ rien écrit localement.
- Découpage stable des sessions : ajouter une session ne change que le fichier de son mois.
- Rapprochement : correspondance unique ⇒ adoption du `syncId` ; ambiguïté ⇒ conservation des deux ; `markerId` modifié ⇒ mise à jour, pas nouvel élève.

**Intégration (deux bases)**
1. A et B remplis avec les mêmes groupes mais des `syncId` différents → rapprochement sans doublon, sessions toujours liées.
2. Groupes homonymes avec élèves différents → deux groupes conservés, rapport.
3. Fixtures réelles `groupes.json` + `sessions.json` + fichiers QCM → migration complète, **anciens fichiers strictement inchangés** (comparaison d'empreintes).
4. QCM ancien dont `_sectionId` ne correspond à aucune section → `sectionId = null`, avertissement, pas d'échec global.
5. Session ancienne dont le QCM est manquant → importée, `incomplete`.
6. Deux envois concurrents → relecture et refusion, aucune perte ; au troisième conflit, abandon propre.
7. Revision distante antérieure à `lastManifestRevision` → confirmation demandée.
8. Fichier QCM > limite → listé dans `warnings`, les autres synchronisés.
9. Coupure réseau après écriture locale mais avant le commit → l'envoi suivant reprend sans rien perdre.

**Manuels**
- Chrome et Firefox, vrai dossier WebDAV/Nextcloud (Apps Éducation compris).
- Deux navigateurs ou profils distincts.
- Ancien format seul, nouveau seul, les deux ; anciens QCM à la racine et dans des sous-dossiers.
- Migration interrompue (fermeture d'onglet, coupure réseau) puis reprise.
- Vérifier l'atomicité observable de `PUT manifest.json` sur les serveurs visés.
- Stats après restauration sur un poste vierge ; rollback après création de données v2 (le message explique la limite).

**Critères de done**
- [ ] Un utilisateur avec d'anciennes sauvegardes migre en **un clic** après avoir ouvert la section de sauvegarde.
- [ ] Aucune donnée locale ou cloud n'est supprimée ; anciens fichiers strictement inchangés.
- [ ] Deux postes remplis se rapprochent sans doublon évident ; les ambiguïtés sont conservées et rapportées.
- [ ] Une interruption à n'importe quel moment n'altère ni le cloud visible ni la base locale.
- [ ] Les fichiers respectent la limite de 2 Mo du proxy et n'utilisent que ses cinq méthodes.
- [ ] Les anciens clients ne peuvent pas écraser `qcmcam-sync/`.
- [ ] La taille des QCM réels a été mesurée avant le début de l'étape.
- [ ] Le parcours de migration ne demande aucun choix technique.
- [ ] Messages traduits dans les cinq langues.

### 11.3 Étape 3

- Prototype des hooks (7.1) validé avant tout autre développement de l'étape.
- Tombe propagée ; une édition plus récente que la tombe n'est pas écrasée ; un `syncId` supprimé n'est jamais ressuscité.
- Suppression d'un QCM → tombes des questions ; suppression d'un groupe → tombes des élèves ; suppression d'une section → enfants à la racine.
- `clear()`/base vidée accidentellement → aucune tombe de masse, message de restauration.
- Stats lisibles pour une session dont un élève/groupe/QCM a été supprimé (via `_display`), y compris après rattrapage.
- « Remplacer tout » : confirmation forte, sauvegarde préalable.
- [ ] Les suppressions volontaires sont propagées sans ressusciter d'objet.

---

## 12. Sécurité et RGPD

- Les fichiers v2 contiennent des noms et prénoms d'élèves, comme les sauvegardes actuelles ; ils restent dans le dossier personnel de l'enseignant, sous sa responsabilité.
- Aucune donnée n'est stockée sur qcmcam.net ; le proxy reste un simple passage. Les mots de passe ne sont jamais journalisés.
- Les copies de sécurité (sauvegarde complète téléchargée, anciennes révisions `manifests/`) contiennent des données personnelles et doivent être signalées comme telles. Les révisions conservées sont limitées à 5 et leurs fichiers orphelins sont supprimés, ce qui borne l'accumulation.
- Le chiffrement de bout en bout n'est pas inclus (section 9).

---

## 13. Risques et questions ouvertes

### 13.1 Risques

| Risque | Mitigation |
|---|---|
| `_syncId` régénéré à chaque chargement (défaut de `_uniqueId`) | Attribution persistée avant le chargement des stores ; test de stabilité |
| `syncId` étranger recopié par un import/duplication | Régénération explicite aux points de 5.1 ; garde-fou de doublon à l'export ; tests dédiés |
| Onglet resté sur l'ancienne version qui efface `_syncId` | Attribution refaite avant export ; réconciliation par clés naturelles |
| Homonymes (deux élèves ou groupes identiques) | Rapprochement prudent, conservation des deux, rapport |
| QCM modifié entre deux postes | Empreinte de contenu ; copie conservée avec de nouveaux `syncId` |
| QCM dépassant 1,5 Mo (images en base64) | Mesure préalable obligatoire ; extraction des images si les dépassements sont fréquents |
| Serveur WebDAV sans `PUT` atomique | Checksums vérifiés à la lecture, relecture unique, abandon sans écriture locale |
| Deux synchronisations simultanées | Relecture de la révision avant commit ; journaux par appareil si nécessaire (section 9) |
| Édition simultanée d'un même groupe/élève/section | LWW signalé au rapport ; limite documentée |
| Suppressions non propagées entre l'étape 2 et l'étape 3 | Documenté (6.7) ; conforme à « tout conserver » |
| Hooks Dexie : accès hors transaction, `clear()` | Prototype en tête de l'étape 3 ; repli `onsuccess` |
| Suppression d'un groupe et de ses élèves | Comportement existant de `Group.deleteGroup` à auditer séparément |
| Deux onglets lancent la migration | Verrou local, bouton désactivé |
| Confusion utilisateur | Microcopy rassurante, défaut « tout conserver », aucun jargon |

### 13.2 Questions ouvertes

1. **Lecture des modèles** : fixer les champs exacts de chaque entité (5.4) en lisant `Qcm`, `Question`, `Answer`, `Group`, `Student`, `Session`, `Section` avant d'écrire `format.ts`.
2. **Session « terminée »** : la notion n'existe pas dans le modèle ; faut-il l'introduire, ou la règle de fusion par résultats et `updatedAt` (5.6) suffit-elle ?
3. **Taille réelle des QCM** : mesure à faire sur des données d'enseignants avant l'étape 2 (6.9).
4. **Libellés du bouton** : « Synchroniser » unique, affiché « Restaurer » sur un poste vide, ou deux boutons distincts ? Recommandation : un seul.
5. **Atomicité de `PUT`** sur les serveurs WebDAV autorisés (6.3).
6. **Hooks Dexie** : faisabilité de l'écriture des tombes dans `store_data` (7.1) ; si impossible, accepter `version(6)` avec ses conséquences de rollback (10.2).
7. **Doublons des anciens `Qcm._uniqueId`/`Question._uniqueId`** : supprimer ces champs devenus inutiles, ou les laisser tels quels ? Recommandation : les laisser, sans y toucher.

---

## 14. Annexes

### 14.1 Correspondance ancien format → v2

| Ancien champ | Nouveau champ |
|---|---|
| `Group._id` | `Group.id` (`syncId`) |
| `Group._subgroups` (IDs élèves) | `Group.subgroups` (`syncId` d'élèves) |
| clé de `Group._students` | `Student.id` (`syncId`) |
| `Student._groups` (noms) | `Student.groupIds` (`syncId`) |
| `Qcm._id` | `Qcm.id` (`syncId`) |
| `Qcm._questionsList` | `Qcm.questions[].id` |
| `Qcm._sectionId` | `Qcm.sectionId` (`syncId` ou `null`) |
| `Question._id` | `Question.id` (`syncId`) |
| `Session._groups` | `Session.groups.{groupIds, studentsA, studentsB}` |
| `Session._results` | `Session.results[].studentId` |
| `Session._qcms` | `Session.qcms[][]` (`syncId`) |
| `Session._questions` | `Session.questions[].{questionId, answerOrder}` |

### 14.2 Règles de nommage

- `syncId` : UUID v4 (bibliothèque `uuid` déjà utilisée), sans préfixe de type : le type est porté par le conteneur.
- `deviceId` : `dev_` + UUID.
- Fichiers QCM : `qcm-<syncId>-<h8>.json`, jamais le nom slugifié.
- Shards de sessions : `sessions-<annee>-<mois>-<h8>.json` (subdivision déterministe sur la date si nécessaire).
- Copies de manifeste : `manifests/<revision>.json`.

### 14.3 Microcopy à traduire

Convention existante : clés `library.*`, un fichier par langue dans `src/lib/ts/locales/library/`.

| Clé | Texte français |
|---|---|
| `library.sync.migration.title` | Mettez à jour vos sauvegardes |
| `library.sync.migration.body` | QCMCam va convertir vos groupes, QCM et statistiques pour que vous puissiez les retrouver sur vos différents ordinateurs. Vos anciennes sauvegardes sont conservées. Aucune donnée ne sera supprimée. |
| `library.sync.migration.cta` | Mettre à jour maintenant |
| `library.sync.migration.later` | Plus tard |
| `library.sync.migration.counts` | Groupes : {groups} · Élèves : {students} · QCM : {qcms} · Sessions : {sessions} |
| `library.sync.migration.mergeNotice` | Tout sera fusionné avec ce qui existe déjà. En cas de doublon, les deux versions seront conservées. |
| `library.sync.migration.progress.title` | Migration en cours… |
| `library.sync.migration.done.title` | Migration terminée |
| `library.sync.migration.done.body` | Vos groupes, QCM et statistiques sont prêts. Vos anciennes sauvegardes sont conservées. |
| `library.sync.migration.done.close` | Fermer |
| `library.sync.migration.error.body` | La migration n’a pas pu aller au bout. Aucune donnée n’a été supprimée. Vos anciennes sauvegardes sont intactes. |
| `library.sync.migration.error.retry` | Réessayer |
| `library.sync.merge.done.title` | Fusion terminée |
| `library.sync.merge.done.body` | Aucune donnée supprimée hors suppressions volontaires. Les doublons éventuels ont été conservés. |
| `library.sync.noCommon.confirm` | Aucun élément en commun : tout sera ajouté à côté de vos données. |
| `library.backup.full.save` / `.restore` | Sauvegarde complète / Restaurer une sauvegarde complète |
