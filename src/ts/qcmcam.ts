import display from './display.js'
import { storage } from './services/storage.js'
import utils from './services/utils.js'
import Group from './models/group.js'
import language from './services/language.js'
import QcmsList from './models/qcmsList.js'
import Qcm from './models/qcm.js'
import slider from './services/slider.js'
// import detection from './services/markerdetection.js'

/* TODO :
  [] réfléchir à l'utilité du bouton save (on peut enregistrer automatiquement)
  [] permettre de télécharger en un seul fichier QCMs et Utilisateurs
  [] permettre de faire des catégories dans le menu des QCM
  ...
*/

language.getNavigatorLanguage()

let groups: Group[] = []
const qcms = new QcmsList()

if (storage.isAvailable()) {
  storage.db.store_groups.toArray()
    .then(async (result: Array<{ uid: number, data: Group }>) => {
      result.forEach((element: { uid: number, data: Group }) => {
        Group.remake(element.data, element.uid).then((group: Group) => {
          groups.push(group)
        }).catch(() => { console.log('Pb de chargement des groupes', element.uid) })
      })
    })
    .catch(() => {
      console.log('Pb de chargement des groupes')
    })

  storage.db.store_data.get('QCMCamQcms')
    .then((item: { data: QcmsList }) => {
      qcms.list = QcmsList.remake(item.data)
    })
    .catch(() => {
      console.log('Pas de Qcms')
    })

  // check if all QCM are in the list
  storage.db.store_qcms.each((item: { data: any }) => {
    // create qcm ids list from qcms.list
    const qcmIds = qcms.list.map((qcm) => { return qcm[0] })
    let nomoreQcms = true
    if (!qcmIds.includes(item.data._id)) {
      try {
        qcms.list = [ ...qcms.list, [ item.data._id, item.data._name, item.data._questionsList[0], item.data._questionsList.length ]]
        nomoreQcms = false
      } catch (err) {
        console.warn(err)
      }
    }
    if (!nomoreQcms) qcms.save()
  })

  storage.db.store_settings.get('config')
    .then((item: { data: any }) => {
      display.restoreSettings(item.data)
    })
    .catch(() => {
      console.log('Pas de config dans la base')
    })
}
window.onresize = () => { display.setQuestionFontSize(); display.setQCMQuestionFontSize() }

/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = [ 'start', 'markers', 'openusage', 'qcm', 'groups', 'statistics', 'diaporama-settings' ]
const modals = [ 'import-groups', 'connect', 'newuser', 'import-qcm', 'settings', 'gp-maker' ]
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => {
      display.showTab('qm-' + i)
      document.querySelectorAll('.navbar-item').forEach(el => { el.classList.remove('is-active') })
      elem.classList.add('is-active')
      if (i === 'groups') {
        // check group list
        display.GroupList(groups)
      } else if (i === 'qcm') {
        display.QCMList(qcms)
      } else if (i === 'openusage') {
        slider.checkUsageButtons()
        display.cameraInterface(slider.params())
      } else if (i === 'statistics') {
        display.statisticsDisplay(groups)
      }
    }
  }
}
for (const modal of modals) {
  if (modal !== 'gp-maker') {
    utils.DOM.addAction('btn-' + modal, 'click', () => { display.showModal('qm-' + modal) })
  } else {
    utils.DOM.addAction('btn-' + modal, 'click', () => {
      display.showModal('qm-gp-maker')
      display.createSubgroups(groups)
    })
  }
}
utils.DOM.addAction('newuserToCreate', 'click', () => { display.showTab('qm-newuser') })
utils.DOM.addAction('btn-open-start-qcm', 'click', () => { display.QCMCamOptions(groups, qcms).then(() => { display.showTab('qm-diaporama-settings') }).catch(err => { console.log(err) }) })
utils.DOM.addAction('close-show', 'click', () => { display.hideQCMCamShow() })
const importQCMFile = document.getElementById('import-qcm-file')
if (importQCMFile !== null) importQCMFile.onchange = (event) => { openQCMFile(qcms, event) }
const importQCMUrl = document.getElementById('import-qcm-url')
if (importQCMUrl !== null) importQCMUrl.oninput = (event) => { importOnlineFile(qcms, event) }
const importQCMText = document.getElementById('import-qcm-text')
if (importQCMText !== null) importQCMText.oninput = (event) => { importQCMFromText(qcms, event) }
const switchShowCorrectAnswers = utils.DOM.getById('switchShowCorrectAnswers') as HTMLInputElement
if (switchShowCorrectAnswers !== null) {
  switchShowCorrectAnswers.checked = false
  switchShowCorrectAnswers.onclick = () => { utils.DOM.toggleClass('questions-list', 'showCorrectAnswers') }
}
const switchIsQCMColored = utils.DOM.getById('switchIsQCMColored') as HTMLInputElement
if (switchIsQCMColored !== null) {
  switchIsQCMColored.onclick = () => {
    display.switchIsQCMColored(switchIsQCMColored.checked)
  }
}
utils.DOM.addAction('defaultColor0', 'click', () => { display.resetDefaultColors() })
for (let i = 1; i < 5; i++) {
  const colorsetter = utils.DOM.getById('defaultColor' + String(i)) as HTMLInputElement
  colorsetter.onchange = () => { display.setDefaultColor(i, colorsetter.value) }
}
utils.DOM.addAction('defaultColorEditor0', 'click', () => { display.setQCMDefaultColors() })
for (let i = 1; i < 5; i++) {
  const colorsetter = utils.DOM.getById('defaultColorEditor' + String(i)) as HTMLInputElement
  colorsetter.onchange = () => { display.setQCMAnswerColor(i, colorsetter.value) }
}

