# Spec — Bibliothèque commune de QCM sur Nextcloud (lecture seule)

> **Historique.** Cette spec décrit la version d'origine, limitée à Nextcloud.
> L'ouverture à tout serveur WebDAV autorisé et aux dépôts publics
> GitHub/GitLab (module `src/lib/ts/services/library/`, proxy PHP inchangé
> mais liste blanche étendue via `proxy/webdavhosts.php`) est documentée dans
> `docs/superpowers/specs/2026-08-19-bibliotheques-multi-fournisseurs-design.md`,
> la spec de conception à jour.

## Objectif

Permettre au professeur de parcourir une ou plusieurs bibliothèques de QCM
hébergées sur des partages publics Nextcloud (instances Apps Éducation,
« nuage »), de prévisualiser un QCM, et de l'importer dans sa bibliothèque
personnelle locale.

## Contexte et contraintes

- Application front-end Svelte + TypeScript (q2.qcmcam.net), pas de compte
  utilisateur, données personnelles stockées localement (RGPD by design).
- Format de QCM : JSON `qcmcam2` (objet `{ qcm, type, questions }`,
  contenus de questions en HTML avec LaTeX `math-tex`). Extension observée :
  `.txt` ou `.json` — l'import doit accepter les deux et valider par le
  champ `type === "qcmcam2"`, pas par l'extension.
- Accès Nextcloud : WebDAV des partages publics
  (`https://<instance>/public.php/webdav/`, Basic auth avec le token du
  partage en username, mot de passe vide pour un partage public).
- **CORS confirmé bloquant** (PROPFIND testé) → passage obligatoire par un
  proxy PHP hébergé sur qcmcam.net.
- Réseaux de collège filtrés : toutes les requêtes partent du navigateur
  vers qcmcam.net (déjà accessible), le proxy sort vers les instances nuage.

## Architecture

### Proxy PHP (nouveau, côté hébergement qcmcam.net)

`proxy/nextcloud.php` :

- Reçoit : méthode WebDAV souhaitée (PROPFIND profondeur 1 / GET), URL de
  l'instance, token du partage, chemin relatif du fichier ou dossier.
- Relaye vers `https://<instance>/public.php/webdav/<chemin>` avec le
  Basic auth reconstruit côté serveur.
- Renvoie la réponse avec en-têtes CORS pour q2.qcmcam.net.
- **Liste blanche d'instances** : uniquement les domaines
  `*.apps.education.fr` (et liste configurable), pour ne pas être un proxy
  ouvert.
- Purement de passage : aucun stockage, aucun log du contenu ni des tokens.
- Limites : taille de réponse plafonnée (ex. 2 Mo), timeout court (10 s),
  méthodes limitées à PROPFIND et GET (pas d'écriture pour cette
  fonctionnalité).

### Front-end

- Module `nextcloudClient.ts` : encapsule les appels au proxy.
  - `listFolder(share, path)` → parse le XML PROPFIND (DOMParser) →
    `Array<{ name, path, isFolder, size, lastModified }>`
  - `getFile(share, path)` → texte brut → validation JSON qcmcam2
- Composant `LibraryBrowser.svelte` : navigateur de fichiers.
  - Fil d'Ariane pour la navigation dans les dossiers.
  - Dossiers d'abord, puis fichiers, tri alphabétique naturel.
  - Seuls les fichiers ressemblant à des QCM sont cliquables
    (`.txt`/`.json`) ; les autres sont grisés.
- Prévisualisation : au clic sur un fichier, récupération + affichage
  read-only du QCM (titre, liste des questions et réponses, réutiliser le
  rendu de questions existant). Bouton « Ajouter à ma bibliothèque ».
- Import : à l'ajout, régénérer `_uniqueId` (éviter les collisions si le
  QCM est réimporté après modification) et enregistrer via le mécanisme
  de bibliothèque personnelle existant.

### Configuration des bibliothèques

- Liste de bibliothèques préconfigurées livrée avec l'application
  (JSON statique : nom affiché, instance, token du partage).
- Possibilité pour l'utilisateur d'ajouter une bibliothèque par collage
  d'un lien de partage Nextcloud (parsing : instance + token extraits de
  l'URL `https://<instance>/s/<token>`), persistée localement.

## Parcours utilisateur

1. Menu « Bibliothèques » → liste des bibliothèques (préconfigurées +
   ajoutées par l'utilisateur).
2. Clic sur une bibliothèque → navigateur de fichiers (racine du partage).
3. Navigation dans les dossiers, clic sur un fichier QCM → prévisualisation.
4. « Ajouter à ma bibliothèque » → confirmation, le QCM apparaît dans la
   bibliothèque personnelle, utilisable comme un QCM créé localement.

## Gestion des erreurs

- Partage supprimé / token invalide (401/404 Nextcloud) : message clair
  « Cette bibliothèque n'est plus accessible ».
- Fichier non conforme (JSON invalide ou `type !== "qcmcam2"`) : message
  « Ce fichier n'est pas un QCM compatible » sans casser la navigation.
- Proxy injoignable : message réseau + suggestion de réessayer.

## Sécurité / RGPD

- Aucune donnée personnelle ne transite : uniquement des contenus de QCM
  publics et des tokens de partages publics.
- Le proxy n'accepte que les instances en liste blanche et ne journalise
  rien du contenu.
- Mention dans la page vie privée : les consultations de bibliothèques
  passent par le serveur qcmcam.net (relais technique sans conservation).

## Critères de done

- [ ] Navigation complète dans un partage réel Apps Éducation (dossiers
      imbriqués, fichiers mixtes).
- [ ] Prévisualisation fidèle d'un QCM avec HTML riche et LaTeX.
- [ ] Import → le QCM est utilisable en session de vote immédiatement.
- [ ] Comportements d'erreur ci-dessus vérifiés (token révoqué, fichier
      non conforme, proxy coupé).
- [ ] Le proxy refuse une instance hors liste blanche et une méthode
      autre que PROPFIND/GET.

## Questions ouvertes

- Où et comment est stockée la bibliothèque personnelle actuelle
  (localStorage ? IndexedDB ?) — à documenter dans CLAUDE.md, l'import
  doit s'y intégrer sans nouveau mécanisme.
- Cache : faut-il mettre en cache la liste des fichiers (sessionStorage,
  TTL court) pour éviter de re-lister à chaque navigation ? Proposition :
  oui, TTL 5 min, bouton de rafraîchissement manuel.
- Hébergement du proxy : PHP version et contraintes de l'hébergement
  qcmcam.net à vérifier (cURL disponible ?).
