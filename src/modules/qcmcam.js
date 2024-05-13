import display from './display.js';
import { storage } from './services/storage.js';
import utils from './services/utils.js';
import Group from './models/group.js';
import language from './services/language.js';
import QcmsList from './models/qcmsList.js';
import Qcm from './models/qcm.js';
import slider from './services/slider.js';
import detection from './services/markerdetection.js';
/* TODO :
  [] gérer les boutons d'édition d'un participant
  [] gérer les boutons de gestion de groupes
  [] gérer les boutons de gestion de QCM
  [] ajout manuel d'un participant
  [] suppression d'un QCM
  [] suppression d'un groupe
  [] permettre d'ajouter des QCM manuellement
  [] réfléchir à l'utilité du bouton save (on peut enregistrer automatiquement)
  [] permettre de télécharger en un seul fichier QCMs et Utilisateurs
  [] permettre de faire des catégories dans le menu des QCM
  [x] Intégrer Katex
  ...
*/
language.getNavigatorLanguage();
let groups = [];
const qcms = new QcmsList();
if (storage.isAvailable()) {
    storage.db.get('store_data', 'QCMCamGroups')
        .then((item) => {
        groups = Group.remake(item.data);
    })
        .catch(() => {
        console.log('Pas de groupes');
    });
    storage.db.get('store_data', 'QCMCamQcms')
        .then((item) => {
        qcms.list = QcmsList.remake(item.data);
    })
        .catch(() => {
        console.log('Pas de Qcms');
    });
}
window.onresize = () => { display.setQuestionFontSize(); display.setQCMQuestionFontSize(); };
/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = ['start', 'markers', 'openusage', 'qcm', 'groups', 'statistics'];
const modals = ['import-groups', 'connect', 'newuser', 'import-qcm', 'settings'];
for (const i of tabs) {
    const elem = document.getElementById('btn-' + i);
    if (elem !== null) {
        elem.onclick = () => {
            display.showTab('qm-' + i);
            document.querySelectorAll('.navbar-item').forEach(el => { el.classList.remove('is-active'); });
            elem.classList.add('is-active');
            if (i === 'groups') {
                // check group list
                display.GroupList(groups);
            }
            else if (i === 'qcm') {
                display.QCMList(qcms);
            }
            else if (i === 'openusage') {
                slider.checkUsageButtons();
                display.cameraInterface(slider.params());
            }
            else if (i === 'statistics') {
                display.statisticsDisplay();
            }
        };
    }
}
for (const modal of modals) {
    utils.DOM.addAction('btn-' + modal, 'click', () => { display.showModal('qm-' + modal); });
}
utils.DOM.addAction('newuserToCreate', 'click', () => { display.showTab('qm-newuser'); });
utils.DOM.addAction('btn-open-start-qcm', 'click', () => { display.QCMCamOptions(groups, qcms).catch(err => { console.log(err); }); });
utils.DOM.addAction('close-show', 'click', () => { display.hideQCMCamShow(); });
const importQCMFile = document.getElementById('import-qcm-file');
if (importQCMFile !== null)
    importQCMFile.onchange = (event) => { openQCMFile(qcms, event); };
const switchShowCorrectAnswers = utils.DOM.getById('switchShowCorrectAnswers');
if (switchShowCorrectAnswers !== null) {
    switchShowCorrectAnswers.checked = false;
    switchShowCorrectAnswers.onclick = () => { utils.DOM.toggleClass('questions-list', 'showCorrectAnswers'); };
}
const switchIsQCMColored = utils.DOM.getById('switchIsQCMColored');
if (switchIsQCMColored !== null) {
    switchIsQCMColored.onclick = () => {
        if (switchIsQCMColored.checked)
            document.querySelectorAll('.question').forEach(element => { element.classList.add('colored'); });
        else
            document.querySelectorAll('.question').forEach(element => { element.classList.remove('colored'); });
    };
}
utils.DOM.addAction('btn-add-qcm', 'click', () => { const qcm = new Qcm('Titre', 'qcmcam2'); const question = qcm.createQuestion('Question 1'); question.save(); qcms.list.push([qcm.id, qcm.name, qcm.questionsList[0]]); display.QCMQuestionsList(qcm.name, qcm, qcms, qcms.list.length - 1); });
utils.DOM.addAction('btn-download-qcms', 'click', () => { qcms.export().then(blob => { utils.file.download(blob, 'qcmcam-liste-des-qcm.txt'); }).catch(err => { console.log(err); }); });
utils.DOM.addAction('btn-edit-qcm-name', 'click', display.QCMNameEdit);
utils.DOM.addAction('btn-validate-edit-qcm-name', 'click', () => { display.QCMValidateNameEdit(qcms); });
utils.DOM.addAction('btn-cancel-edit-qcm-name', 'click', display.QCMCancelNameEdit);
utils.DOM.addAction('btn-qcm-delete', 'click', () => { display.QCMDelete(qcms); });
utils.DOM.addAction('btn-add-group', 'click', () => { const group = new Group('Nom'); groups.push(group); display.GroupStudentsList('Nom', groups); });
utils.DOM.addAction('btn-download-groups', 'click', () => { utils.file.download(new Blob([JSON.stringify(groups, null, 2)], { type: 'application/json' }), 'groupes.txt'); });
const importGroupFile = document.getElementById('import-groups-file');
if (importGroupFile !== null)
    importGroupFile.onchange = (event) => { openGroupsFile(event); };
