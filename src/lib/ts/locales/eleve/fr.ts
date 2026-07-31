// Lecteur QCM autonome (élève) — voir CLAUDE.md. Langue de référence
// (source complète). Les erreurs de récupération Nextcloud réutilisent les
// clés du domaine library (library.error.*), déjà consommées par
// nextcloudClient.ts.
export default {
  'eleve.loading': 'Chargement du QCM…',
  'eleve.error.invalidLink': 'Lien invalide ou incomplet — vérifiez que vous avez bien copié le lien donné par votre enseignant.',

  'eleve.language.label': 'Langue',
  'eleve.landing.start': 'Commencer',
  'eleve.landing.historyTab': 'Historique',
  'eleve.landing.startTab': 'QCM',
  'eleve.landing.subtitle': 'Répondez aux questions ; votre score s\'affichera à la fin.',

  'eleve.quiz.questionCounter': 'Question {current} / {total}',
  'eleve.quiz.scoreSoFar': 'Score : {score} / {answered}',
  'eleve.quiz.validate': 'Valider',
  'eleve.quiz.next': 'Question suivante',
  'eleve.quiz.continue': 'Continuer',
  'eleve.quiz.finish': 'Voir mon score',

  'eleve.result.title': 'Résultat',
  'eleve.result.score': 'Score : {score} / {total}',
  'eleve.result.retry': 'Refaire ce QCM',
  'eleve.result.history': "Voir l'historique",

  'eleve.history.title': 'Historique des passages',
  'eleve.history.empty': 'Aucun passage enregistré sur cet appareil.',
  'eleve.history.retry': 'Refaire',
  'eleve.history.delete': 'Supprimer',
  'eleve.history.delete.confirm': 'Supprimer tout l\'historique de « {name} » ? Cette action est irréversible.',
  'eleve.history.expand': 'Voir tout ({count})',
  'eleve.history.collapse': 'Réduire',
  'eleve.history.back': 'Retour',
  'eleve.settings.tab': 'Réglages',
  'eleve.settings.title': 'Réglages',
  'eleve.settings.reset.text': "Supprime définitivement l'historique de tous les QCM passés sur cet appareil (scores, tentatives, rappels de révision). Nécessite une double validation.",
  'eleve.settings.reset.button': 'Effacer toutes les données',
  'eleve.settings.reset.confirm1': 'Voulez-vous vraiment supprimer TOUT votre historique de QCM sur cet appareil ? Cette action est irréversible.',
  'eleve.settings.reset.confirm2': 'Dernière confirmation : cet historique sera définitivement et irrémédiablement perdu. Continuer ?',
  'eleve.settings.reset.done': 'Toutes les données ont été effacées.',

  'eleve.history.offlineFallback': "Ce QCM n'est plus accessible en ligne — reprise à partir de la version enregistrée lors de votre dernier passage.",

  'eleve.history.reminder.overdue': '{stage} : tu devrais le refaire',
  'eleve.history.reminder.stage.0': 'J+1',
  'eleve.history.reminder.stage.1': 'J+7',
  'eleve.history.reminder.stage.2': 'J+1 mois',
  'eleve.history.reminder.stage.3': 'J+6 mois',
  'eleve.history.reminder.dueIn': 'à refaire dans {days} jours',
  'eleve.history.reminder.dueInOne': 'à refaire dans 1 jour'
}