utils.DOM.addAction('btn-add-qcm', 'click', () => { const qcm = new Qcm('Titre', 'qcmcam2'); const question = qcm.createQuestion('<h3>Question 1</h3>'); question.addAnwser(''); question.addAnwser(''); question.save(); qcms.list.push([ qcm.id, qcm.name, qcm.questionsList[0], 1 ]); display.QCMQuestionsList(qcm.name, qcm, qcms, qcms.list.length - 1) })
utils.DOM.addAction('btn-download-qcms', 'click', () => { qcms.export().then(blob => { utils.file.download(blob, 'qcmcam-liste-des-qcm.txt') }).catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-qcm-delete', 'click', () => { display.QCMDelete(qcms) })

utils.DOM.addAction('btn-add-group', 'click', () => { const group = new Group('Nom'); group.init().then(() => { groups.push(group); display.GroupStudentsList(group.id, groups) }).catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-download-groups', 'click', () => { utils.file.download(new Blob([JSON.stringify(groups, null, 2)], { type: 'application/json' }), 'groupes.txt') })
const importGroupFile = document.getElementById('import-groups-file')
if (importGroupFile !== null) importGroupFile.onchange = (event) => { openGroupsFile(event) }
const importGroupText = utils.DOM.getById('import-groups-text')
if (importGroupText !== null) importGroupText.oninput = (event: Event) => { if ((event.target as HTMLInputElement).type === 'textarea' && importGroupText !== null) display.GroupImportString((event.target as HTMLInputElement).value, groups).catch(err => { console.log(err) }) }

const closeModalElements = document.querySelectorAll<HTMLElement>('.closebutton, .modal-background')
for (const $close of Array.from(closeModalElements)) {
  const $target = $close.closest('.modal')
  if ($target !== null) $close.onclick = () => { display.hideModal($target) }
}
// Fenêtre de configuration du diaporama
[ 'commands', 'commands0', 'commands1' ].forEach(id => {
  const commands = document.getElementById('qcm-' + id)
  if (commands !== null) {
    commands.onclick = (event) => {
      if (event.target !== null) {
        let target: Element | null = event.target as Element
        while (target !== null && target.nodeName !== 'BUTTON') {
          target = target.parentNode as Element
        }
        if (target !== null) {
          const command = target.id
          launchCommand(command)
        }
      }
    }
  }
})

function launchCommand (command: string): void {
  let zero = ''
  if (command.indexOf('0') > 0) zero = '0'
  if (command.indexOf('hide') > 0) {
    display.slideAddCache(zero)
  } else if (command.indexOf('next') > 0) {
    display.nextQuestion(zero)
  } else if (command.indexOf('goodAnswer') > 0) {
    display.showGoodAnswer(zero)
  } else if (command.indexOf('stop') > 0) {
    document.querySelectorAll('btn-')
    if (display.stopDetection(zero)) {
      if (zero === '') {
        document.querySelectorAll('#qcm-commands .ri-stop-large-line, #qcm-commands1 .ri-stop-large-line').forEach(el => { el.classList.remove('ri-stop-large-line'); el.classList.add('ri-play-large-line') })
      } else {
        document.querySelectorAll('#qcm-commands0 .ri-stop-large-line').forEach(el => { el.classList.remove('ri-stop-large-line'); el.classList.add('ri-play-large-line') })
      }
    } else {
      if (zero === '') {
        document.querySelectorAll('#qcm-commands .ri-play-large-line, #qcm-commands1 .ri-play-large-line').forEach(el => { el.classList.remove('ri-play-large-line'); el.classList.add('ri-stop-large-line') })
      } else {
        document.querySelectorAll('#qcm-commands0 .ri-play-large-line').forEach(el => { el.classList.remove('ri-play-large-line'); el.classList.add('ri-stop-large-line') })
      }
    }
  } else if (command.indexOf('stats') > 0) {
    display.displayStatsOfAnswers(zero)
  }
}

utils.DOM.addAction('qcm-mode-choice0', 'click', () => { display.setQCMParameter('normal') })
utils.DOM.addAction('qcm-mode-choice1', 'click', () => { display.setQCMParameter('double') })
utils.DOM.addAction('qcm-mode-choice2', 'click', () => { display.setQCMParameter('duel') })

utils.DOM.addAction('gp-maker-random', 'click', () => { display.createRandomSubgroups() })
utils.DOM.addAction('gp-maker-callroll', 'click', () => { display.createSubgroupsByVote() })
utils.DOM.addAction('gp-maker-cancel', 'click', () => { display.hideModal(utils.DOM.getById('qm-gp-maker')) })
utils.DOM.addAction('gp-maker-confirm', 'click', () => { display.confirmSubGroups().catch(err => { console.log(err) }); display.hideModal(utils.DOM.getById('qm-gp-maker')) })

utils.DOM.addAction('btn-refresh-camera', 'click', () => { display.refreshCamerasList().catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-start-qcm', 'click', () => { display.startQCM(groups).catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-start-qcm-after-callroll', 'click', () => { utils.DOM.removeClass('qm-callroll', 'is-active'); display.startQCM(groups, true).catch(err => { console.log(err) }) })

utils.DOM.addAction('btn-tab-form', 'click', () => { display.showQuestionTab('form') })
utils.DOM.addAction('btn-tab-markdown', 'click', () => { display.showQuestionTab('markdown') })

utils.DOM.addAction('btn-showNames', 'click', () => { display.showNamesOfStudents() })
utils.DOM.addAction('btn-showNames0', 'click', () => { display.showNamesOfStudents('0') })
utils.DOM.addAction('btn-showUserAnswers', 'click', () => { display.showAnswersOfStudents() })
utils.DOM.addAction('btn-showUserAnswers0', 'click', () => { display.showAnswersOfStudents('0') })

// réglages
utils.DOM.addAction('btn-showGoodAnswers', 'click', () => { display.showGoodAnswersOfStudents() })

utils.DOM.addAction('changeopinionyes', 'click', () => { display.changeOpinion('yes') })
utils.DOM.addAction('changeopinionno', 'click', () => { display.changeOpinion('no') })

utils.DOM.addAction('stopscanyes', 'click', () => { display.changeAutoStopOption('yes') })
utils.DOM.addAction('stopscanno', 'click', () => { display.changeAutoStopOption('no') })
utils.DOM.addAction('defaultTime', 'input', () => {
  const input = document.getElementById('defaultTime') as HTMLInputElement
  display.setDefaultSlideTime(input.value)
})

function openGroupsFile (event: Event): void {
  // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
  if (event.target !== null) {
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        const result = Group.import(reader.result, groups)
        if (result[1]) {
          groups = result[0]
          display.GroupList(groups)
        } else if (result[0] !== '') {
          display.GroupImportString(result[0], groups)
        } else {
          display.hideModal(document.getElementById('qm-import-groups') as Element)
        }
      }
      //
    }
    if (input.files !== null) {
      const file = input.files[0]
      reader.readAsText(file)
    }
  }
}
function openQCMFile (qcms: QcmsList, event: Event): void {
  if (event.target !== null) {
    const importModalFoot = document.querySelector('#qcm-import-qcm .has-text-danger')
    const input = event.target as unknown as HTMLInputElement
    const reader = new FileReader()
    reader.onload = function () {
      if (typeof reader.result === 'string') {
        if (input.files !== null) {
          const result = JSON.parse(reader.result)
          if (result.uid !== undefined) {
            if (qcms.importQcmList(reader.result, input.files[0].name)) {
              utils.DOM.removeClass('qm-import-qcm', 'is-active')
            } else {
              (importModalFoot as HTMLElement).innerText = 'Erreur d\'import'
            }
          } else {
            const qcm = qcms.importQcm(reader.result, input.files[0].name)
            if (qcm !== undefined) {
              display.QCMList(qcms)
              display.QCMQuestionsList(qcm.name, qcm, qcms, qcms.list.length - 1)
              qcms.save()
              utils.DOM.removeClass('qm-import-qcm', 'is-active')
            } else if (importModalFoot !== null) {
              (importModalFoot as HTMLElement).innerText = 'Erreur de format de fichier'
            }
          }
        }
      }
    }
    reader.onerror = function () {
      if (importModalFoot !== null) {
        (importModalFoot as HTMLElement).innerText = 'Erreur de chargement'
      }
      return false
    }
    if (input.files !== null) {
      const file = input.files[0]
      reader.readAsText(file)
    }
  }
}
function importOnlineFile (qcms: QcmsList, event: Event): void {
  if (event.target !== null) {
    const url = (event.target as HTMLInputElement).value
    let testurl
    // analyse de la validité de l'url
    try {
      testurl = new URL(url)
    } catch (e) {
      return
    }
    const importModalFoot = document.querySelector('#qcm-import-qcm .has-text-danger')
    const pathName = testurl.pathname
    const fileName = pathName.split('/').pop()
    let nomDuFichier = window.prompt('Donnez un nom au QCM :', fileName)
    if (nomDuFichier === null) {
      nomDuFichier = 'QCM importé'
    }
    const reader = new XMLHttpRequest()
    reader.open('GET', 'phploader.php?url=' + encodeURIComponent(url), false)
    reader.onreadystatechange = () => {
      if (reader.readyState === 4) {
        if (reader.status === 200 || reader.status === 0) {
          try {
            const qcm = qcms.importQcm(reader.responseText, nomDuFichier)
            if (qcm !== undefined) {
              display.QCMList(qcms)
              display.QCMQuestionsList(qcm.name, qcm, qcms, qcms.list.length - 1)
              qcms.save()
              utils.DOM.removeClass('qm-import-qcm', 'is-active')
            } else if (importModalFoot !== null) {
              (importModalFoot as HTMLElement).innerText = 'Erreur de format de fichier'
            }
          } catch (e) {
            console.log(e)
          }
        }
      }
    }
    reader.send(null)
  }
}
function importQCMFromText (qcms: QcmsList, event: Event): void {
  if (event.target !== null) {
    const importModalFoot = document.querySelector('#qcm-import-qcm .has-text-danger')
    const input = event.target as HTMLInputElement
    if (input.value !== '') {
      let Titre = window.prompt('Donnez un nom au QCM :')
      if (Titre === null) {
        Titre = 'QCM importé'
      }
      const qcm = qcms.importQcm(input.value, Titre)
      if (qcm !== undefined) {
        display.QCMList(qcms)
        display.QCMQuestionsList(qcm.name, qcm, qcms, qcms.list.length - 1)
        qcms.save()
        utils.DOM.removeClass('qm-import-qcm', 'is-active')
      } else if (importModalFoot !== null) {
        (importModalFoot as HTMLElement).innerText = 'Erreur de format de fichier'
      }
    }
  }
}