const importGroupText = utils.DOM.getById('import-groups-text');
if (importGroupText !== null)
    importGroupText.oninput = (event) => { if (event.target !== null)
        display.GroupImportString(event.target.value, groups); };
const closeModalElements = document.querySelectorAll('.closebutton, .modal-background');
for (const $close of closeModalElements) {
    const $target = $close.closest('.modal');
    if ($target !== null)
        $close.onclick = () => { display.hideModal($target); };
}
// Fenêtre de configuration du diaporama
utils.DOM.addAction('btn-start-qcm', 'click', () => { display.startQCM(groups); });
utils.DOM.addAction('btn-slide-playPause', 'click', () => { display.startDetection(); });
utils.DOM.addAction('btn-slide-next', 'click', () => { display.nextQuestion(); });
utils.DOM.addAction('btn-slide-stop', 'click', () => { display.stopDetection(); });
utils.DOM.addAction('btn-slide-stats', 'click', () => { display.displayStatsOfAnswers(); });
utils.DOM.addAction('btn-slide-goodAnswer', 'click', () => { display.showGoodAnswer(); });
utils.DOM.addAction('btn-tab-form', 'click', () => { display.showQuestionTab('form'); });
utils.DOM.addAction('btn-tab-markdown', 'click', () => { display.showQuestionTab('markdown'); });
// réglages
// change markersType
utils.DOM.addAction('model0', 'click', () => { detection.setMarkersType('p4'); });
utils.DOM.addAction('model1', 'click', () => { detection.setMarkersType('p3'); });
utils.DOM.addAction('model2', 'click', () => { detection.setMarkersType('p4n'); });
if (storage.isAvailable()) {
    const result = await storage.db.get('store_settings', 'markertype');
    if (result !== undefined) {
        utils.forms.checkRadioValue('markermodel', result.data);
    }
}
utils.DOM.addAction('showGoodAnswers', 'click', () => { display.showGoodAnswersOfStudents(); });
function openGroupsFile(event) {
    // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
    if (event.target !== null) {
        const input = event.target;
        const reader = new FileReader();
        reader.onload = function () {
            if (typeof reader.result === 'string') {
                const result = Group.import(reader.result, groups);
                if (result[1]) {
                    groups = result[0];
                    display.GroupList(groups);
                }
                else if (result[0] !== '') {
                    display.GroupImportString(result[0], groups);
                }
                else {
                    display.hideModal(document.getElementById('qm-import-groups'));
                }
            }
            //
        };
        if (input.files !== null) {
            const file = input.files[0];
            reader.readAsText(file);
        }
    }
}
function openQCMFile(qcms, event) {
    if (event.target !== null) {
        const importModalFoot = document.querySelector('#qcm-import-qcm .has-text-danger');
        const input = event.target;
        const reader = new FileReader();
        reader.onload = function () {
            if (typeof reader.result === 'string') {
                if (input.files !== null) {
                    const result = JSON.parse(reader.result);
                    if (result.uid !== undefined) {
                        if (qcms.importQcmList(reader.result, input.files[0].name)) {
                            utils.DOM.removeClass('qm-import-qcm', 'is-active');
                        }
                        else {
                            importModalFoot.innerText = 'Erreur d\'import';
                        }
                    }
                    else {
                        const qcm = qcms.importQcm(reader.result, input.files[0].name);
                        if (qcm !== undefined) {
                            display.QCMList(qcms);
                            display.QCMQuestionsList(qcm.name, qcm, qcms, qcms.list.length - 1);
                            qcms.save();
                            utils.DOM.removeClass('qm-import-qcm', 'is-active');
                        }
                        else if (importModalFoot !== null) {
                            importModalFoot.innerText = 'Erreur de format de fichier';
                        }
                    }
                }
            }
        };
        reader.onerror = function () {
            if (importModalFoot !== null) {
                importModalFoot.innerText = 'Erreur de chargement';
            }
            return false;
        };
        if (input.files !== null) {
            const file = input.files[0];
            reader.readAsText(file);
        }
    }
}
