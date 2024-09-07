import utils from './services/utils.js'
// import language from './services/language.js'
import Student from './models/student.js'
import Group from './models/group.js'
import Qcm from './models/qcm.js'
import type QcmList from './models/qcmsList.js'
import Question from './models/question.js'
// import type Answer from './models/answer.js'
import storage from './services/storage.js'
import camera from './services/camera.js'
import detection from './services/markerdetection.js'
import Votes from './models/votes.js'
import Session from './models/session.js'
import Chart from '../js/chartjs/Chart.js'
import language from './services/language.js'
import { config, currentQcm, currentQcm2, currentQuestions, currentQuestions2 } from './services/store'
import { get } from 'svelte/store'
import { setQCMQuestionFontSize, setStyleSheetColor, updateQCMColors } from './services/qcm'
import { renderLatex } from './services/katex'

let currentQuestionIndex: number = 1
let currentQuestionIndex2: number = 1
let votes: Votes
let votes2: Votes
let dectectionWithCamera = false
let currentGroup: Group | undefined
let session: Session

// let goodAnswers: string[] = []
// let qcmChoice: number[] = []
const tictoc: Array<number | null> = [null, null]
const display: Display = {
  inlineEditors: [],
  restoreSettings: function (settings) {
    if (settings.changeOpinion !== undefined) {
      get(config).changeOpinion = settings.changeOpinion
    }
    if (settings.scanAutoStop !== undefined) {
      get(config).scanAutoStop = settings.scanAutoStop
    }
    if (settings.startMessage !== undefined) {
      get(config).startMessage = settings.startMessage
    }
    if (settings.language !== undefined) {
      get(config).language = settings.language
      this.setLanguage(settings.language)
    }
    if (settings.defaultColors !== undefined) {
      get(config).defaultColors = settings.defaultColors
      this.updateColors()
    }
  },
  saveSettings: function () {
    if (storage.isAvailable()) {
      storage.db.store_settings.put({ uid: 'config', data: get(config) })
    }
  },
  cameraInterface (diapo: { firstSlide?: string, numberOfQuestions?: number, camera: any, mode?: string }) {
    if (diapo.camera === 'local') {
      utils.DOM.removeClass('videotest', 'is-hidden')
    }
  },
  showTab: function (id: string) {
    if (id === undefined) return
    // hide all tabs
    document.querySelectorAll('.tab').forEach(el => {
      el.classList.add('is-hidden')
    })
    const elem = document.getElementById(id)
    if (elem !== null) elem.classList.remove('is-hidden')
  },
  changeOpinion: function (opinionOption) {
    get(config).changeOpinion = opinionOption === 'yes'
    this.saveSettings()
  },
  changeAutoStopOption: function (autoStopOption) {
    get(config).scanAutoStop = autoStopOption === 'yes'
    this.saveSettings()
  },
  setLanguage: function (lang) {
    get(config).language = lang
    // refresh page
    language.setLanguage(lang)
    this.saveSettings()
  },
  setDefaultSlideTime: function (time) {
    get(config).defaultSlideTime = Number(time)
    this.saveSettings()
  },
  showQuestionTab: function (id: string) {
    let other = 'form'
    if (id === 'form') other = 'markdown'
    utils.DOM.addClass('modal-tab-' + other, 'is-hidden')
    utils.DOM.removeClass('btn-tab-' + other, 'is-active')
    utils.DOM.addClass('btn-tab-' + id, 'is-active')
    utils.DOM.removeClass('modal-tab-' + id, 'is-hidden')
  },
  setQCMParameter: function (mode) {
    if (mode === 'normal') {
      utils.DOM.addClass('qcm-choice2', 'is-hidden')
      utils.DOM.addClass('qcm-questions-choice2', 'is-hidden')
    } else if (mode === 'double') {
      utils.DOM.removeClass('qcm-choice2', 'is-hidden')
      utils.DOM.removeClass('qcm-questions-choice2', 'is-hidden')
    } else if (mode === 'duel') {
      utils.DOM.addClass('qcm-choice2', 'is-hidden')
      utils.DOM.addClass('qcm-questions-choice2', 'is-hidden')
    }
  },
  resetDefaultColors () {
    get(config).defaultColors = initialColors
    this.saveSettings()
    this.updateColors()
  },
  setDefaultColor (index, colorValue) {
    get(config).defaultColors[index - 1] = colorValue
    this.updateColors()
    this.saveSettings()
  },
  updateColors () {
    for (let i = 1; i < 5; i++) {
      const colorInput = utils.DOM.getById('defaultColor' + String(i)) as HTMLInputElement
      colorInput.value = get(config).defaultColors[i - 1]
      const colorInfo = utils.DOM.getById('editorConfigColor' + String(i)) as HTMLSpanElement
      colorInfo.style.backgroundColor = get(config).defaultColors[i - 1]
    }
  },
  setQCMDefaultColors () {
    if (get(currentQcm) !== undefined) {
      get(currentQcm).colors = get(config).defaultColors
      updateQCMColors()
      get(currentQcm).save()
    }
  },
  setQCMAnswerColor (index, colorValue) {
    if (get(currentQcm) !== undefined) {
      get(currentQcm).colors[index - 1] = colorValue
      setStyleSheetColor()
      get(currentQcm).save()
    }
  },
  GroupList (groups: Group[]): void {
    const dom = utils.DOM.getById('groups-list') as HTMLUListElement
    if (groups.length > 0) {
      dom.innerHTML = ''
      for (const group of groups) {
        const li = utils.DOM.create('li')
        const anchor = utils.DOM.createAnchor({ text: group.name })
        anchor.dataset.id = String(group.id)
        anchor.onclick = () => {
          storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: group.id })
          display.GroupStudentsList(group.id, groups)
          this.unActiveGroupList()
          anchor.classList.add('is-active')
        }
        li.appendChild(anchor)
        dom.appendChild(li)
      }
    } else {
      dom.innerHTML = '<li>Pas de groupe</li>'
    }
  },
  unActiveGroupList () {
    document.querySelectorAll('#groups-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active') })
  },
  resetGroupStudentsList () {
    const div = utils.DOM.getById('students-list')
    if (div !== null) {
      div.innerHTML = `<div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold">
      <i class="ri-arrow-left-s-line"></i> Sélectionner un groupe pour voir/éditer ses éléments
    </div>`
    }
  },
  GroupStudentsList (id: number, groups: Group[]): void {
    if (id !== undefined) {
      const dom = utils.DOM.getById('students-list')
      let students: Record<number, Student> = []
      const group = Group.getGroupById(id, groups)
      if (group !== undefined) {
        students = group.students
        if (dom !== null) {
          dom.innerHTML = ''
          const groupNameH4 = document.createElement('h4')
          groupNameH4.className = 'title has-background-grey-lighter p-3'
          groupNameH4.innerText = 'Groupe "'
          const groupNameContent = utils.DOM.create('span', { id: 'group-name-content', text: group.name })
          groupNameContent.onfocus = () => {
            if (groupNameContent.innerText === 'Nom') groupNameContent.innerText = ''
          }
          let groupNameValue = group.name
          groupNameH4.appendChild(groupNameContent)
          groupNameH4.appendChild(document.createTextNode('"'))
          const divStudentsGroupCommands = utils.DOM.create('div', { id: 'students-list-commands' })
          const btnAddStudent = utils.DOM.createButton({ class: 'button', id: 'btn-add-student', html: '<img src="./images/plus-circle-1427-svgrepo-com.svg" style="height:1.5em">', title: 'Ajouter un participant' })
          divStudentsGroupCommands.appendChild(btnAddStudent)
          const btnEditGroupName = utils.DOM.createButton({ class: 'button is-info', id: 'btn-edit-group-name', html: '<i class="ri-edit-line"></i>' })
          divStudentsGroupCommands.appendChild(btnEditGroupName)
          const btnValidateGroupName = utils.DOM.createButton({ class: 'button is-success is-hidden is-light', id: 'btn-validate-edit-group-name', html: '<i class="ri-checkbox-circle-line"></i>' })
          divStudentsGroupCommands.appendChild(btnValidateGroupName)
          const btnCancelGroupName = utils.DOM.createButton({ class: 'button is-danger is-hidden is-light', id: 'btn-cancel-edit-group-name', html: '<i class="ri-close-circle-line"></i>' })
          divStudentsGroupCommands.appendChild(btnCancelGroupName)
          const btnDeleteGroup = utils.DOM.createButton({ class: 'button is-danger', id: 'btn-group-delete', html: '<i class="ri-delete-bin-line"></i>' })
          divStudentsGroupCommands.appendChild(btnDeleteGroup)
          btnAddStudent.onclick = () => {
            this.editNewStudent(dom, group, groups).catch(err => { console.warn('editNewStudent error', err) })
          }
          btnEditGroupName.onclick = () => {
            btnValidateGroupName.classList.remove('is-hidden')
            btnCancelGroupName.classList.remove('is-hidden')
            btnEditGroupName.classList.add('is-hidden')
            groupNameContent.contentEditable = 'true'
            groupNameContent.classList.add('editable')
            groupNameContent.focus()
          }
          btnValidateGroupName.onclick = async () => {
            const groupsNames = []
            for (const agroup of groups) {
              groupsNames.push(agroup.name)
            }
            if (groupNameContent.textContent !== '' && groupNameContent.textContent !== null) {
              if (groupNameContent.textContent === groupNameValue) {
                return
              } else if (groupsNames.includes(groupNameContent.textContent)) {
                alert('Nom de groupe déjà utilisé !')
                return
              } else {
                group.name = groupNameContent.textContent
                // mise à jour de la valeur dans les noms de groupes des élèves.
                for (const aGroup of groups) {
                  for (const key in aGroup.students) {
                    const aStudent = aGroup.students[key]
                    for (const [index, value] of aStudent.groups.entries()) {
                      if (value === groupNameValue) aStudent.groups[index] = group.name
                    }
                  }
                }
                groupNameValue = group.name
                await group.save()
                this.GroupList(groups)
                this.GroupStudentsList(group.id, groups)
              }
            } else {
              alert('Pas de nom défini')
              return
            }
            btnValidateGroupName.classList.add('is-hidden')
            btnCancelGroupName.classList.add('is-hidden')
            btnEditGroupName.classList.remove('is-hidden')
            groupNameContent.contentEditable = 'false'
            groupNameContent.classList.remove('editable')
          }
          btnCancelGroupName.onclick = () => {
            btnValidateGroupName.classList.add('is-hidden')
            btnCancelGroupName.classList.add('is-hidden')
            btnEditGroupName.classList.remove('is-hidden')
            groupNameContent.contentEditable = 'false'
            groupNameContent.classList.remove('editable')
          }
          btnDeleteGroup.onclick = async () => {
            if (confirm('Vous êtes sur le point de supprimer le groupe ' + group.name + '\nConfirmez-vous ?')) {
              for (const [index, group] of groups.entries()) {
                if (group.id === id) {
                  await Group.deleteGroup(group)
                  groups.splice(index, 1)
                  if (storage.isAvailable()) {
                    const data = []
                    for (const agroup of groups) {
                      data.push(agroup.id)
                    }
                    storage.db.store_data.put({ uid: 'QCMCamGroups', data })
                  }
                  this.GroupList(groups)
                  this.resetGroupStudentsList()
                  break
                }
              }
            }
          }
          dom.appendChild(divStudentsGroupCommands)
          dom.appendChild(groupNameH4)
        }
        const alphabeticalStudents = group.alphabeticalStudentIds
        for (const studentId of alphabeticalStudents) {
          const student = students[studentId]
          const divContainerStudent = utils.DOM.create('div', { class: 'columns student p-1 is-vcentered' })
          const header = utils.DOM.create('header', { class: 'column is-3', text: student.name })
          divContainerStudent.appendChild(header)
          const header2 = utils.DOM.create('header', { class: 'column is-3', text: student.firstname })
          divContainerStudent.appendChild(header2)
          const divMarker = utils.DOM.create('div', { class: 'column is-2', text: 'Carte n° ' })
          const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) })
          divMarker.appendChild(spanNumeroMarker)
          divContainerStudent.appendChild(divMarker)
          const divGroup = utils.DOM.create('div', { class: 'column is-2 is-relative', text: 'groupes : ' + student.groups.join(', ') })
          divContainerStudent.appendChild(divGroup)
          const divContainerActions = utils.DOM.create('div', { class: 'column' })
          const divDropDownActions = utils.DOM.create('div', { class: 'dropdown' })
          divContainerActions.appendChild(divDropDownActions)
          const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' })
          divDropDownActions.appendChild(divDropDownTrigger)
          const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' })
          buttonDropDownTrigger.setAttribute('aria-haspopup', 'true')
          buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu')
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: 'Actions' }))
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })))
          buttonDropDownTrigger.onclick = () => {
            const hisClass = divDropDownActions.classList
            const isActive = hisClass.contains('is-active')
            document.querySelectorAll('.student .dropdown.is-active').forEach(el => { el.classList.remove('is-active') })
            if (!isActive) divDropDownActions.classList.add('is-active')
          }
          divDropDownTrigger.appendChild(buttonDropDownTrigger)
          const divDropDownMenu = utils.DOM.create('div', { class: 'dropdown-menu', id: 'userEdit-' + String(student.markerId) })
          divDropDownMenu.setAttribute('role', 'menu')
          divDropDownActions.appendChild(divDropDownMenu)
          const divDropDownContent = utils.DOM.create('div', { class: 'dropdown-content' })
          divDropDownMenu.appendChild(divDropDownContent)
          const buttonPrintMarker = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const iPrint = utils.DOM.create('i', { class: 'ri-printer-line' })
          buttonPrintMarker.appendChild(iPrint)
          buttonPrintMarker.appendChild(document.createTextNode(' Marqueur'))
          buttonPrintMarker.onclick = () => {
            divDropDownActions.classList.remove('is-active')
            const fenetre = window.open('?view=generator&id=' + String(student.markerId) + '&name=' + student.name + (student.firstname !== '' ? ' ' + student.firstname : ''))
            if (fenetre !== null) fenetre.onclose = () => { return false }
          }
          divDropDownContent.appendChild(buttonPrintMarker)
          const buttonEdit = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const i = utils.DOM.create('i', { class: 'ri-edit-line' })
          buttonEdit.appendChild(i)
          buttonEdit.appendChild(document.createTextNode(' Éditer'))
          buttonEdit.onclick = () => {
            if (header.contentEditable === 'true') return false
            let changes = false
            const name = student.name
            const firstname = student.firstname
            const markerId = student.markerId
            const groupList = student.groups
            divDropDownActions.classList.remove('is-active')
            divDropDownActions.classList.add('is-hidden')
            header.contentEditable = 'true'
            header2.contentEditable = 'true'
            spanNumeroMarker.innerHTML = ''
            const listOfDisponibleMarkers = group.getListOfDisponibleMarkers()
            listOfDisponibleMarkers.unshift(0, student.markerId)
            const selectMarkerId = this.createSelect(listOfDisponibleMarkers, student.markerId)
            selectMarkerId.classList.add('select')
            selectMarkerId.onchange = () => { student.markerId = Number(selectMarkerId.value) }
            spanNumeroMarker.appendChild(selectMarkerId)
            header.classList.add('has-background-link-light')
            header2.classList.add('has-background-link-light')
            const editGroupsButton = utils.DOM.createButton({ html: '<i class="ri-user-follow-line"></i>', class: 'button is-small' })
            divGroup.appendChild(editGroupsButton)
            const modal = this.createGroupCheckList(student, groups)
            modal.classList.add('is-hidden', 'modal-select-student-groups')
            divGroup.appendChild(modal)
            editGroupsButton.onclick = () => {
              modal.classList.toggle('is-hidden')
            }
            const confirmButton = utils.DOM.createButton({ html: '<i class="ri-checkbox-circle-line"></i>', class: 'is-success button ml-3 is-outlined is-small', title: 'Valider les modifications' })
            divContainerActions.appendChild(confirmButton)
            const cancelButton = utils.DOM.createButton({ html: '<i class="ri-close-circle-line"></i>', class: 'is-danger button ml-3 is-outlined is-small', title: 'Annuler les modifications' })
            divContainerActions.appendChild(cancelButton)
            confirmButton.onclick = async () => {
              header.contentEditable = 'false'
              header.classList.remove('has-background-link-light')
              header2.contentEditable = 'false'
              header2.classList.remove('has-background-link-light')
              spanNumeroMarker.innerText = String(student.markerId)
              if (header.innerText !== '') student.name = header.innerText
              if (header2.innerText !== '') student.firstname = header2.innerText
              if (name !== student.name) changes = true
              if (firstname !== student.firstname) changes = true
              if (markerId !== student.markerId) changes = true
              const StudentGroupList = student.groups.slice().sort()
              if (!(groupList.length === StudentGroupList.length && groupList.slice().sort().every((value, index) => value === StudentGroupList[index]))) changes = true
              divGroup.removeChild(editGroupsButton)
              divGroup.removeChild(modal)
              divGroup.innerText = 'groupes : ' + student.groups.join((', '))
              divContainerActions.removeChild(confirmButton)
              divContainerActions.removeChild(cancelButton)
              divDropDownActions.classList.remove('is-hidden')
              // sauvegarde
              if (changes && storage.isAvailable()) {
                await student.save()
              }
              this.GroupStudentsList(group.id, groups)
            }
            cancelButton.onclick = () => {
              header.contentEditable = 'false'
              header.classList.remove('has-background-link-light')
              header2.contentEditable = 'false'
              header2.classList.remove('has-background-link-light')
              spanNumeroMarker.innerText = String(markerId)
              header.innerText = name
              header2.innerText = firstname
              divGroup.removeChild(editGroupsButton)
              divGroup.removeChild(modal)
              divGroup.innerText = 'groupes :' + groupList.join(', ')
              student.groups = groupList
              divContainerActions.removeChild(cancelButton)
              divContainerActions.removeChild(confirmButton)
              divDropDownActions.classList.remove('is-hidden')
            }
          }
          divDropDownContent.appendChild(buttonEdit)
          const buttonRemove = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const i2 = utils.DOM.create('i', { class: 'ri-user-unfollow-line' })
          buttonRemove.appendChild(i2)
          buttonRemove.appendChild(document.createTextNode(' Supprimer'))
          buttonRemove.onclick = async () => {
            divDropDownActions.classList.remove('is-active')
            if (confirm('Vous allez supprimer ' + student.name + '.\nConfirmez-vous ?')) {
              await group.removeStudentById(student.id)
              this.GroupStudentsList(id, groups)
            }
          }
          divDropDownContent.appendChild(buttonRemove)
          divContainerStudent.appendChild(divContainerActions)
          if (dom !== null) {
            dom.appendChild(divContainerStudent)
          }
        }
      }
    }
  },
  async GroupImportString (result: string, groups: Group[]): Promise<void> {
    if (result === '') return
    let importGroup: Group | undefined
    let groupNumber = 0
    let userNumber = 0
    const groupNames: string[] = []
    if (groups.length > 0) {
      if (!confirm('Ok pour ajouter les groupes\nAnnuler pour remplacer les groupes.')) {
        if (storage.isAvailable()) {
          // delete all groups and students
          for (const group of groups) {
            await Group.deleteGroup(group)
          }
          groups = []
        }
      } else {
        for (const group of groups) {
          groupNames.push(group.name)
        }
      }
    }
    const defaultGroupName = 'import'
    const markersId: Record<string, number> = { import: 0 }
    // afficher les données d'une ligne pour effectuer les rapprochements de champs
    const selectIndexes: Record<number, string> = { 1: 'prenom', 2: 'nom', 3: 'groupe', 4: 'marqueur' }
    const correspondances: Record<number, number> = {}
    // prendre la première ligne
    const lines = result.split(/[\r\n]+/g)
    const line0 = lines[0].split(/[\t;,]/g)
    const line1 = lines[1].split(/[\t;,]/g)
    const selectContent = `
    <option value=''>Choix</option>
    <option>Prénom</option>
    <option>NOM</option>
    <option>groupe</option>
    <option>marqueur</option>
    `
    const domImport = document.getElementById('import-2nd')
    domImport?.classList.remove('is-hidden')
    if (domImport !== null) domImport.innerHTML = ''
    const table = document.createElement('table')
    const thead = document.createElement('thead')
    table.appendChild(thead)
    const TR1 = document.createElement('tr')
    thead.appendChild(TR1)
    const TD1 = document.createElement('td')
    TR1.appendChild(TD1)
    const TD2 = document.createElement('td')
    TR1.appendChild(TD2)
    const TD3 = document.createElement('td')
    TR1.appendChild(TD3)
    const TR2 = document.createElement('tr')
    thead.appendChild(TR2)
    const TH1 = document.createElement('th')
    TH1.innerText = 'Ligne 1'
    const TH2 = document.createElement('th')
    TH2.innerText = 'Ligne 2'
    const TH3 = document.createElement('th')
    TH3.innerText = 'Corresp.'
    TR2.appendChild(TH1)
    TR2.appendChild(TH2)
    TR2.appendChild(TH3)
    const chckbxIgnoreL0 = document.createElement('input')
    chckbxIgnoreL0.type = 'checkbox'
    chckbxIgnoreL0.id = 'ignorel0'
    chckbxIgnoreL0.value = 'true'
    chckbxIgnoreL0.title = 'ignorer'
    TD1.appendChild(chckbxIgnoreL0)
    const chckbxIgnoreL1 = document.createElement('input')
    chckbxIgnoreL1.type = 'checkbox'
    chckbxIgnoreL1.id = 'ignorel1'
    chckbxIgnoreL1.value = 'true'
    chckbxIgnoreL1.title = 'ignorer'
    TD2.appendChild(chckbxIgnoreL1)
    TD3.innerText = '<- Ignorer'
    const tbody = document.createElement('tbody')
    table.appendChild(tbody)
    for (const [index, txt] of line0.entries()) {
      const tr = document.createElement('tr')
      const td0 = document.createElement('td')
      td0.innerText = txt.replace(/^"|"$/g, '')
      const td1 = document.createElement('td')
      td1.innerText = line1[index].replace(/^"|"$/g, '')
      const td2 = document.createElement('td')
      const select = document.createElement('select')
      select.id = 'selectCorresp' + String(index)
      select.innerHTML = selectContent
      select.onchange = () => {
        if (select.selectedIndex > 0) {
          select.classList.add('green')
          correspondances[index] = select.selectedIndex
        } else {
          select.classList.remove('green')
          correspondances[index] = -1
        }
      }
      td2.appendChild(select)
      tr.appendChild(td0)
      tr.appendChild(td1)
      tr.appendChild(td2)
      tbody.appendChild(tr)
    }
    domImport?.appendChild(table)
    const newBtn = document.createElement('button')
    newBtn.type = 'submit'
    newBtn.classList.add('button', 'is-success')
    newBtn.id = 'btn-import-students'
    newBtn.innerText = 'Valider'
    domImport?.appendChild(newBtn)
    newBtn.onclick = async (evt) => {
      evt.preventDefault()
      for (const [index, line] of lines.entries()) {
        if (chckbxIgnoreL0.checked && index === 0) continue
        if (chckbxIgnoreL1.checked && index === 1) continue
        if (line === '') continue
        const values = line.split(/[\t;,]/g)
        const newUser: Record<string, string> = {}
        for (const [ind, value] of values.entries()) {
          if (correspondances[ind] > 0 && correspondances[ind] < 5) {
            newUser[selectIndexes[correspondances[ind]]] = value.trim().replace(/^"|"$/g, '')
          }
        }
        if (newUser.marqueur === undefined) {
          let markerId = 0
          if (newUser.groupe !== undefined) {
            if (markersId[newUser.groupe] === undefined) {
              markersId[newUser.groupe] = 0
            }
            markerId = ++markersId[newUser.groupe]
          } else {
            markerId = ++markersId[defaultGroupName]
          }
          newUser.marqueur = String(markerId)
        }
        if (newUser.groupe === undefined) {
          if (importGroup === undefined) {
            importGroup = new Group('Groupe importé')
            await importGroup.init()
          }
          await importGroup.addStudent(newUser.nom, newUser.prenom, Number(newUser.marqueur), [defaultGroupName])
        } else {
          if (!groupNames.includes(newUser.groupe)) {
            groupNumber++
            groupNames.push(newUser.groupe)
            const group = new Group(newUser.groupe)
            await group.init()
            console.log(group.id)
            groups.push(group)
          }
          await groups[groupNames.indexOf(newUser.groupe)].addStudent(newUser.nom, newUser.prenom, Number(newUser.marqueur), [newUser.groupe])
          userNumber++
        }
      }
      if (importGroup !== undefined) groups.push(importGroup)
      if (domImport !== null) {
        domImport.innerHTML = `<div class="has-text-danger has-text-weight-bold is-family-sans-serif">Import d${groupNumber > 1 ? 'e ' : '’'}${groupNumber} groupe${groupNumber > 1 ? 's' : ''} et de ${userNumber} élèves effectué</div>`
      }
      // sauvegarde de tous les groupes
      for (const group of groups) {
        await group.save()
      }
      this.GroupList(groups)
    }
  },
  async editNewStudent (dom: HTMLElement, group: Group, groups: Group[]): Promise<void> {
    const student = new Student('Nom', 'Prénom', [group.name], 0)
    await student.init(group.id)
    const divContainerStudent = utils.DOM.create('div', { class: 'columns student p-1 is-vcentered' })
    const header = utils.DOM.create('header', { class: 'column is-3', text: student.name })
    divContainerStudent.appendChild(header)
    const header2 = utils.DOM.create('header', { class: 'column is-2', text: student.firstname })
    divContainerStudent.appendChild(header2)
    const divMarker = utils.DOM.create('div', { class: 'column is-2', text: 'Marqueur n° ' })
    const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) })
    divMarker.appendChild(spanNumeroMarker)
    divContainerStudent.appendChild(divMarker)
    const divGroup = utils.DOM.create('div', { class: 'column is-2 is-relative', text: 'groupes : ' + student.groups.join(', ') })
    divContainerStudent.appendChild(divGroup)
    const divContainerActions = utils.DOM.create('div', { class: 'column' })
    const buttonPrintMarker = utils.DOM.createAnchor({ class: 'button' })
    const iPrint = utils.DOM.create('i', { class: 'ri-printer-line' })
    buttonPrintMarker.appendChild(iPrint)
    buttonPrintMarker.appendChild(document.createTextNode(' Marqueur'))
    buttonPrintMarker.onclick = () => {
      const fenetre = window.open('?view=generator&id=' + String(student.markerId) + '&name=' + student.name)
      if (fenetre !== null) fenetre.onclose = () => { return false }
    }
    divContainerActions.appendChild(buttonPrintMarker)
    header.contentEditable = 'true'
    header.onfocus = () => {
      if (header.innerText === 'Nom') header.innerText = ''
    }
    header2.contentEditable = 'true'
    header2.onfocus = () => {
      if (header2.innerText === 'Prénom') header2.innerText = ''
    }
    spanNumeroMarker.innerHTML = ''
    const listOfDisponibleMarkers = group.getListOfDisponibleMarkers()
    const selectMarkerId = this.createSelect(listOfDisponibleMarkers, student.markerId)
    selectMarkerId.classList.add('select')
    selectMarkerId.onchange = () => { student.markerId = Number(selectMarkerId.value) }
    spanNumeroMarker.appendChild(selectMarkerId)
    header.classList.add('has-background-link-light')
    header.classList.add('mx-2')
    header2.classList.add('has-background-link-light')
    header2.classList.add('mx-2')
    const editGroupsButton = utils.DOM.createButton({ html: '<i class="ri-user-follow-line"></i>', class: 'button is-small' })
    divGroup.appendChild(editGroupsButton)
    const modal = this.createGroupCheckList(student, groups)
    modal.classList.add('is-hidden', 'modal-select-student-groups')
    divGroup.appendChild(modal)
    editGroupsButton.onclick = () => {
      modal.classList.toggle('is-hidden')
    }
    const confirmButton = utils.DOM.createButton({ html: '<i class="ri-checkbox-circle-line"></i>', class: 'is-success button ml-3 is-outlined is-small', title: 'Valider les modifications' })
    divContainerActions.appendChild(confirmButton)
    const cancelButton = utils.DOM.createButton({ html: '<i class="ri-close-circle-line"></i>', class: 'is-danger button ml-3 is-outlined is-small', title: 'Annuler les modifications' })
    divContainerActions.appendChild(cancelButton)
    confirmButton.onclick = async () => {
      if (header.innerText === 'Nom' || header.innerText === '') {
        if (confirm('Vous n\'avez pas donné de nom à l\'utilisateur !\nConfirmer ?')) {
          return false
        }
      }
      student.markerId = Number(selectMarkerId.value)
      student.name = header.innerText
      student.firstname = header2.innerText
      await student.save()
      group.pushStudent(student)
      this.GroupStudentsList(group.id, groups)
    }
    cancelButton.onclick = async () => {
      await group.removeStudentById(student.id)
      dom.removeChild(divContainerStudent)
    }
    divContainerStudent.appendChild(divContainerActions)
    const h4GroupName = document.querySelector('#students-list > h4')
    if (dom !== null && h4GroupName !== null && h4GroupName.parentNode !== null) {
      h4GroupName.parentNode.insertBefore(divContainerStudent, h4GroupName.nextSibling)
    }
  },
  createSubgroups (groups: Group[]) {
    // vérifier qu'il n'y a qu'un groupe sélectionné
    const groupChoice = utils.DOM.getById('select-group-choice') as HTMLSelectElement
    const groupIds = []
    // nombre d'éléments sélectionnés
    for (const option of Array.from(groupChoice.options)) {
      if (option.selected && option.value !== '') {
        groupIds.push(option.value)
      }
    }
    if (groupIds.length === 0) {
      alert('Veuillez selectionner un groupe')
    } else if (groupIds.length > 1) {
      alert('Veuillez ne selectionner qu’un seul groupe')
    } else {
      // récupération des élèves du groupe
      currentGroup = Group.getGroupById(Number(groupIds[0]), groups)
      const group = currentGroup
      // afficher les élèves
      if (group !== undefined) {
        // check si des sous groupes existent déjà dans le groupe
        if (group.subgroups[0].length === 0) {
          for (const key in group.students) {
            group.moveToSubgroup(0, Number(key))
          }
        }
        this.displaySubgroups(group)
      }
    }
  },
  createStudentCard (student: Student): HTMLElement {
    const card = utils.DOM.create('article', { class: 'student pointer', id: 'gp-student' + String(student.markerId) })
    card.dataset.markerId = String(student.markerId)
    const cardMarker = utils.DOM.create('div', { class: 'markerid', text: String(student.markerId) })
    const cardName = utils.DOM.create('div', { class: 'studentname', text: (student.name ?? '') + ' ' + (student.firstname ?? '') })
    card.appendChild(cardMarker)
    card.appendChild(cardName)
    return card
  },
  displaySubgroups (group: Group): void {
    // zones pour la répartition
    const $containerA = utils.DOM.getById('gpA-container') as HTMLElement
    const $containerB = utils.DOM.getById('gpB-container') as HTMLElement
    $containerA.innerHTML = ''
    $containerB.innerHTML = ''
    const containers = [$containerA, $containerB]
    for (const [key, subgroup] of group.subgroups.entries()) {
      containers[key].innerHTML = '';
      ((containers[key].parentNode as HTMLElement).querySelector('label') as HTMLLabelElement).innerText = 'Groupe ' + ['A', 'B'][key] + ' (' + String(subgroup.length) + ')'
      for (const studentId of subgroup) {
        const student = group.students[studentId]
        const $student = this.createStudentCard(student)
        $student.onclick = () => {
          group.moveToSubgroup(1 - key, student.id)
          this.displaySubgroups(group)
        }
        containers[key].appendChild($student)
      }
    }
  },
  createRandomSubgroups (): void {
    const group = currentGroup
    if (group === undefined) { console.warn('createRandomSubgroup', 'currentGroup is undefined'); return }
    group.randomSubgroups()
    this.displaySubgroups(group)
  },
  createSubgroupsByVote (): void {
    const group = currentGroup
    if (group === undefined) { console.warn('createSubgroupsByVote', 'currentGroup is undefined'); return }
    this.startVoteForSubgroup(group)
  },
  startVoteForSubgroup (group: Group): void {
    if (group === undefined) { console.warn('startVoteForSubgroup', 'group is undefined'); return }
    if (tictoc[0] !== null) {
      clearInterval(tictoc[0])
      tictoc[0] = null
    }
    tictoc[0] = setInterval(() => {
      const mks: Record<number, string> | undefined = detection.detect()
      if (utils.object.getLength(mks) > 0 && mks !== undefined) {
        group.setSubgroupsByVotes(mks)
        this.displaySubgroups(group)
      }
    }, 100)
  },
  async confirmSubGroups (): Promise<void> {
    const group = currentGroup
    if (group === undefined) { console.warn('confirmSubGroups', 'currentGroup is undefined'); return }
    await group.save()
  },
  unActiveQCMList (): void {
    document.querySelectorAll('#qcm-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active') })
  },
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  async statisticsDisplay (groups: Group[]) {
    // Affiche la liste des sessions enregistrées
    const $container = utils.DOM.getById('stats-container') as HTMLElement
    const $scorescontainer = utils.DOM.getById('scores-container') as HTMLElement
    $container.innerHTML = ''
    const $ul = utils.DOM.create('div', { class: 'list' })
    $container.appendChild($ul)
    if (storage.isAvailable()) {
      storage.db.store_sessions.toArray()
        .then(async (entries: any) => {
          for (const entry of entries) {
            // const sess = Session.remake(entry.data)
            const $li = utils.DOM.create('div', { class: 'list-item pointer', text: 'Session du ' + new Date(entry.data._date).toLocaleString() })
            $ul.appendChild($li)
            $li.onclick = async () => { await this.sessionStatistics($scorescontainer, entry.data._id) }
          }
        }).catch((error: any) => { console.error('Problème chargement des sessions.', error) })
    }
    // Affiche les statistiques enregistrées pour le qcm en cours.
    if (session !== undefined) {
      const $container2 = utils.DOM.getById('scores-container') as HTMLElement
      await this.sessionStatistics($container2, session)
      for (const [index, question] of get(currentQuestions).entries()) {
        this.questionStatistics(index, $container, question)
      }
      renderLatex('stats-container')
    }
  },
  answersStatistics (votes, index, targetDiv): void {
    const stats = votes[0].getAnswersOfQuestion(index - 1)
    if (votes[1] !== undefined) {
      const stats2 = votes[1].getAnswersOfQuestion(index - 1)
      for (const key in stats) {
        if (stats2[key] !== undefined) {
          if (stats[key] === undefined) stats[key] = 0
          stats[key] = stats[key] + stats2[key]
        }
      }
    }
    if (utils.object.getLength(stats) > 0) {
      let total = 0
      const colors = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd']
      if (stats.A !== undefined) total += Number(stats.A)
      if (stats.B !== undefined) total += Number(stats.B)
      if (stats.C !== undefined) total += Number(stats.C)
      if (stats.D !== undefined) total += Number(stats.D)
      if (stats.A !== undefined) {
        const percent = Math.round((Number(stats.A) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(1)') as HTMLLIElement
        if (li !== null) {
          this.appendStatBar(li, colors[0], percent)
        }
      }
      if (stats.B !== undefined) {
        const percent = Math.round((Number(stats.B) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(2)') as HTMLLIElement
        if (li !== null) {
          this.appendStatBar(li, colors[1], percent)
        }
      }
      if (stats.C !== undefined) {
        const percent = Math.round((Number(stats.C) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(3)') as HTMLLIElement
        if (li !== null) {
          this.appendStatBar(li, colors[2], percent)
        }
      }
      if (stats.D !== undefined) {
        const percent = Math.round((Number(stats.D) / total) * 100)
        const li = targetDiv.querySelector('li.answer:nth-child(4)') as HTMLLIElement
        if (li !== null) {
          this.appendStatBar(li, colors[3], percent)
        }
      }
    }
  },
  appendStatBar (li, color, percent): void {
    const child = li.querySelector('.statsbar')
    if (child !== null) {
      li.removeChild(child)
    }
    const statsBar = utils.DOM.create('div')
    statsBar.className = 'statsbar'
    const percentBar = utils.DOM.create('div')
    percentBar.className = 'percentbar'
    percentBar.style.width = String(percent) + '%'
    percentBar.style.backgroundColor = color
    statsBar.appendChild(percentBar)
    li.appendChild(statsBar)
  },
  questionStatistics (index, container, question?): void {
    // Affiche les stats pour la question en cours
    // récupère les réponses fournies pour la question
    const stats = votes.getAnswersOfQuestion(index)
    if (session.mode !== 'normal') {
      // todo : make different color for stats of each vote
      const stats2 = votes2.getAnswersOfQuestion(index)
      for (const key in stats) {
        if (stats2[key] !== undefined) {
          if (stats[key] === undefined) stats[key] = 0
          stats[key] = stats[key] + stats2[key]
        }
      }
    }
    if (utils.object.getLength(stats) > 0) {
      if (container !== null) {
        const article = utils.DOM.create('article', { class: 'cell has-text-centered' })
        if (question !== undefined) {
          const divEnonce = utils.DOM.create('div')
          divEnonce.innerHTML = question.content
          article.appendChild(divEnonce)
        }
        const canvasContainer = utils.DOM.create('div', { class: 'square' })
        const canvasStats = utils.DOM.createCanvas()
        canvasContainer.appendChild(canvasStats)
        article.appendChild(canvasContainer)
        container.appendChild(article)
        const colors = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd']
        const colorsGoodAnswers = ['#3e95cd', '#3e95cd', '#3e95cd', '#3e95cd']
        let count = 0
        if (question === undefined) question = get(currentQuestions)[currentQuestionIndex - 1]
        question?.answers.forEach(answer => {
          if (answer.isCorrect) {
            colorsGoodAnswers[count] = '#adff2f'
          }
          count++
        })
        const data = {
          type: 'bar',
          data: {
            labels: ['A', 'B', 'C', 'D'],
            datasets: [{
              label: 'Réponses question ' + String(index + 1),
              backgroundColor: colors,
              data: [
                stats.A !== undefined ? stats.A : 0,
                stats.B !== undefined ? stats.B : 0,
                stats.C !== undefined ? stats.C : 0,
                stats.D !== undefined ? stats.D : 0
              ]
            }]
          },
          options: {
            responsive: true,
            indexAxis: 'y'
          }
        }
        // eslint-disable-next-line no-undef
        const chart = new Chart(canvasStats, data)
        if (chart === null) console.warn('Impossible de créer le graphique.', index + 1, question)
        const buttonShowGood = utils.DOM.createButton({ text: 'Révéler', class: 'button' })
        article.appendChild(buttonShowGood)
        buttonShowGood.onclick = () => {
          if (chart !== null) {
            chart.data.datasets[0].backgroundColor = colorsGoodAnswers
            chart.update()
          }
        }
      }
    } else {
      console.warn('questionStatistics', 'Pas de stats à afficher')
    }
  },
  async sessionStatistics (container, sessionId): Promise<void> {
    if (sessionId === undefined) {
      console.warn('sessionStatistics', 'sessionId is undefined')
      return
    }
    const qcms: Qcm[] = []
    storage.db.store_sessions.get(sessionId).then(async (sess: any) => {
      await Session.remake(sess.data).then(async session => {
        container.innerHTML = ''
        const qcm1 = new Qcm('QCM 1', 'qcmcam2')
        qcms.push(qcm1)
        let qcm2: Qcm
        // recréation des QCM
        if (session.questions[0].length > 0) {
          for (const questionconf of session.questions[0]) {
            qcm1.questionsList.push(questionconf[0])
          }
          await qcm1.loadQuestions()
            .then(
              quests => {
                qcm1.questions = quests
                // reorder answers
                for (const [index, conf] of session.questions[0].entries()) {
                  if (conf[1] === undefined) continue
                  const answers = [...qcm1.questions[index].answers]
                  for (let i = 0, len = answers.length; i < len; i++) {
                    qcm1.questions[index].answers[conf[1].indexOf(['A', 'B', 'C', 'D'][i])] = answers[i]
                  }
                }
              }
            ).catch((error: any) => {
              console.error(error)
            })
        }
        if (session.questions[1] !== undefined && session.questions[1].length > 0) {
          qcm2 = new Qcm('QCM 2', 'qcmcam2')
          qcms.push(qcm2)
          for (const questionconf of session.questions[1]) {
            qcm2.questionsList.push(questionconf[0])
          }
          await qcm2.loadQuestions()
            .then(
              async quests => {
                qcm2.questions = quests
                // reorder answers as in conf
                for (const [index, conf] of session.questions[1].entries()) {
                  const answers = [...qcm1.questions[index].answers]
                  for (let i = 0, len = answers.length; i < len; i++) {
                    qcm2.questions[index].answers[conf[1].indexOf(['A', 'B', 'C', 'D'][i])] = answers[i]
                  }
                }
              })
            .catch((error: any) => {
              console.error(error)
            })
        }
        // il peut y avoir deux groupes
        for (const [index, group] of session.constructedGroups.entries()) {
          const qcm = qcms[index] ?? qcm1
          // Affiche les stats pour le groupe
          const table = utils.DOM.create('table')
          container.appendChild(table)
          const tr = utils.DOM.create('tr')
          table.appendChild(tr)
          tr.appendChild(utils.DOM.create('th', { text: 'Participant' }))
          // colonnes pour les questions
          for (let id = 0; id < qcm.questionsList.length; id++) {
            tr.appendChild(utils.DOM.create('th', { text: 'Q' + String(id + 1) }))
          }
          tr.appendChild(utils.DOM.create('th', { text: 'Scores' }))
          // ligne des bonnes réponses
          const tr2 = utils.DOM.create('tr')
          table.appendChild(tr2)
          tr2.appendChild(utils.DOM.create('td', { text: 'Bonnes réponses' }))
          for (let i = 0; i < qcm.questions.length; i++) {
            const goodAns = utils.numberToLetter(qcm.questions[i].getGoodAnswer()).join(',')
            tr2.appendChild(utils.DOM.create('td', { text: goodAns ?? 'N/A' }))
          }
          tr2.appendChild(utils.DOM.create('td', { text: '--' }))
          for (const key in group.students) {
            table.appendChild(this.studentStatistics(group.students[key], session.results[index], qcm.questions))
          }
          container.appendChild(table)
        }
      })
        .catch((error: any) => {
          console.error(error)
        })
    })
  },
  studentStatistics (student, results, questions): HTMLElement {
    const tr = utils.DOM.create('tr')
    const td = utils.DOM.create('td', { text: student.firstname + ' ' + student.name })
    const resultOfStudent = results.filter(result => result[1] === student.id)
    tr.appendChild(td)
    let score = 0
    for (let id = 0; id < questions.length; id++) {
      const td2 = utils.DOM.create('td')
      const answerOfStudent = resultOfStudent.filter(result => result[0] === id)
      if (answerOfStudent !== undefined) {
        const goodAnswer = utils.numberToLetter(questions[id].getGoodAnswer()).join(',')
        if (answerOfStudent[0][2] === goodAnswer) {
          score++
          td2.classList.add('good')
        }
        td2.innerHTML = answerOfStudent[0][2]
      } else {
        td2.innerHTML = '-'
      }
      tr.appendChild(td2)
    }
    const td3 = utils.DOM.create('td', { text: String(score) + '/' + String(questions.length) })
    tr.appendChild(td3)
    return tr
  },
  showGoodAnswersOfStudents (): void {
    if (currentGroup === undefined) return
    for (const id in votes.markersAnswers) {
      if (votes.markersAnswers[id][currentQuestionIndex - 1] !== undefined) {
        const goodAnswers = utils.numberToLetter(get(currentQuestions)[currentQuestionIndex - 1].getGoodAnswer())
        if (utils.array.areEqual(votes.markersAnswers[id][currentQuestionIndex - 1].value, goodAnswers)) {
          utils.DOM.addClass('marker' + id, 'hasgood')
        }
      }
    }
  },
  displayStatsOfAnswers (second = ''): void {
    let target = '#qcm-container' + second
    let thisvotes, currentQ
    if (session.mode === 'normal') {
      target += ' .question:nth-child(' + String(currentQuestionIndex) + ')'
      thisvotes = [votes]
      currentQ = currentQuestionIndex
    } else if (session.mode === 'duel') {
      target += ' .question:nth-child(' + String(currentQuestionIndex) + ')'
      thisvotes = [votes, votes2]
      currentQ = currentQuestionIndex
    } else if (second === '') {
      target += ' .question:nth-child(' + String(currentQuestionIndex2) + ')'
      thisvotes = [votes2]
      currentQ = currentQuestionIndex2
    } else {
      target += ' .question:nth-child(' + String(currentQuestionIndex) + ')'
      thisvotes = [votes]
      currentQ = currentQuestionIndex
    }
    const targetDiv = document.querySelector(target) as HTMLDivElement
    if (targetDiv !== null) {
      this.answersStatistics(thisvotes, currentQ, targetDiv)
    }
  },
  emptyQCMQuestionsList (): void {
    const questionListName = utils.DOM.getById('question-list-name')
    if (questionListName !== null) {
      questionListName.innerHTML = ''
      questionListName.appendChild(document.createTextNode('Sélectionner un QCM...'))
    }
    const dom = utils.DOM.getById('questions-list')
    if (dom !== null) {
      dom.innerHTML = `<div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold is-flex">
      <div class="is-flex is-justify-content-center is-flex-direction-column mx-4"><i
          class="ri-arrow-left-s-line"></i></div>
      <div>Sélectionner/Créer/Charger un qcm<br> pour voir et éditer ses questions</div>
    </div>`
    }
  },
  QCMDelete (qcms: QcmList) {
    if (confirm('Vous êtes sur le point de supprimer le QCM.\nConfirmer ?')) {
      const editorQCMName = utils.DOM.getById('editor-qcm-name')
      if (editorQCMName !== null) {
        const qcmID = editorQCMName.dataset.id
        if (get(currentQcm) !== undefined && qcmID === get(currentQcm).id) {
          qcms.deleteQcmById(qcmID).then(() => {
            qcms.save()
            this.emptyQCMQuestionsList()
            document.getElementById('btn-qcm')?.click()
          }).catch(err => { console.error('Erreur de suppression de QCM', err) })
        }
      }
    }
  },
  async QCMCamOptions (groups: Group[], qcms: QcmList): Promise<void> {
    const $selectCameraChoice = document.getElementById('selectCameraChoice') as HTMLSelectElement
    if ($selectCameraChoice.childNodes.length < 1) {
      await this.refreshCamerasList($selectCameraChoice)
    }
    const promises = [
      storage.db.store_data.get('QCMCamlatestSelectedGroup'),
      storage.db.store_data.get('QCMCamlatestSelectedQCM')
    ]
    Promise.all(promises).then((values) => {
      const latestSelectedGroup = values[0].data
      const latestSelectedQCM = values[1].data
      const $selectGroup = utils.DOM.getById('select-group-choice')
      const $selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement
      const $selectQCM0 = utils.DOM.getById('select-qcm-choice0') as HTMLSelectElement
      if ($selectGroup !== null && $selectQCM !== null) {
        $selectGroup.innerHTML = ''
        $selectQCM.innerHTML = ''
        $selectQCM0.innerHTML = ''
        for (const group of groups) {
          const option = utils.DOM.createOption({ value: String(group.id), text: group.name })
          if (latestSelectedGroup === group.name) option.selected = true
          option.onclick = () => {
            currentGroup = group
            storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: group.id })
          }
          $selectGroup.appendChild(option)
        }
        const $nbQuestions = utils.DOM.getById('qcm-nb-slides')
        const $nbQuestions0 = utils.DOM.getById('qcm-nb-slides0')
        let nbOfQuestions = 0
        let nbOfQuestions0 = 0
        for (const qcm of qcms.list) {
          const option = utils.DOM.createOption({ value: qcm[0], text: qcm[1] })
          const option0 = utils.DOM.createOption({ value: qcm[0], text: qcm[1] })
          option.dataset.nbOfQuestions = String(qcm[3])
          option0.dataset.nbOfQuestions = String(qcm[3])
          if (latestSelectedQCM === qcm[0]) {
            option.selected = true
            nbOfQuestions = qcm[3]
          }
          if ($nbQuestions !== null) $nbQuestions.innerText = '(' + String(nbOfQuestions) + ')'

          option.onclick = () => {
            nbOfQuestions = 0
            storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: qcm[0] })
            // mise à jour du nombre de questions
            if ($nbQuestions !== null) {
              $selectQCM.querySelectorAll('option').forEach((oneOption) => {
                if (oneOption.selected) {
                  nbOfQuestions += Number(oneOption.dataset.nbOfQuestions)
                }
              })
              $nbQuestions.innerText = '(' + String(nbOfQuestions) + ')'
              // mise à jour du nombre max du champ extrait
              const inputSlideNumber = utils.DOM.getById('qcm-slides-number') as HTMLInputElement
              inputSlideNumber.max = String(nbOfQuestions - 1)
              if (Number(inputSlideNumber.value) > nbOfQuestions - 1) inputSlideNumber.value = String(nbOfQuestions - 1)
            }
          }
          option0.onclick = () => {
            nbOfQuestions0 = 0
            if ($nbQuestions0 !== null) {
              $selectQCM0.querySelectorAll('option').forEach((oneOption) => {
                if (oneOption.selected) {
                  nbOfQuestions0 += Number(oneOption.dataset.nbOfQuestions)
                }
              })
              $nbQuestions0.innerText = '(' + String(nbOfQuestions0) + ')'
              // mise à jour du nombre max du champ extrait
              const inputSlideNumber = utils.DOM.getById('qcm-slides-number0') as HTMLInputElement
              inputSlideNumber.max = String(nbOfQuestions0 - 1)
              if (Number(inputSlideNumber.value) > nbOfQuestions0 - 1) inputSlideNumber.value = String(nbOfQuestions0 - 1)
            }
          }
          $selectQCM.appendChild(option)
          $selectQCM0.appendChild(option0)
        }
      }
    }).catch(error => {
      console.log(error)
      const $selectGroup = utils.DOM.getById('select-group-choice')
      const $selectQCM = utils.DOM.getById('select-qcm-choice')
      if ($selectGroup !== null && $selectQCM !== null) {
        $selectGroup.innerHTML = ''
        $selectQCM.innerHTML = ''
        for (const group of groups) {
          const option = utils.DOM.createOption({ value: group.name, text: group.name })
          option.onclick = () => { storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: group.name }) }
          $selectGroup.appendChild(option)
        }
        for (const qcm of qcms.list) {
          const option = utils.DOM.createOption({ value: qcm[0], text: qcm[1] })
          option.onclick = () => { storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: qcm[0] }) }
          $selectQCM.appendChild(option)
        }
      }
    })
  },
  async refreshCamerasList ($container?): Promise<void> {
    if ($container === undefined) {
      $container = utils.DOM.getById('selectCameraChoice') as HTMLSelectElement
    }
    await camera.detect().then((data) => {
      if ($container !== null) {
        $container.innerHTML = '<option value="-1">Pas de caméra</option>'
        if (typeof data !== 'string') {
          data.forEach(element => {
            const option = utils.DOM.createOption({ text: element[1], value: String(element[2]) })
            $container.appendChild(option)
          })
        } else {
          alert(data)
        }
        $container.onchange = () => {
          camera.setSource(Number($container.value))
          const $cameraVideo = document.getElementById('videotest') as HTMLVideoElement
          if ($cameraVideo !== null) {
            camera.start($cameraVideo)
          }
        }
      }
    })
  },
  startDetection (second = ''): void {
    // TODO : gérer le second
    let thisvotes: Votes
    if (session.mode === 'normal') {
      thisvotes = votes
    } else {
      if (second === '0') {
        thisvotes = votes
      } else {
        thisvotes = votes2
      }
    }
    let timeZero = Infinity
    let thisQuestion: Question
    if (session.mode === 'normal') {
      thisQuestion = get(currentQuestions)[currentQuestionIndex - 1]
      thisvotes.setQuestion(currentQuestionIndex - 1, thisQuestion)
    } else if (session.mode === 'duel') {
      thisQuestion = get(currentQuestions)[currentQuestionIndex - 1]
      votes.setQuestion(currentQuestionIndex - 1, thisQuestion)
      votes2.setQuestion(currentQuestionIndex2 - 1, thisQuestion)
    } else {
      if (second === '0') {
        thisQuestion = get(currentQuestions)[currentQuestionIndex - 1]
        thisvotes.setQuestion(currentQuestionIndex - 1, thisQuestion)
      } else {
        thisQuestion = get(currentQuestions2)[currentQuestionIndex2 - 1]
        thisvotes.setQuestion(currentQuestionIndex2 - 1, thisQuestion)
      }
    }
    if (thisQuestion.timedMode) {
      const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
      if ($divChrono !== null) {
        $divChrono.style.width = '100%'
      } else {
        const $divChronoContainer = utils.DOM.create('section', { class: 'chrono-container' })
        const $divChrono = utils.DOM.create('article', { class: 'chrono' })
        $divChronoContainer.appendChild($divChrono)
        document.getElementById('qcm-container' + second)?.prepend($divChronoContainer)
      }
    }
    utils.DOM.removeClass('cameraCopy', 'inactiv')
    const tictocId = second === '0' ? 0 : 1
    if (tictoc[tictocId] !== null) {
      clearInterval(tictoc[tictocId])
      tictoc[tictocId] = null
    }
    setTimeout(() => {
      timeZero = Date.now()
      tictoc[tictocId] = setInterval(() => {
        if (thisQuestion.timedMode) {
          const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
          if (Date.now() - timeZero > thisQuestion.duration * 1000) {
            if ($divChrono !== null) {
              $divChrono.style.width = '0'
            }
            this.stopDetection(second)
            return
          } else {
            if ($divChrono !== null) {
              const timeLeft = Math.floor((thisQuestion.duration * 1000 - (Date.now() - timeZero)) * 100 / (thisQuestion.duration * 1000))
              $divChrono.style.width = String(timeLeft) + '%'
            }
          }
        }
        const mks: Record<number, string> | undefined = detection.detect()
        if (utils.object.getLength(mks) > 0 && mks !== undefined) {
          if (session.mode === 'normal' || session.mode === 'double') {
            thisvotes.analyseAnswers(mks, get(config).changeOpinion)
          } else if (session.mode === 'duel') {
            votes.analyseAnswers(mks, get(config).changeOpinion)
            votes2.analyseAnswers(mks, get(config).changeOpinion)
          }
          this.slideMarkerSetAnswerState()
        }
      }, 97)
    }, 500)
  },
  startCountDown (second = ''): void {
    let timeZero = Infinity
    let thisQuestion = get(currentQuestions)[currentQuestionIndex - 1]
    if (session.mode === 'double') {
      if (second === '0') {
        thisQuestion = get(currentQuestions)[currentQuestionIndex - 1]
      } else {
        thisQuestion = get(currentQuestions2)[currentQuestionIndex2 - 1]
      }
    }
    if (!thisQuestion.timedMode) {
      return
    }
    const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
    if ($divChrono !== null) {
      $divChrono.style.width = '100%'
    } else {
      const $divChronoContainer = utils.DOM.create('section', { class: 'chrono-container' })
      const $divChrono = utils.DOM.create('article', { class: 'chrono' })
      $divChronoContainer.appendChild($divChrono)
      document.getElementById('qcm-container' + second)?.prepend($divChronoContainer)
    }
    const tictocId = second === '0' ? 0 : 1
    if (tictoc[tictocId] !== null) {
      clearInterval(tictoc[tictocId])
      tictoc[tictocId] = null
    }
    setTimeout(() => {
      timeZero = Date.now()
      tictoc[tictocId] = setInterval(() => {
        const $divChrono = document.querySelector('#qcm-container' + second + ' .chrono') as HTMLDivElement
        if (Date.now() - timeZero > thisQuestion.duration * 1000) {
          if ($divChrono !== null) {
            $divChrono.style.width = '0'
          }
          if (tictoc[tictocId] !== null) {
            clearInterval(tictoc[tictocId])
            tictoc[tictocId] = null
          }
          this.nextQuestion(second)
        } else {
          if ($divChrono !== null) {
            const timeLeft = Math.floor((thisQuestion.duration * 1000 - (Date.now() - timeZero)) * 100 / (thisQuestion.duration * 1000))
            $divChrono.style.width = String(timeLeft) + '%'
          }
        }
      }, 97)
    }, 1000)
  },
  startCallRoll (group1: Group, group2?: Group) {
    if (tictoc[0] !== null) {
      clearInterval(tictoc[0])
      tictoc[0] = null
    }
    tictoc[0] = setInterval(() => {
      const mks: Record<number, string> | undefined = detection.detect()
      if (utils.object.getLength(mks) > 0 && mks !== undefined) {
        group1.getPresents(mks)
        if (group2 !== undefined) group2.getPresents(mks)
        this.callRollSetPresentState(group1, group2)
      }
    }, 97)
  },
  stopCallRoll () {
    if (tictoc[0] !== null) {
      clearInterval(tictoc[0])
      tictoc[0] = null
    }
  },
  stopDetection (second = ''): boolean {
    if (!detection.isStarted()) {
      this.startDetection(second)
      return false
    }
    function getResults (group: Group, answers: Record<number, Record<number, voteRecord>>): Array<[number, number, string]> {
      const results: Array<[number, number, string]> = []
      for (const [markerNumber, entry] of Object.entries(answers)) {
        const student = group.getStudentById(parseInt(markerNumber))
        let studentId = 0
        if (student !== undefined) {
          studentId = Number(student.id)
        }
        if (studentId === 0) {
          console.warn('getResults', 'studentId is 0', markerNumber, student)
          continue
        }
        for (const [questionNumber, subentry] of Object.entries(entry)) {
          const values = subentry.value
          results.push([Number(questionNumber), studentId, values.join(',') ?? ''])
        }
      }
      return results
    }
    detection.stop()
    utils.DOM.addClass('cameraCopy', 'inactiv')
    const tictocId = second === '0' ? 0 : 1
    if (tictoc[tictocId] !== null) clearInterval(tictoc[tictocId])
    tictoc[tictocId] = null
    // on enregistre les données de session plutôt que les données de vote
    if (session.mode === 'normal') {
      session.results[0] = getResults(session.constructedGroups[0], votes.markersAnswers)
      session.save().catch(err => { console.error(err) })
    } else {
      session.results[0] = getResults(session.constructedGroups[0], votes2.markersAnswers)
      session.results[1] = getResults(session.constructedGroups[1], votes.markersAnswers)
      session.save().catch(err => { console.error(err) })
    }
    return true
  },
  async startQCM (groups: Group[], rollCallIsOver = false) {
    // réécriture On va utiliser la classe Session
    // liste des groupes sélectionnés ou créés via l'appel
    const mode = utils.forms.getRadioValue('qcm-mode-choice') ?? 'normal'
    const shuffleAnswersMode: boolean[] = [false]
    const shuffleQuestionsMonde: boolean[] = [false]
    const listsOfQCMs: string[][] = [[]]
    const listsOfQuestions: string[][] = [[]]
    const listOfConfigs: Array<Array<string | string[]>> = [[]]
    const listsOfStudents: number[][] = [[]]
    // liste des QCM sélectionnés
    const selectQCM = utils.DOM.getById('select-qcm-choice') as HTMLSelectElement
    if (selectQCM !== null) {
      for (const option of Array.from(selectQCM.options)) {
        if (option.selected && option.value !== '') {
          listsOfQCMs[0].push(option.value)
        }
      }
      // get questions id for each QCM
      for (const qcmId of listsOfQCMs[0]) {
        const qcm = await Qcm.load(qcmId)
        listsOfQuestions[0] = listsOfQuestions[0].concat(qcm.questionsList)
      }
      // check if extract n questions from list
      const haveToExtract = utils.forms.getRadioValue('qcm-slides')
      if (haveToExtract === 'extract') {
        const newList = []
        const copyOfList = listsOfQuestions[0].slice()
        const num = utils.forms.getValue('qcm-slides-number')
        if (num === null || num === '' || num === undefined) {
          console.error('qcm-slides-number not found')
          return
        }
        const number = parseInt(num)
        for (let i = 0; i < number; i++) {
          const random = Math.floor(Math.random() * copyOfList.length)
          newList.push(copyOfList[random])
          copyOfList.splice(random, 1)
        }
        listsOfQuestions[0] = newList
      }
      // shuffle questions
      const orderOfQuestions = utils.forms.getRadioValue('qcm-order-questions')
      if (orderOfQuestions === 'random') {
        shuffleQuestionsMonde[0] = true
        if (haveToExtract !== 'extract') { // si extraction, c'est déjà random
          listsOfQuestions[0].sort(() => Math.random() - 0.5)
        }
      }
      const orderAnswers = utils.forms.getRadioValue('qcm-order-answers')
      // list of shuffled questions
      if (orderAnswers === 'random') {
        shuffleAnswersMode[0] = true
        // on mélange les réponses des questions et on stocke pour l'analyse des scores
        for (const [index, question] of listsOfQuestions[0].entries()) {
          const aQuestion = await Question.load(question)
          if (aQuestion.shuffleMode) {
            const conf = ['A', 'B', 'C', 'D'].slice(0, aQuestion.answers.length - 1)
            conf.sort(() => Math.random() - 0.5)
            listOfConfigs[0][index] = conf
          } else {
            listOfConfigs[0][index] = ''
          }
        }
      }
    } else {
      alert('Veuillez sélectionner au moins un QCM')
      return
    }
    if (mode === 'double') {
      listsOfQCMs.push([])
      listsOfQuestions.push([])
      listOfConfigs.push([])
      const selectQCM2 = utils.DOM.getById('select-qcm-choice0') as HTMLSelectElement
      if (selectQCM2 !== null) {
        for (const option of Array.from(selectQCM2.options)) {
          if (option.selected && option.value !== '') {
            listsOfQCMs[1].push(option.value)
          }
        }
      }
      // get questions id for each QCM
      for (const qcmId of listsOfQCMs[1]) {
        const qcm = await Qcm.load(qcmId)
        listsOfQuestions[1] = listsOfQuestions[1].concat(qcm.questionsList)
      }
      // check if extract n questions from list
      const haveToExtract = utils.forms.getRadioValue('qcm-slides0')
      if (haveToExtract === 'extract') {
        const newList = []
        const copyOfList = listsOfQuestions[1].slice()
        const num = utils.forms.getValue('qcm-slides-number0')
        if (num === null || num === '' || num === undefined) {
          console.error('qcm-slides-number not found')
          return
        }
        const number = parseInt(num)
        for (let i = 0; i < number; i++) {
          const random = Math.floor(Math.random() * copyOfList.length)
          newList.push(copyOfList[random])
          copyOfList.splice(random, 1)
        }
        listsOfQuestions[1] = newList
      }
      // shuffle questions
      const orderOfQuestions = utils.forms.getRadioValue('qcm-order-questions0')
      if (orderOfQuestions === 'random') {
        shuffleQuestionsMonde[1] = true
        if (haveToExtract !== 'extract') { // si extraction, c'est déjà random
          listsOfQuestions[1].sort(() => Math.random() - 0.5)
        }
      }
      const orderAnswers = utils.forms.getRadioValue('qcm-order-answers')
      // list of shuffled questions
      if (orderAnswers === 'random') {
        shuffleAnswersMode[1] = true
        // on mélange les réponses des questions et on stocke pour l'analyse des scores
        for (const [index, question] of listsOfQuestions[1].entries()) {
          const aQuestion = await Question.load(question)
          if (aQuestion.shuffleMode) {
            const conf = ['A', 'B', 'C', 'D'].slice(0, aQuestion.answers.length - 1)
            conf.sort(() => Math.random() - 0.5)
            listOfConfigs[1][index] = conf
          } else {
            listOfConfigs[1][index] = ''
          }
        }
      }
    }
    // listes des élèves
    const selectGroup = utils.DOM.getById('select-group-choice') as HTMLSelectElement
    let group1, group2
    const groupIds = []
    if (selectGroup !== null) {
      for (const option of Array.from(selectGroup.options)) {
        if (option.selected && option.value !== '') {
          groupIds.push(Number(option.value))
        }
      }
      if (groupIds.length > 2) {
        alert('Trop de groupes sélectionnés')
        return
      } else if (mode === 'normal' && groupIds.length > 1) {
        alert('Trop de groupes sélectionnés')
        return
      } else if (mode === 'normal') {
        group1 = Group.getGroupById(Number(groupIds[0]), groups) as Group
        listsOfStudents[0] = Object.keys(group1.students).map((i) => Number(i))
      } else if (mode === 'double' || mode === 'duel') {
        if (groupIds.length === 1) {
          // usage des sous-groupes si existants
          const group0 = Group.getGroupById(Number(groupIds[0]), groups) as Group
          if (group0.subgroups[0].length === 0 || group0.subgroups[1].length === 0) {
            alert('Le groupe sélectionné n\'a pas de sous-groupes défini')
            return
          } else {
            listsOfStudents[0] = group0.subgroups[0]
            listsOfStudents[1] = group0.subgroups[1]
            group1 = new Group('Groupe A')
            for (const id of group0.subgroups[0]) {
              group1.pushStudent(await Student.load(id))
            }
            group2 = new Group('Groupe B')
            for (const id of group0.subgroups[1]) {
              group2.pushStudent(await Student.load(id))
            }
          }
        } else if (groupIds.length === 2) {
          group1 = Group.getGroupById(Number(groupIds[0]), groups) as Group
          group2 = Group.getGroupById(Number(groupIds[1]), groups) as Group
          // comparer les numéros de marqueurs des groupes
          let double = false
          for (const key of Object.keys(group1.students)) {
            for (const key2 of Object.keys(group2.students)) {
              if (group1.students[Number(key)].markerId === group2.students[Number(key2)].markerId) {
                double = true
                break
              }
            }
            if (double) {
              alert('Il y a au moins une carte de numéro identique dans les 2 groupes')
              return
            }
          }
          // listsOfStudents[0] = Object.keys(group1.students).map((i) => Number(i))
          // listsOfStudents[1] = Object.keys(group2.students).map((i) => Number(i))
        }
      }
    }
    const groupsList = [groupIds, listsOfStudents[0], listsOfStudents[1]]
    const questionsList: Array<Array<[string, string | string[]]>> = []
    questionsList.push([])
    for (const [index, question] of listsOfQuestions[0].entries()) {
      questionsList[0].push([question, listOfConfigs[0][index]])
    }
    if (listsOfQuestions[1] !== undefined) {
      questionsList.push([])
      for (const [index, question] of listsOfQuestions[1].entries()) {
        questionsList[1].push([question, listOfConfigs[1][index]])
      }
    }
    // C'est parti
    session = new Session(mode, listsOfQCMs, questionsList, groupsList, shuffleAnswersMode, shuffleQuestionsMonde)
    if (group1 !== undefined) {
      session.constructedGroups[0] = group1
    }
    if (group2 !== undefined) {
      session.constructedGroups[1] = group2
    }
    await session.init()
    // démarrage de la détection
    dectectionWithCamera = false
    if (camera.isReady) {
      const videoElement = utils.DOM.getById('videotest') as HTMLVideoElement
      dectectionWithCamera = detection.start(videoElement)
    }
    const howTostart = utils.forms.getRadioValue('qcm-start')
    utils.DOM.removeClass('QCMCamShow', 'double')
    utils.DOM.removeClass('QCMCamShow', 'duel')
    if (howTostart === 'appel' && !rollCallIsOver && group1 !== undefined) {
      this.callRoll(group1, group2)
      return
    }
    display.showTab('QCMCamShow')
    setStyleSheetColor('destroy')
    let addCache = false
    if (howTostart === 'hidden') addCache = true
    if (session.questions[0].length > 0) {
      // couleurs du qcm
      const qcmparams = Qcm.load(session.qcms[0][0])
      const qcm1 = new Qcm('QCM 1', 'qcmcam2')
      for (const questionconf of session.questions[0]) {
        qcm1.questionsList.push(questionconf[0])
      }
      // TODO : deux qcm possibles, en parallèle
      if (qcmparams !== undefined) {
        await qcmparams.then(async qcm => {
          if (mode === 'double') {
            currentQcm2.set(qcm1)
          } else {
            currentQcm.set(qcm1)
          }
          setStyleSheetColor('1')
          currentQuestionIndex = 1
          const isColored = qcm.coloredAnswers
          await qcm1.loadQuestions().then(
            questions => {
              currentQuestions.set(questions)
              const destination = session.mode === 'double' ? '0' : ''
              this.slidePopulate(questions, destination, addCache, isColored)
              const numero = document.querySelectorAll('.qcm-numero' + destination)
              numero.forEach(el => {
                el.innerHTML = String(1) + ' / ' + String(questions.length)
              })
            }
          ).catch(err => { console.error('Erreur de chargement des questions.', err) })
        }).catch(() => {
          return false
        })
      }
      if (session.mode === 'duel') {
        utils.DOM.addClass('QCMCamShow', 'duel')
      }
      if (session.mode === 'double') {
        utils.DOM.addClass('QCMCamShow', 'double')
        const getqcm = Qcm.load(session.qcms[1][0])
        const qcm2 = new Qcm('QCM 2', 'qcmcam2')
        for (const questionconf of session.questions[1]) {
          qcm2.questionsList.push(questionconf[0])
        }
        if (getqcm !== undefined) {
          await getqcm.then(async qcm => {
            currentQcm.set(qcm2)
            setStyleSheetColor('0')
            currentQuestionIndex2 = 1
            const isColored = qcm.coloredAnswers
            let addCache = false
            if (howTostart === 'hidden') addCache = true
            await qcm2.loadQuestions().then(
              questions => {
                currentQuestions2.set(questions)
                this.slidePopulate(questions, '', addCache, isColored)
                const numero = document.querySelectorAll('#qcm-numero')
                numero.forEach(el => {
                  el.innerHTML = String(1) + ' / ' + String(questions.length)
                })
              }
            ).catch(err => { console.error('Erreur de chargement des questions.', err) })
          }).catch(() => {
            return false
          })
        }
      }
      if (group1 !== undefined && group2 === undefined) {
        this.slideGroupPopulate(group1)
        this.slideMarkersReset()
        votes = new Votes(group1.getMarkerList())
      } else if (group1 !== undefined && group2 !== undefined) {
        this.slideGroupPopulate(group1, '0')
        this.slideMarkersReset('0')
        this.slideGroupPopulate(group2)
        this.slideMarkersReset()
        votes = new Votes(group2.getMarkerList())
        votes2 = new Votes(group1.getMarkerList())
      }
      utils.DOM.removeClass('qm-diaporama-selection', 'is-active')
      // démarrer la détection ne peut commencer avant
      if (dectectionWithCamera && !addCache) {
        this.startDetection()
        if (mode === 'double') {
          this.startDetection('0')
        }
      } else if (!addCache) {
        this.startCountDown()
        if (mode === 'double') {
          this.startCountDown('0')
        }
      }
    }
  },
  callRoll (group1: Group, group2?: Group) {
    utils.DOM.removeClass('qm-diaporama-selection', 'is-active')
    utils.DOM.addClass('qm-callroll', 'is-active')
    const $presentContainer = utils.DOM.getById('presents-container')
    const $absentContainer = utils.DOM.getById('absents-container')
    if ($presentContainer !== null && $absentContainer !== null) {
      $presentContainer.innerHTML = ''
      $absentContainer.innerHTML = ''
    }
    if (group1 !== undefined) {
      this.callRollPopulate(group1)
    }
    if (group2 !== undefined) {
      this.callRollPopulate(group2)
    }
    this.startCallRoll(group1, group2)
  },
  callRollPopulate (group: Group) {
    const $container = utils.DOM.getById('absents-container')
    if ($container !== null) {
      $container.innerHTML = ''
      for (const key in group.students) {
        const student = group.students[key]
        student.present = false
        const $containerstudent = utils.DOM.create('article', { class: 'student', id: 'student' + String(student.markerId) })
        $containerstudent.dataset.markerId = String(student.markerId)
        const $number = utils.DOM.create('div', { text: String(student.markerId), class: 'markerid' })
        const $div = utils.DOM.create('div', { class: 'studentname', text: ((student.firstname ?? '') + ' ' + (student.name).trim() ?? '') })
        $containerstudent.appendChild($number)
        $containerstudent.appendChild($div)
        $container.appendChild($containerstudent)
      }
    }
  },
  callRollSetPresentState (group1: Group, group2?: Group) {
    // changer les participants présents de place
    const $presentContainer = utils.DOM.getById('presents-container')
    const $absentContainer = utils.DOM.getById('absents-container')
    if ($presentContainer !== null && $absentContainer !== null) {
      if ($absentContainer.children.length > 0) {
        for (const absent of Array.from($absentContainer.children)) {
          for (const key in group1.students) {
            const student = group1.students[key]
            if ((absent as HTMLElement).dataset.markerId === String(student.markerId) && student.present) {
              $presentContainer.appendChild(absent)
            }
          }
        }
        if (group2 !== undefined) {
          for (const absent of Array.from($absentContainer.children)) {
            for (const key in group2.students) {
              const student = group2.students[key]
              if ((absent as HTMLElement).dataset.markerId === String(student.markerId) && student.present) {
                $presentContainer.appendChild(absent)
              }
            }
          }
        }
      } else {
        this.stopCallRoll()
      }
    }
  },
  slidePopulate (questions: Question[], second = '', addCache = false, isColored = false) {
    const qcmContainer = utils.DOM.getById('qcm-container' + second)
    if (qcmContainer !== null) {
      qcmContainer.innerHTML = ''
      if (isColored) {
        qcmContainer.classList.add('colored')
      } else {
        qcmContainer.classList.remove('colored')
      }
    }
    if (addCache) {
      this.slideAddCache(second)
    }
    for (const [index, question] of questions.entries()) {
      let defaultClass = 'question minus100'
      if (index === 0) defaultClass = 'question slidein'
      const questionContainer = utils.DOM.create('div', { id: 'questionContainer' + String(index), class: defaultClass })
      if (!isNaN(question.textSize)) questionContainer.style.fontSize = String(question.textSize) + 'em'
      questionContainer.classList.add(question.displayMode)
      const questionHeader = utils.DOM.create('header', { class: 'question-content ' + question.type })
      const $divHeader = utils.DOM.create('div')
      $divHeader.innerHTML = question.content
      questionHeader.appendChild($divHeader)
      const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type }) as HTMLOListElement
      const answersList = [...question.answers]
      // if (question.shuffleMode) utils.array.shuffle(answersList)
      let thisIndex = 0
      if (session.mode === 'double' && second === '') {
        thisIndex = 1
      }
      if (session.questions[thisIndex][index][1] !== undefined) {
        const order = session.questions[thisIndex][index][1]
        for (let i = 0, len = question.answers.length; i < len; i++) {
          answersList[order.indexOf(['A', 'B', 'C', 'D'][i])] = question.answers[i]
        }
      }
      for (const answer of answersList) {
        const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
        if (answer.content === '') answerContent.innerHTML = '<p>&nbsp;</p>'
        else answerContent.innerHTML = answer.content
        if (answer.isCorrect) { answerContent.classList.add('is-correct') }
        answersContainer.appendChild(answerContent)
      }
      questionContainer.appendChild(questionHeader)
      questionContainer.appendChild(answersContainer)
      qcmContainer?.appendChild(questionContainer)
    }
    renderLatex('qcm-container' + second)
    const fin = utils.DOM.create('div', { id: 'slideEnd' + second, class: 'question fin minus100' })
    fin.innerHTML = 'FIN'
    qcmContainer?.appendChild(fin)
    setQCMQuestionFontSize()
  },
  slideAddCache (second = '') {
    const qcmContainer = utils.DOM.getById('qcm-container' + second)
    const cacheIsActiv = document.querySelector('#qcm-container' + second + ' .qcm-cache')
    if (cacheIsActiv !== null) {
      qcmContainer?.removeChild(cacheIsActiv)
      // on démarre la détection quand on enlève le cache
      this.startDetection(second)
      return
    }
    const divCache = utils.DOM.create('div', { id: 'qcm-cache' + second, class: 'qcm-cache' })
    divCache.innerHTML = '<div><i class="ri-play-circle-line ri-5x"></i></div>'
    divCache.onclick = () => { qcmContainer?.removeChild(divCache) }
    qcmContainer?.appendChild(divCache)
  },
  slideGroupPopulate (group: Group, second = '') {
    const $groupContainer = utils.DOM.getById('participant-list' + second)
    const $absentContainer = utils.DOM.create('div', { id: 'absents-list' + second })
    if ($groupContainer !== null) {
      $groupContainer.innerHTML = ''
      currentGroup = group
      const studentsIdsByMarkers = group.orderedByMarkersIdStudentsIds
      for (const key of studentsIdsByMarkers) {
        const student = group.students[key]
        const studentContainer = utils.DOM.create('article', { id: 'studentContainer' + String(key), class: 'student' })
        const studentMarker = utils.DOM.create('div', { id: 'marker' + String(student.markerId), class: 'markerid', text: String(student.markerId) })
        const studentName = utils.DOM.create('div', { class: 'studentname', text: ((student.firstname ?? '') + ' ' + (student.name ?? '')).trim() })
        studentContainer.appendChild(studentMarker)
        studentContainer.appendChild(studentName)
        if (student.present) {
          $groupContainer.appendChild(studentContainer)
        } else {
          $absentContainer.appendChild(studentContainer)
        }
      }
      if ($absentContainer.children.length > 0) {
        const $header = utils.DOM.create('h3', { text: 'Absents' })
        $absentContainer.prepend($header)
        $groupContainer.appendChild($absentContainer)
      }
    }
  },
  showNamesOfStudents (second = ''): void {
    document.getElementById('participant-list' + String(second))?.classList.toggle('onlyNumbers')
  },
  showAnswersOfStudents (second = ''): void {
    const list = Array.from(document.querySelectorAll('#participant-list' + String(second) + ' .student'))
    for (const el of list) {
      continue
    }
  },
  slideMarkersReset (second = ''): void {
    const locationToReset = [second]
    if (session.mode === 'duel') locationToReset.push('0')
    for (const second of locationToReset) {
      document.querySelectorAll('#participant-list' + second + ' .markerid').forEach(el => {
        el.className = 'markerid'
      })
    }
  },
  slideMarkerSetAnswerState () {
    const thisvotes = [votes]
    if (session.mode !== 'normal') thisvotes.push(votes2)
    for (const vote of thisvotes) {
      for (const id in vote.markersAnswers) {
        const answer = vote.markersAnswers[id][currentQuestionIndex - 1]
        if (answer !== undefined) {
          const lastVote = answer.history[answer.history.length - 1]
          if (lastVote === undefined) continue
          const marker = utils.DOM.getById('marker' + id)
          if (marker !== null) {
            if (vote.markersAnswers[id][currentQuestionIndex - 1].value.length > 0) {
              utils.DOM.addClass('marker' + id, 'hasVoted')
            }
            if (answer.history.length > 1 && marker.dataset.vote !== lastVote[0]) {
              let classVote = ('addVote')
              if (lastVote[1] === '-') classVote = 'removeVote'
              utils.DOM.addClass('marker' + id, classVote)
              setTimeout(() => { utils.DOM.removeClass('marker' + id, classVote) }, 3000)
            }
            marker.dataset.vote = lastVote[0]
          }
        }
      }
    }
  },
  nextQuestion (second = '') {
    let qcm, current, numero
    if (second === '') {
      qcm = get(currentQcm)
      current = currentQuestionIndex
      numero = document.querySelectorAll('.qcm-numero')
    } else {
      qcm = get(currentQcm2)
      current = currentQuestionIndex2
      numero = document.querySelectorAll('#qcm-numero0')
    }
    if (qcm !== undefined) {
      const total = qcm.questionsList.length
      if (total > current) {
        const slide0 = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current) + ')')
        if (slide0 !== null) {
          slide0.classList.remove('slidein')
          slide0.classList.add('slideout')
          setTimeout(() => {
            slide0.classList.add('is-hidden')
          }, 500)
        }
        const slide1 = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current + 1) + ')')
        if (slide1 !== null) {
          slide1.classList.remove('minus100')
          slide1.classList.add('slidein')
        }
        numero.forEach(el => {
          el.innerHTML = String(Number(current) + 1) + ' / ' + String(total)
        })
        if (session.mode === 'duel') {
          currentQuestionIndex++
          currentQuestionIndex2++
        } else if (second === '') {
          currentQuestionIndex++
        } else {
          currentQuestionIndex2++
        }
        this.slideMarkersReset()
        if (dectectionWithCamera) this.startDetection(second)
        else this.startCountDown(second)
      } else {
        if (dectectionWithCamera) this.stopDetection(second)
        // arrêt de la camera
        const videoElement = utils.DOM.getById('videotest') as HTMLVideoElement
        camera.stop(videoElement)
        const slide0 = document.querySelector('#qcm-container' + second + ' .question:nth-of-type(' + String(current) + ')')
        if (slide0 !== null) {
          slide0.classList.remove('slidein')
          slide0.classList.add('slideout', 'minus100')
          setTimeout(() => {
            slide0.classList.add('is-hidden')
          }, 500)
        }
        const slideEnd = document.getElementById('slideEnd' + second)
        slideEnd?.classList.remove('minus100')
        slideEnd?.classList.add('slidein')
      }
    }
  },
  showGoodAnswer (second = '') {
    let qcmIndex, current
    if (second === '') {
      qcmIndex = currentQuestionIndex - 1
      current = get(currentQcm)
    } else {
      qcmIndex = currentQuestionIndex2 - 1
      current = get(currentQcm2)
    }
    if (current !== undefined && qcmIndex >= 0) {
      const slide = document.querySelector('#qcm-container' + second + ' #questionContainer' + String(qcmIndex))
      if (slide !== null) {
        slide.classList.toggle('showCorrectAnswers')
      }
    }
  },
  createSelect (list: string[] | number[], selected?: string | number): HTMLSelectElement {
    const dom = utils.DOM.create('select') as HTMLSelectElement
    for (const value of list) {
      const option = utils.DOM.createOption({ value: String(value), text: String(value) })
      if (value === selected) {
        option.selected = true
      }
      dom.appendChild(option)
    }
    return dom
  },
  createGroupCheckList (student: Student, groups: Group[]): HTMLElement {
    const dom = utils.DOM.create('div', { class: 'group-checklist field' })
    for (const group of groups) {
      const checkbox = utils.DOM.createInput({ type: 'checkbox', id: 'check' + group.name, value: group.name, class: 'is-checkradio' })
      if (student.groups.includes(group.name)) checkbox.checked = true
      const label = utils.DOM.create('label', { text: group.name }) as HTMLLabelElement
      label.htmlFor = 'check' + group.name
      dom.appendChild(checkbox)
      dom.appendChild(label)
      checkbox.onclick = async () => {
        if (checkbox.checked) {
          await student.addToGroup(group)
          group.students[student.id] = student
        } else {
          await student.removeFromGroup(group)
          await group.removeStudent(student)
        }
      }
    }
    return dom
  },
  showQRCode: function (peerId: string): void {
    // do nothing now
  },
  peerConnected: function () {
    utils.DOM.addClass('btnportable', 'is-hidden')
    utils.DOM.removeClass('btnstopportable', 'is-hidden')
  },
  connectedMessage: function () {
    utils.DOM.text('cameras-list', language.dictionary.messages.connexionestablished)
    utils.DOM.removeClass('qrious', 'montre')
    utils.DOM.addClass('qrious', 'cache')
    // on enlève le cache gris des question si présent
    // diaporama.toggleCacheQuestions(true)
  }
}

