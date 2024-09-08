import display from './display.js'
import utils from './services/utils.js'
import Group from './models/group.js'
import language from './services/language.js'
import slider from './services/slider.js'
import { groups, qcms } from './services/store'
import { get } from 'svelte/store'
import { hideModal, hideQCMCamShow, showModal } from './services/modal'
import { setQCMQuestionFontSize, setQuestionFontSize } from './services/qcm'
// import detection from './services/markerdetection.js'

/* TODO :
  [] réfléchir à l'utilité du bouton save (on peut enregistrer automatiquement)
  [] permettre de télécharger en un seul fichier QCMs et Utilisateurs
  [] permettre de faire des catégories dans le menu des QCM
  ...
*/

language.getNavigatorLanguage()

window.onresize = () => { setQuestionFontSize(); setQCMQuestionFontSize() }

/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = ['start', 'markers', 'openusage', 'groups', 'statistics', 'diaporama-settings']
const modals = ['import-groups', 'connect', 'newuser', 'settings', 'gp-maker']
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem !== null) {
    elem.onclick = () => {
      display.showTab('qm-' + i)
      document.querySelectorAll('.navbar-item').forEach(el => { el.classList.remove('is-active') })
      elem.classList.add('is-active')
      if (i === 'groups') {
        // check group list
        display.GroupList(get(groups))
      } else if (i === 'openusage') {
        slider.checkUsageButtons()
        display.cameraInterface(slider.params())
      } else if (i === 'statistics') {
        display.statisticsDisplay(get(groups))
      }
    }
  }
}
for (const modal of modals) {
  if (modal !== 'gp-maker') {
    utils.DOM.addAction('btn-' + modal, 'click', () => { showModal('qm-' + modal) })
  } else {
    utils.DOM.addAction('btn-' + modal, 'click', () => {
      showModal('qm-gp-maker')
      display.createSubgroups(get(groups))
    })
  }
}
utils.DOM.addAction('newuserToCreate', 'click', () => { display.showTab('qm-newuser') })
utils.DOM.addAction('btn-open-start-qcm', 'click', () => { display.QCMCamOptions(get(groups), get(qcms)).then(() => { display.showTab('qm-diaporama-settings') }).catch(err => { console.log(err) }) })
utils.DOM.addAction('close-show', 'click', () => { hideQCMCamShow() })
utils.DOM.addAction('defaultColor0', 'click', () => { display.resetDefaultColors() })
for (let i = 1; i < 5; i++) {
  const colorsetter = utils.DOM.getById('defaultColor' + String(i)) as HTMLInputElement
  colorsetter.onchange = () => { display.setDefaultColor(i, colorsetter.value) }
}

utils.DOM.addAction('btn-add-group', 'click', () => { const group = new Group('Nom'); group.init().then(() => { get(groups).push(group); display.GroupStudentsList(group.id, get(groups)) }).catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-download-groups', 'click', () => { utils.file.download(new Blob([JSON.stringify(get(groups), null, 2)], { type: 'application/json' }), 'groupes.txt') })
const importGroupFile = document.getElementById('import-groups-file')
if (importGroupFile !== null) importGroupFile.onchange = (event) => { openGroupsFile(event) }
const importGroupText = utils.DOM.getById('import-groups-text')
if (importGroupText !== null) importGroupText.oninput = (event: Event) => { if ((event.target as HTMLInputElement).type === 'textarea' && importGroupText !== null) display.GroupImportString((event.target as HTMLInputElement).value, get(groups)).catch(err => { console.log(err) }) }

const closeModalElements = document.querySelectorAll<HTMLElement>('.closebutton, .modal-background')
for (const $close of Array.from(closeModalElements)) {
  const $target = $close.closest('.modal')
  if ($target !== null) $close.onclick = () => { hideModal($target) }
}
// Fenêtre de configuration du diaporama
['commands', 'commands0', 'commands1'].forEach(id => {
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
utils.DOM.addAction('gp-maker-cancel', 'click', () => { hideModal(utils.DOM.getById('qm-gp-maker')) })
utils.DOM.addAction('gp-maker-confirm', 'click', () => { display.confirmSubGroups().catch(err => { console.log(err) }); hideModal(utils.DOM.getById('qm-gp-maker')) })

utils.DOM.addAction('btn-refresh-camera', 'click', () => { display.refreshCamerasList().catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-start-qcm', 'click', () => { display.startQCM(get(groups)).catch(err => { console.log(err) }) })
utils.DOM.addAction('btn-start-qcm-after-callroll', 'click', () => { utils.DOM.removeClass('qm-callroll', 'is-active'); display.startQCM(get(groups), true).catch(err => { console.log(err) }) })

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
        const result = Group.import(reader.result, get(groups))
        if (result[1]) {
          groups.set(result[0])
          display.GroupList(get(groups))
        } else if (result[0] !== '') {
          display.GroupImportString(result[0], get(groups))
        } else {
          hideModal(document.getElementById('qm-import-groups') as Element)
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
