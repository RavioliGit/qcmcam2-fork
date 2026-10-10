// Sondage anonyme — pages anonyme.html (poste) et anonyme-scan.html
// (smartphone), voir CLAUDE.md. Langue de référence (source complète).
//
// Les boutons du téléphone n'affichent qu'une icône : les clés anonyme.scan.btn.*
// alimentent leur title/aria-label, pas un libellé visible.
export default {
  // Titre des deux pages, à côté du logo : le mot QCMCam serait une redite du
  // logo lui-même.
  'anonyme.title': 'Anonyme',
  'anonyme.language.label': 'Langue',
  // Lien vers ?view=marker de l'appli enseignant (la page qui affiche et imprime
  // les cartes-réponses) : ces deux pages sont utilisables sans jamais passer par
  // l'appli, il faut donc un chemin direct vers les cartes à distribuer.
  'anonyme.cards': 'Cartes de vote',

  'anonyme.settings.anonymous': 'Vote anonyme',
  'anonyme.settings.anonymous.help': 'Les numéros des cartes ne sont affichés nulle part.',
  'anonyme.settings.participants': 'Participants',
  'anonyme.settings.questions': 'Questions',
  'anonyme.settings.questions.zeroHelp': '0 : les résultats sont oubliés à chaque question.',
  'anonyme.settings.camera': 'Caméra',
  'anonyme.settings.camera.none': 'Aucune caméra',
  'anonyme.settings.camera.refresh': 'Rechercher les caméras',
  'anonyme.settings.resolution': 'Résolution',
  'anonyme.settings.resolution.max': 'Maximale',
  'anonyme.settings.remoteScan': 'Scan par smartphone',
  'anonyme.settings.remoteScan.help': 'Scannez ce QR code avec un téléphone pour lui confier la lecture des cartes.',
  'anonyme.settings.remoteScan.stop': 'Arrêter le scan par smartphone',

  'anonyme.zone.camera': 'Caméra',
  'anonyme.zone.voters': 'Votes reçus',
  'anonyme.zone.stats': 'Réponses',

  'anonyme.status.voted': '{count} / {total} ont voté',
  'anonyme.status.waiting': 'Scan à l’arrêt',
  'anonyme.status.scanning': 'Scan en cours…',
  'anonyme.status.complete': 'Tous les votes sont arrivés — arrêt dans quelques secondes.',
  'anonyme.status.phoneMode': 'Lecture assurée par le smartphone connecté.',

  'anonyme.question.label': 'Question {n}',
  'anonyme.question.empty': 'Aucun résultat pour cette question.',

  'anonyme.stats.total': '{count} réponses',
  'anonyme.stats.empty': 'Aucune réponse pour l’instant.',

  'anonyme.btn.start': 'Démarrer',
  'anonyme.btn.stop': 'Arrêter',
  'anonyme.btn.stats': 'Statistiques',
  'anonyme.btn.next': 'Question suivante',
  'anonyme.btn.reset': 'Nouvelle question',
  'anonyme.btn.prev': 'Question précédente',

  'anonyme.error.camera': 'Impossible de démarrer la caméra.',
  'anonyme.error.noCamera': 'Aucune caméra détectée : branchez une webcam, ou confiez la lecture à un smartphone.',

  'anonyme.scan.permission': 'Autoriser la caméra',
  'anonyme.scan.permission.help': 'La caméra sert uniquement à lire les cartes, rien n’est envoyé ni enregistré.',
  'anonyme.scan.scanQr': 'Scanner un QR code',
  'anonyme.scan.aimQrCode': 'Visez le QR code affiché sur l’ordinateur.',
  'anonyme.scan.participants': 'Participants',
  'anonyme.scan.questions': 'Questions',
  'anonyme.scan.start': 'Démarrer',
  'anonyme.scan.connecting': 'Connexion…',
  'anonyme.scan.connected': 'Connecté',
  'anonyme.scan.disconnectedReconnecting': 'Connexion perdue, nouvelle tentative…',
  'anonyme.scan.rejected': 'Un autre téléphone est déjà connecté à cet ordinateur.',
  'anonyme.scan.cameraError': 'Accès à la caméra refusé ou impossible.',
  'anonyme.scan.connectError': 'Connexion à l’ordinateur impossible.',
  'anonyme.scan.standalone': 'Mode autonome',
  'anonyme.scan.question': 'Question {n}',
  'anonyme.scan.review': 'Résultats de la question {n} — scan en pause',
  'anonyme.scan.missingPlural': '{count} cartes manquantes',
  'anonyme.scan.complete': 'Toutes les cartes sont lues',
  'anonyme.scan.waitingStart': 'En attente du démarrage sur l’ordinateur.',
  'anonyme.scan.btn.stats': 'Statistiques',
  'anonyme.scan.btn.next': 'Question suivante',
  'anonyme.scan.btn.newQuestion': 'Nouvelle question',
  'anonyme.scan.btn.back': 'Retour aux réglages',
  'anonyme.scan.language': 'Langue',
  'anonyme.scan.arucoSet': 'Cartes',
  'anonyme.scan.hint': 'Astuce : {instructions}',
  'anonyme.scan.hint.ios': 'Partager ▸ Sur l’écran d’accueil pour retrouver cette page en un geste.',
  'anonyme.scan.hint.android': 'Menu ⋮ ▸ Ajouter à l’écran d’accueil pour retrouver cette page en un geste.',
  'anonyme.scan.hint.generic': 'ajoutez cette page à vos favoris pour la retrouver facilement.',
  'anonyme.scan.closeHint': 'Fermer l’astuce'
}
