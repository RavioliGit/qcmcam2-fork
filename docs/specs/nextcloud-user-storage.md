# Spec — Stockage personnel de l'utilisateur sur Nextcloud (partage protégé)

## Objectif

Permettre à un professeur d'héberger ses propres QCM dans un dossier
Nextcloud qu'il contrôle (son « nuage » Apps Éducation), partagé par lien
avec mot de passe et droit de dépôt/modification, afin de :

- retrouver ses QCM depuis n'importe quel poste (domicile, salle de classe) ;
- sauvegarder/synchroniser sans qu'aucune donnée ne soit stockée sur
  qcmcam.net.

## Dépendances

- S'appuie sur la couche de la fonctionnalité « bibliothèque commune » :
  même proxy PHP, même module `nextcloudClient.ts`, étendus à l'écriture.
- À implémenter APRÈS la bibliothèque commune.

## Différences avec la bibliothèque commune

| | Bibliothèque commune | Stockage personnel |
|---|---|---|
| Authentification | token seul | token + mot de passe du partage |
| Droits | lecture seule | lecture + écriture (PUT), suppression (DELETE) |
| Nature | contenu public | données de l'utilisateur |

## Architecture

### Extension du proxy PHP

- Méthodes autorisées étendues : PROPFIND, GET, PUT, DELETE, MKCOL
  (création de dossier).
- Le mot de passe du partage est transmis par le front dans un en-tête
  dédié, reconstruit en Basic auth `token:motdepasse` côté proxy.
- Jamais de log du mot de passe ; HTTPS de bout en bout.
- Taille d'upload plafonnée (ex. 2 Mo par fichier, cohérent avec la
  taille réelle des QCM).

### Front-end

- Écran « Mon espace Nextcloud » :
  - Configuration : collage du lien de partage + saisie du mot de passe.
  - Test de connexion immédiat (PROPFIND) avec retour clair
    (succès / mauvais mot de passe / partage sans droit d'écriture —
    détectable par un PUT de fichier témoin `.qcmcam-test` supprimé
    ensuite).
- Gestion du secret :
  - Par défaut : mot de passe conservé en `sessionStorage` (perdu à la
    fermeture de l'onglet).
  - Option explicite « Retenir sur cet appareil » → `localStorage`, avec
    avertissement (poste partagé en salle des profs).
  - Le lien de partage (sans le mot de passe) peut être retenu dans tous
    les cas.
- Opérations :
  - Lister ses QCM distants (réutilise `LibraryBrowser` en mode écriture).
  - « Envoyer vers mon nuage » depuis la bibliothèque personnelle locale
    (PUT du JSON, nom de fichier dérivé du `_name` slugifié + `.json`).
  - « Récupérer » depuis le nuage vers la bibliothèque locale (même
    parcours que l'import de la bibliothèque commune).
  - Suppression d'un fichier distant avec confirmation.
  - Écrasement : si un fichier du même nom existe, demander
    (remplacer / dupliquer avec suffixe).

## Parcours utilisateur type

1. Le prof crée un dossier sur son nuage, le partage par lien avec mot de
   passe et droit de modification (procédure documentée dans l'aide, avec
   captures).
2. Dans qcmcam : « Mon espace Nextcloud » → colle le lien, saisit le mot
   de passe → test automatique → connecté.
3. Il envoie ses QCM locaux vers le nuage, ou récupère sur un autre poste
   ceux déjà déposés.

## Sécurité / RGPD

- Les QCM de l'utilisateur ne transitent par qcmcam.net (proxy) qu'en
  passage, sans conservation — à mentionner dans la page vie privée.
- Le mot de passe ne quitte le navigateur que vers le proxy en HTTPS et
  n'est jamais journalisé.
- Documentation utilisateur : recommander un mot de passe dédié au
  partage (pas le mot de passe du compte nuage — le partage par lien
  n'expose de toute façon pas le compte).

## Critères de done

- [ ] Cycle complet sur une instance réelle : config → envoi d'un QCM →
      récupération sur un autre navigateur → session de vote.
- [ ] Mauvais mot de passe et partage en lecture seule correctement
      détectés et expliqués à l'utilisateur.
- [ ] Comportement d'écrasement vérifié.
- [ ] Le mot de passe n'apparaît ni dans les logs serveur ni dans les
      URLs (uniquement en-têtes).
- [ ] Fonctionne depuis le réseau du collège (proxy joignable, pas de
      dépendance directe aux instances nuage).

## Questions ouvertes

- Synchronisation : version 1 = opérations manuelles (envoyer/récupérer).
  Une synchro automatique (comparaison de dates de modification) est-elle
  souhaitable en v2 ?
- Multi-espaces : un seul espace personnel configurable en v1 suffit-il ?
  (Proposition : oui.)
