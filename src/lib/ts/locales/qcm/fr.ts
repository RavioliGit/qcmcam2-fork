// Domaine "qcm" : liste/sélection des QCM, éditeur classique, éditeur
// Markdown, import, modal d'attente — voir docs/specs/i18n.md. Langue de
// référence (source complète).
//
// Note : la constante LEGEND de QCMEditionMarkdown.svelte (aide-mémoire de
// syntaxe Markdown affiché en filigrane dans l'éditeur : timer=, zoom=,
// shuffle=, disposition=, colored, - [ ]/- [x], $...$) n'est volontairement
// PAS traduite ici — c'est la syntaxe technique du format de fichier
// (parsée par markdownQcm.ts), qui doit rester identique dans toutes les
// langues pour ne pas casser les QCM .md existants.
export default {
  // QCMSelection.svelte
  'qcm.selection.commandsLabel': 'Commandes :',
  'qcm.selection.createQcm': 'Créer un QCM',
  'qcm.selection.createMarkdownQcm': 'Créer un QCM (Markdown)',
  'qcm.selection.importQcm': 'Importer des QCM',
  'qcm.selection.download': 'Télécharger',
  'qcm.selection.upload': 'Envoyer',
  'qcm.selection.uploadProgress': 'Envoi… ({done}/{total})',
  'qcm.selection.confirmSendToBackup': 'Envoyer {count} QCM vers votre dossier de sauvegarde ?',
  'qcm.selection.backupBatchSent': '{count} QCM envoyés vers votre dossier de sauvegarde.',
  'qcm.selection.backupBatchPartial': '{count} QCM envoyés. Échec pour : {failed}.',
  'qcm.selection.deleteQcms': 'Supprimer',
  'qcm.selection.myQuestionnaires': 'Mes questionnaires',
  'qcm.selection.sortTitle': 'Tri des QCM',
  'qcm.selection.displayTitle': 'Affichage des QCM',
  'qcm.selection.addSectionTitle': 'Ajouter une section',
  'qcm.selection.renameSectionTitle': 'Renommer la section',
  'qcm.selection.deleteSectionTitle': 'Supprimer la section',
  'qcm.selection.noSection': 'Sans section',
  'qcm.selection.newSectionPrompt': 'Nom de la nouvelle section :',
  'qcm.selection.renameSectionPrompt': 'Nouveau nom de la section :',
  'qcm.selection.confirmDeleteSection': 'Voulez-vous supprimer cette section ?\nLes QCM qu\'elle contient seront déplacés dans "{noSection}".',
  'qcm.selection.addSubsectionTitle': 'Ajouter une sous-section',
  'qcm.selection.moveSectionTitle': 'Ranger cette section dans…',
  'qcm.selection.rootSection': 'Section racine',
  'qcm.selection.newSubsectionPrompt': 'Nom de la nouvelle sous-section :',
  'qcm.selection.collapseSectionTitle': 'Replier la section',
  'qcm.selection.expandSectionTitle': 'Déplier la section',
  'qcm.selection.confirmDeleteSectionWithChildren': 'Voulez-vous supprimer cette section et ses {count} sous-section(s) ?\nLes QCM qu\'elles contiennent seront déplacés dans "{noSection}".',
  'qcm.selection.confirmDeleteAll': 'Voulez-vous supprimer tous les QCM ?',
  'qcm.selection.confirmDeleteSelected': 'Voulez-vous supprimer les QCM sélectionnés ?',

  // QCMSelectionLine.svelte / QCMSelectionCard.svelte (composants jumeaux, mêmes textes)
  'qcm.selection.errorLoadQcm': 'Erreur lors du chargement du QCM',
  'qcm.selection.errorNoBackupFolder': 'Configurez d\'abord votre dossier de sauvegarde dans « Bibliothèques ».',
  'qcm.selection.errorBackupPasswordMissing': 'Reconnectez-vous à votre dossier de sauvegarde dans « Bibliothèques » (mot de passe non mémorisé).',
  'qcm.selection.backupSent': 'QCM « {name} » envoyé vers votre dossier de sauvegarde ({filename}).',
  'qcm.selection.errorBackupSend': "Impossible d'envoyer ce QCM vers votre dossier de sauvegarde.",
  'qcm.selection.confirmDeleteQcm': 'Vous allez supprimer le QCM \n{title}\nConfirmez-vous ?',
  'qcm.selection.markdownBadge': 'QCM Markdown',
  'qcm.selection.alreadyBackedUp': 'Déjà présent dans votre dossier de sauvegarde',
  'qcm.selection.actions.edit': 'Modifier',
  'qcm.selection.actions.duplicate': 'Dupliquer',
  'qcm.selection.actions.export': 'Exporter',
  'qcm.selection.actions.sendToBackup': 'Envoyer vers mon dossier de sauvegarde',
  'qcm.selection.actions.delete': 'Supprimer',
  'qcm.selection.actions.moveToSection': 'Déplacer vers une section',

  // ModalQCMImport.svelte
  'qcm.import.title': 'Import de QCM',
  'qcm.import.fileLabel': "Fichier à importer depuis l'ordinateur",
  'qcm.import.fileButton': 'Fichier…',
  'qcm.import.fileFormats': 'QCMCam v1/v2, Markdown ou Aiken',
  'qcm.import.onlineLabel': 'Fichier en ligne',
  'qcm.import.onlinePlaceholder': "Coller l'adresse internet du fichier",
  'qcm.import.pasteLabel': 'Contenu de fichier copié/collé',
  'qcm.import.pastePlaceholder': 'Coller ici les données',
  'qcm.import.footerLink': 'Importer des QCM ?',
  'qcm.import.namePrompt': 'Donnez un nom au QCM :',
  'qcm.import.defaultName': 'QCM importé',
  'qcm.import.errorImport': "Erreur d'import",
  'qcm.import.errorLoad': 'Erreur de chargement',
  'qcm.import.errorFormat': 'Erreur de format de fichier',

  // QCMEdition.svelte
  'qcm.edition.backToList': 'Retour à la liste',
  'qcm.edition.selectQcmPlaceholder': 'Sélectionner un QCM...',
  'qcm.edition.selectPrompt': 'Sélectionner/Créer/Charger un qcm<br> pour voir et éditer ses questions',
  'qcm.edition.qcmNotFound': '?! Questionnaire non trouvé !?',
  'qcm.edition.addQuestion': 'Ajouter une question',
  'qcm.edition.confirmDeleteQcm': 'Vous êtes sur le point de supprimer le QCM.\nConfirmer ?',
  'qcm.edition.questionNumber': 'Question n°{number}',
  'qcm.edition.confirmDeleteQuestion': 'Supprimer la question {number} ?',
  'qcm.edition.cancelCopyTitle': 'Annuler la copie de question',
  'qcm.edition.copyQuestionTitle': 'Copier la question',
  'qcm.edition.cutQuestionTitle': 'Couper la question',
  'qcm.edition.pasteBeforeTitle': 'Coller la question avant',
  'qcm.edition.pasteAfterTitle': 'Coller la question après',
  'qcm.edition.layout.label': 'Disposition',
  'qcm.edition.layout.classic': ' liste de texte',
  'qcm.edition.layout.imageAbove': ' Image au-dessus',
  'qcm.edition.layout.imageAside': ' Image à gauche',
  'qcm.edition.layout.imagesInAnswers': ' Images dans les réponses',
  'qcm.edition.layout.answerWithoutContent': ' Réponses vides',
  'qcm.edition.question.shuffleTitle': 'Mélange l’ordre des réponses',
  'qcm.edition.question.shuffleLabel': 'Mélanger',
  'qcm.edition.question.multipleAnswerLabel': 'Réponse multiple',
  'qcm.edition.question.secondsUnit': 's.',
  'qcm.edition.question.durationUnlimited': '0 = illimité',
  'qcm.edition.move.label': 'Déplacer',
  'qcm.edition.move.toTop': ' en premier',
  'qcm.edition.move.up': ' monter',
  'qcm.edition.move.down': ' descendre',
  'qcm.edition.move.toBottom': ' en dernier',
  'qcm.edition.addAnswer': 'Ajouter une réponse',
  'qcm.edition.showCorrectAnswers': 'Colorer les réponses correctes',
  'qcm.edition.coloredAnswers': 'Colorer les réponses',
  'qcm.edition.defaultColor': 'Défaut',

  // QCMEditionMarkdown.svelte
  'qcm.markdown.unsavedChanges': 'Modifications non enregistrées',
  'qcm.markdown.saving': 'Enregistrement…',
  'qcm.markdown.save': 'Enregistrer',
  'qcm.markdown.placeholder.qcmName': 'Nom du QCM',
  'qcm.markdown.placeholder.question': 'Ma première question ?',
  'qcm.markdown.placeholder.wrongAnswer': 'Réponse fausse',
  'qcm.markdown.placeholder.correctAnswer': 'Réponse correcte',

  // question.ts (modèle, alert() unique)
  'qcm.question.tooManyAnswers': 'Attention, il y a déjà 4 réponses enregistrées\nPenser à en supprimer !',

  // ModalWaitAction.svelte
  'qcm.waitAction.loadingAlt': 'Chargement'
}
