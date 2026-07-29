// Stats.svelte : historique des sessions, filtres, export CSV, création de
// note à partir de sessions combinées — voir docs/specs/i18n.md.
// Langue de référence (source complète).
export default {
  'stats.title': 'Dernières sessions de QCM',
  'stats.filter.label': 'Filtrer par groupe : ',
  'stats.filter.all': 'Tous les groupes',
  'stats.toolbar.export': 'Exporter',
  'stats.toolbar.createNote': 'Créer une note',
  'stats.toolbar.delete': 'Supprimer',

  // Liste des sessions (grille CSS)
  'stats.table.selectAllTitle': 'Tout sélectionner',
  'stats.table.header.number': 'N°',
  'stats.table.header.date': 'Date',
  'stats.table.header.group': 'Groupe',
  'stats.table.header.section': 'Section',
  'stats.table.header.qcm': 'QCM',
  'stats.session.exportTitle': 'Exporter pour tableur',
  'stats.session.deleteTitle': 'Supprimer la session',
  'stats.session.deleteConfirm': 'Voulez-vous supprimer la session {id} ?',
  'stats.group.unknown': 'Groupe inconnu',
  'stats.group.subgroupsSuffix': ' (sous-groupes)',
  'stats.qcm.noSection': 'Sans section',

  // Détail d'une session (tableau des résultats, DOM + export CSV)
  'stats.detail.title': 'QCM {mode}',
  'stats.detail.participant': 'Participant',
  'stats.detail.questionHeader': 'Q{n}',
  'stats.detail.scores': 'Scores',
  'stats.detail.goodAnswers': 'Bonnes réponses',
  'stats.detail.na': 'N/A',

  // Export CSV (session unique ou sélection multiple)
  'stats.export.singleFilename': 'Session-{id}-resultats.csv',
  'stats.export.multiFilename': 'Sessions-{ids}-resultats.csv',
  'stats.export.sessionNotFound': 'Session {id} introuvable',
  'stats.export.sessionBlockLabel': 'Session {id}',
  'stats.export.selectToExport': 'Sélectionnez au moins une session à exporter.',
  'stats.export.selectToDelete': 'Sélectionnez au moins une session à supprimer.',
  'stats.export.confirmDeleteSelected': 'Voulez-vous supprimer les {count} session(s) sélectionnée(s) ?',

  // Création de note à partir de sessions sélectionnées
  'stats.note.selectToCreate': 'Sélectionnez au moins une session pour créer une note.',
  'stats.note.multipleGroupsError': 'La session {id} concerne plusieurs groupes : sélectionnez uniquement des sessions à groupe unique pour créer une note.',
  'stats.note.mismatchedGroupsError': 'Les sessions sélectionnées ne correspondent pas toutes au même groupe.',
  'stats.note.studentHeader': 'Élève',
  'stats.note.rawHeader': 'Note brute',
  'stats.note.gradeHeader': 'Note (/{target})',
  'stats.note.abs': 'ABS',
  'stats.note.filename': 'Note-{group}.csv',
  'stats.note.modalTitle': 'Créer une note — {group}',
  'stats.note.targetLabel': 'Note sur',
  'stats.note.downloadCsv': 'Télécharger le csv',
  'stats.note.close': 'Fermer'
}