interface Display {
  inlineEditors: any[]
  showTab: (arg0: string) => void
  restoreSettings: (arg0: Config) => void
  saveSettings: () => void
  changeOpinion: (arg0: string) => void
  changeAutoStopOption: (arg0: string) => void
  setLanguage: (arg0: string) => void
  setDefaultSlideTime: (arg0: string) => void
  QCMCamOptions: (arg0: Group[], arg1: QcmList) => Promise<any>
  setQCMParameter: (arg0: string) => void
  resetDefaultColors: () => void
  setDefaultColor: (index: number, colorValue: string) => void
  updateColors: () => void
  setQCMDefaultColors: () => void
  setQCMAnswerColor: (index: number, colorValue: string) => void
  refreshCamerasList: (arg0?: HTMLSelectElement) => Promise<void>
  showQuestionTab: (arg0: string) => void
  GroupList: (arg0: Group[]) => void
  GroupImportString: (arg0: string, groups: Group[]) => Promise<void>
  GroupStudentsList: (arg0: number, arg1: Group[]) => void
  createSubgroups: (arg0: Group[]) => void
  createStudentCard: (arg0: Student) => HTMLElement
  displaySubgroups: (group: Group) => void
  createRandomSubgroups: () => void
  createSubgroupsByVote: () => void
  startVoteForSubgroup: (group: Group) => void
  confirmSubGroups: () => Promise<void>
  unActiveGroupList: () => void
  editNewStudent: (arg0: HTMLElement, arg1: Group, arg2: Group[]) => Promise<void>
  createSelect: (arg0: number[], arg1: number) => any
  createGroupCheckList: (arg0: Student, arg1: Group[]) => any
  unActiveQCMList: () => void
  emptyQCMQuestionsList: () => void
  QCMDelete: (arg0: QcmList) => void
  resetGroupStudentsList: () => void
  cameraInterface: (arg0: { firstSlide: string, numberOfQuestions: number, camera: string, mode: string }) => void
  slideAddCache: (arg0: string) => void
  slidePopulate: (arg0: Question[], arg1?: string, arg2?: boolean, arg3?: boolean) => void
  slideGroupPopulate: (arg0: Group, arg1?: string) => void
  callRoll: (arg0: Group, arg1?: Group) => void
  startCallRoll: (arg0: Group, arg1?: Group) => void
  stopCallRoll: () => void
  callRollSetPresentState: (arg0: Group, arg1?: Group) => void
  callRollPopulate: (arg0: Group) => void
  startQCM: (arg0: Group[], arg2?: boolean) => Promise<void>
  slideMarkerSetAnswerState: () => void
  nextQuestion: (arg0?: string) => void
  startDetection: (arg0?: string) => void
  startCountDown: (arg0?: string) => void
  stopDetection: (arg0?: string) => boolean
  showGoodAnswer: (arg0?: string) => void
  slideMarkersReset: (arg0?: string) => void
  statisticsDisplay: (arg0: Group[]) => void
  questionStatistics: (index: number, container: HTMLElement, question?: Question) => void
  sessionStatistics: (container: HTMLElement, session: Session) => Promise<void>
  answersStatistics: (votes: Votes[], index: number, targetDiv: HTMLElement) => void
  appendStatBar: (li: HTMLElement, color: string, percent: number) => void
  studentStatistics: (student: Student, arg1: Array<[number, number, string]>, questions: Question[]) => HTMLElement
  showGoodAnswersOfStudents: () => void
  showAnswersOfStudents: (second?: string) => void
  showNamesOfStudents: (arg0?: string) => void
  displayStatsOfAnswers: (arg0?: string) => void
  showQRCode: (peerId: string) => void
  peerConnected: () => void
  connectedMessage: () => void
}

interface voteRecord {
  value: string[]
  timestamp: number
  temporaryValue: string
  vues: number
  history: Array<[string, string]>
}

export { display as default }
