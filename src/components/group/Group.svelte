<script lang="ts">
  import { onMount } from 'svelte'
  import ModalImportGroups from './ModalImportGroups.svelte'
  import ModalGroupMaker from '../show/settings/ModalGroupMaker.svelte'
  import { groups, currentGroup } from '../../lib/ts/services/store'
  import Group from '../../lib/ts/models/group'
  import { showModal } from '../../lib/ts/services/modal'
  import utils from '../../lib/ts/services/utils'
  import Student from '../../lib/ts/models/student'
  import storage from '../../lib/ts/services/storage'
  import { t, currentLocale } from '../../lib/ts/services/i18n'

  let modalImportGroups: ModalImportGroups
  // [fork Primaria] orden de la lista: alfabético, por nº de tarjeta, por subgrupo o
  // manual (arrastrando). El orden manual se guarda solo en este navegador.
  type SortMode = 'alpha' | 'number' | 'subgroup' | 'manual'
  const SORT_KEY = 'fork-group-sort'
  const ORDER_KEY = 'fork-group-order-'
  const savedSort = localStorage.getItem(SORT_KEY)
  let sortMode: SortMode = savedSort === 'number' || savedSort === 'subgroup' || savedSort === 'manual' ? savedSort : 'alpha'
  function setSortMode (mode: SortMode): void {
    sortMode = mode
    localStorage.setItem(SORT_KEY, mode)
  }
  function manualOrder (group: Group): number[] {
    let saved: unknown = []
    try { saved = JSON.parse(localStorage.getItem(ORDER_KEY + String(group.id)) ?? '[]') } catch { saved = [] }
    const ids = new Set(Object.keys(group.students).map(Number))
    const order = (Array.isArray(saved) ? saved.map(Number) : []).filter(id => ids.has(id))
    const seen = new Set(order)
    return [...order, ...group.alphabeticalStudentIds.filter(id => !seen.has(id))]
  }
  function moveStudent (group: Group, moved: number, target: number, after: boolean): void {
    const order = orderedStudentIds(group).filter(id => id !== moved)
    const at = order.indexOf(target)
    order.splice(at < 0 ? order.length : at + (after ? 1 : 0), 0, moved)
    localStorage.setItem(ORDER_KEY + String(group.id), JSON.stringify(order))
    setSortMode('manual')
  }
  // un solo menú de acciones abierto; se cierra al pulsar fuera o con Escape
  function closeStudentMenus (except?: Element): void {
    document.querySelectorAll('#students-list .dropdown.is-active').forEach(el => { if (el !== except) el.classList.remove('is-active') })
  }
  function onDocumentClick (event: MouseEvent): void {
    if (!(event.target instanceof Element) || event.target.closest('#students-list .dropdown') === null) closeStudentMenus()
  }
  function onDocumentKey (event: KeyboardEvent): void { if (event.key === 'Escape') closeStudentMenus() }
  // Groupe actuellement affiché dans #students-list, mémorisé pour pouvoir
  // rafraîchir son contenu (traductions) quand la langue change.
  let selectedGroupId: number | undefined

  onMount(() => {
    GroupList($groups)
  })

  // $groups est chargé de façon asynchrone par App.svelte au démarrage (boucle
  // de Group.remake() par groupe) : sur un chargement direct de ?view=group,
  // onMount ci-dessus peut s'exécuter avant que le store soit peuplé, affichant
  // "Pas de groupe" de façon permanente puisque rien ne relance GroupList()
  // ensuite. Le garde $groups.length > 0 évite un appel redondant/prématuré
  // au tout premier rendu (store encore vide, DOM #groups-list pas nécessairement
  // prêt) tout en redéclenchant GroupList() dès que les groupes arrivent
  // réellement - même pattern déjà utilisé par QCMSelection.svelte pour $qcms/$groups.
  $: if ($groups.length > 0) {
    GroupList($groups)
  }

  // Les listes de groupes/élèves sont construites impérativement en JS (innerHTML,
  // createElement...), donc {#key $currentLocale} sur le template seul ne suffit
  // pas à les retraduire (voir services/i18n.ts) : on reconstruit explicitement
  // ces zones au changement de langue, comme au changement de $groups ci-dessus.
  $: if ($currentLocale) {
    GroupList($groups)
    if (selectedGroupId !== undefined) {
      GroupStudentsList(selectedGroupId, $groups)
    } else {
      resetGroupStudentsList()
    }
  }

  function GroupList (groups: Group[]): void {
    const dom = utils.DOM.getById('groups-list') as HTMLUListElement | null
    // $groups peut déjà être peuplé au moment où CE composant est (ré)instancié
    // (ex. revenir sur l'onglet Groupes après l'avoir déjà quitté une fois dans la
    // même session) : la clause réactive ci-dessus s'évalue alors dès la
    // construction du composant, avant que son fragment DOM soit monté —
    // contrairement au tout premier chargement de l'appli (seul cas déjà couvert
    // par le commentaire ci-dessus), où $groups est encore vide à cet instant et
    // cette même clause ne fait donc rien. onMount() rappelle de toute façon
    // GroupList() une fois le DOM réellement monté, donc un appel prématuré ici
    // est un no-op sûr.
    if (dom === null) return
    if (groups.length > 0) {
      dom.innerHTML = ''
      for (const group of groups) {
        const li = utils.DOM.create('li')
        const anchor = utils.DOM.createAnchor({ text: group.name })
        anchor.dataset.id = String(group.id)
        anchor.onclick = () => {
          storage.db.store_data.put({ uid: 'QCMCamlatestSelectedGroup', data: String(group.id) })
          selectedGroupId = group.id
          GroupStudentsList(group.id, groups)
          unActiveGroupList()
          anchor.classList.add('is-active')
        }
        li.appendChild(anchor)
        dom.appendChild(li)
      }
      if (groups.length === 1) {
        const onlyAnchor = dom.querySelector('a') as HTMLAnchorElement | null
        onlyAnchor?.click()
      }
    } else {
      dom.innerHTML = '<li>' + t('group.list.empty') + '</li>'
    }
  }

  function orderedStudentIds (group: Group): number[] {
    if (sortMode === 'alpha') return group.alphabeticalStudentIds
    if (sortMode === 'manual') return manualOrder(group)
    if (sortMode === 'number') return Object.keys(group.students).map(Number).sort((a, b) => group.students[a].markerId - group.students[b].markerId)
    const sortAlpha = (ids: number[]): number[] => ids.slice().sort((a, b) => {
      const studentA = group.students[a]
      const studentB = group.students[b]
      return studentA.name.localeCompare(studentB.name) || studentA.firstname.localeCompare(studentB.firstname)
    })
    const [subgroupA, subgroupB] = group.subgroups
    const assigned = new Set([...subgroupA, ...subgroupB])
    const unassigned = Object.keys(group.students).map(Number).filter((studentId) => !assigned.has(studentId))
    return [...sortAlpha(subgroupA), ...sortAlpha(subgroupB), ...sortAlpha(unassigned)]
  }

  function studentSubgroupLabel (group: Group, studentId: number): string {
    if (group.subgroups[0].includes(studentId)) return 'A'
    if (group.subgroups[1].includes(studentId)) return 'B'
    return '—'
  }

  function createSubgroupStudentCard (student: Student): HTMLElement {
    const card = utils.DOM.create('article', { class: 'student pointer', id: 'gp-student' + String(student.markerId) })
    card.dataset.markerId = String(student.markerId)
    const cardMarker = utils.DOM.create('div', { class: 'markerid', text: String(student.markerId) })
    const cardName = utils.DOM.create('div', { class: 'studentname', text: (student.name ?? '') + ' ' + (student.firstname ?? '') })
    card.appendChild(cardMarker)
    card.appendChild(cardName)
    return card
  }

  function displaySubgroupCards (group: Group): void {
    const containerA = utils.DOM.getById('gpA-container') as HTMLElement | null
    const containerB = utils.DOM.getById('gpB-container') as HTMLElement | null
    if (containerA === null || containerB === null) return
    const containers = [containerA, containerB]
    for (const [key, subgroup] of group.subgroups.entries()) {
      containers[key].innerHTML = '';
      ((containers[key].parentNode as HTMLElement).querySelector('.label') as HTMLLabelElement).innerText = t('group.subgroups.label', { letter: ['A', 'B'][key], count: subgroup.length })
      for (const studentId of subgroup) {
        const student = group.students[studentId]
        if (student === undefined) {
          // suppression du sous groupe
          group.subgroups[key].splice(group.subgroups[key].indexOf(Number(studentId)), 1)
          group.save()
          displaySubgroupCards(group)
          return
        }
        const studentCard = createSubgroupStudentCard(student)
        studentCard.onclick = () => {
          group.moveToSubgroup(1 - key, student.id)
          displaySubgroupCards(group)
        }
        containers[key].appendChild(studentCard)
      }
    }
    // rafraîchit l'affichage du groupe sélectionné (colonne sous-groupe / tri) à chaque
    // création ou modification des sous-groupes (aléatoire, appel, bascule manuelle)
    GroupStudentsList(group.id, $groups)
  }

  function openSubgroupManager (group: Group): void {
    currentGroup.set(group)
    if (group.subgroups[0].length === 0) {
      for (const key in group.students) {
        group.moveToSubgroup(0, Number(key))
      }
    }
    showModal('qm-gp-maker')
    displaySubgroupCards(group)
  }

  function GroupStudentsList (id: number, groups: Group[]): void {
    if (id !== undefined) {
      let hasBackGroundLight = true
      const dom0 = utils.DOM.getById('students-list')
      let students: Record<number, Student> = []
      const group = Group.getGroupById(id, groups)
      const dom = utils.DOM.create('div', { class: 'grid' })
      if (group !== undefined) {
        students = group.students
        if (dom0 !== null) {
          dom0.innerHTML = ''
          dom0?.classList.add('fixed-grid', 'has-12-cols')
          dom0?.appendChild(dom)
          const groupNameH4 = document.createElement('h4')
          groupNameH4.className = 'cell has-background-grey-lighter is-col-span-7 p-3 has-text-weight-bold is-size-3'
          groupNameH4.innerText = t('group.detail.titlePrefix')
          const groupNameContent = utils.DOM.create('span', { id: 'group-name-content', text: group.name })
          groupNameContent.onfocus = () => {
            if (groupNameContent.innerText === t('group.new.defaultName')) groupNameContent.innerText = ''
          }
          let groupNameValue = group.name
          groupNameH4.appendChild(groupNameContent)
          groupNameH4.appendChild(document.createTextNode(t('group.detail.titleSuffix')))
          const divStudentsGroupCommands = utils.DOM.create('div', { id: 'students-list-commands', class: 'cell is-col-span-5 has-text-right' })
          const btnAddStudent = utils.DOM.createButton({ class: 'button', id: 'btn-add-student', html: '<img src="./images/plus-circle-1427-svgrepo-com.svg" style="height:1.5em">', title: t('group.students.addTitle') })
          divStudentsGroupCommands.appendChild(btnAddStudent)
          const btnEditGroupName = utils.DOM.createButton({ class: 'button is-info', id: 'btn-edit-group-name', html: '<i class="ri-edit-line"></i>' })
          divStudentsGroupCommands.appendChild(btnEditGroupName)
          const btnValidateGroupName = utils.DOM.createButton({ class: 'button is-success is-hidden is-light', id: 'btn-validate-edit-group-name', html: '<i class="ri-checkbox-circle-line"></i>' })
          divStudentsGroupCommands.appendChild(btnValidateGroupName)
          const btnCancelGroupName = utils.DOM.createButton({ class: 'button is-danger is-hidden is-light', id: 'btn-cancel-edit-group-name', html: '<i class="ri-close-circle-line"></i>' })
          divStudentsGroupCommands.appendChild(btnCancelGroupName)
          const btnDeleteGroup = utils.DOM.createButton({ class: 'button is-danger', id: 'btn-group-delete', html: '<i class="ri-delete-bin-line"></i>' })
          divStudentsGroupCommands.appendChild(btnDeleteGroup)
          const btnManageSubgroups = utils.DOM.createButton({ class: 'button is-link ml-2', id: 'btn-manage-subgroups', html: '<i class="ri-group-line"></i> ' + t('group.subgroups.manage'), title: t('group.subgroups.manageTitle') })
          divStudentsGroupCommands.appendChild(btnManageSubgroups)
          btnManageSubgroups.onclick = () => {
            openSubgroupManager(group)
          }
          btnAddStudent.onclick = () => {
            (document.getElementById('fork-quick-student') as HTMLInputElement | null)?.focus()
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
                alert(t('group.name.duplicate'))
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
                GroupList(groups)
                GroupStudentsList(group.id, groups)
              }
            } else {
              alert(t('group.name.empty'))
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
            if (confirm(t('group.delete.confirm', { name: group.name }))) {
              for (const [index, group] of groups.entries()) {
                if (group.id === id) {
                  await Group.deleteGroup(group)
                  groups.splice(index, 1)
                  if (storage.isAvailable()) {
                    const data = []
                    for (const agroup of groups) {
                      data.push(agroup.id)
                    }
                    storage.db.store_data.put({ uid: 'QCMCamGroups', data: JSON.stringify(data) })
                  }
                  GroupList(groups)
                  selectedGroupId = undefined
                  resetGroupStudentsList()
                  break
                }
              }
            }
          }
          dom.appendChild(groupNameH4)
          dom.appendChild(divStudentsGroupCommands)
          // [fork Primaria] nº de tarjeta delante y una sola columna «Nombre»; pulsar
          // un encabezado ordena por él
          const headerMarker = utils.DOM.create('header', { class: 'cell pointer has-text-centered' })
          headerMarker.title = t('group.table.marker') + ' · ' + t('fork.group.sortNumber')
          headerMarker.appendChild(document.createTextNode(t('fork.group.cardShort') + ' '))
          headerMarker.appendChild(utils.DOM.create('i', { class: 'ri-arrow-up-down-line' + (sortMode === 'number' ? ' has-text-link' : ' has-text-grey-light') }))
          headerMarker.onclick = () => {
            setSortMode('number')
            GroupStudentsList(id, groups)
          }
          dom.appendChild(headerMarker)
          const headerNom = utils.DOM.create('header', { class: 'cell pointer fork-col-6' })
          headerNom.title = t('fork.group.sortAlpha')
          headerNom.appendChild(document.createTextNode(t('fork.group.name') + ' '))
          headerNom.appendChild(utils.DOM.create('i', { class: 'ri-arrow-up-down-line' + (sortMode === 'alpha' ? ' has-text-link' : ' has-text-grey-light') }))
          if (sortMode === 'manual') headerNom.appendChild(utils.DOM.create('span', { class: 'fork-manual-sort', text: t('fork.group.manualOrder') }))
          headerNom.onclick = () => {
            setSortMode('alpha')
            GroupStudentsList(id, groups)
          }
          dom.appendChild(headerNom)
          const headerSubgroup = utils.DOM.create('header', { class: 'cell pointer has-text-centered' })
          headerSubgroup.appendChild(document.createTextNode(t('group.table.subgroup') + ' '))
          headerSubgroup.appendChild(utils.DOM.create('i', { class: 'ri-arrow-up-down-line' + (sortMode === 'subgroup' ? ' has-text-link' : ' has-text-grey-light') }))
          headerSubgroup.onclick = () => {
            setSortMode('subgroup')
            GroupStudentsList(id, groups)
          }
          dom.appendChild(utils.DOM.create('header', { class: 'cell is-col-span-2 has-text-centered', text: t('group.table.groups') }))
          dom.appendChild(headerSubgroup)
          dom.appendChild(utils.DOM.create('header', { class: 'cell is-col-span-2' }))
        }
        const orderedStudents = orderedStudentIds(group)
        for (const studentId of orderedStudents) {
          const background = hasBackGroundLight ? ' has-background-light' : ''
          hasBackGroundLight = !hasBackGroundLight
          const student = students[studentId]
          // [fork] nº de tarjeta delante; la fila se reordena arrastrando el número o el nombre
          const divMarker = utils.DOM.create('div', { class: 'cell has-text-centered fork-drag-row' + background })
          divMarker.appendChild(utils.DOM.create('i', { class: 'ri-draggable fork-drag-handle' }))
          const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) })
          divMarker.appendChild(spanNumeroMarker)
          dom.appendChild(divMarker)
          const header = utils.DOM.create('header', { class: 'cell fork-col-6 fork-drag-row' + background, text: fullName(student) })
          dom.appendChild(header)
          for (const cell of [divMarker, header]) {
            cell.draggable = true
            cell.title = t('fork.group.dragToSort')
            cell.dataset.studentId = String(studentId)
            cell.addEventListener('dragstart', (event) => {
              event.dataTransfer?.setData('text/x-fork-student', String(studentId))
              if (event.dataTransfer !== null) event.dataTransfer.effectAllowed = 'move'
              dom.classList.add('fork-dragging')
            })
            cell.addEventListener('dragend', () => {
              dom.classList.remove('fork-dragging')
              dom.querySelectorAll('.fork-drop-before, .fork-drop-after').forEach(el => { el.classList.remove('fork-drop-before', 'fork-drop-after') })
            })
            cell.addEventListener('dragover', (event) => {
              if (event.dataTransfer?.types.includes('text/x-fork-student') !== true) return
              event.preventDefault()
              const rect = cell.getBoundingClientRect()
              const after = event.clientY > rect.top + rect.height / 2
              dom.querySelectorAll('.fork-drop-before, .fork-drop-after').forEach(el => { el.classList.remove('fork-drop-before', 'fork-drop-after') })
              header.classList.add(after ? 'fork-drop-after' : 'fork-drop-before')
              divMarker.classList.add(after ? 'fork-drop-after' : 'fork-drop-before')
            })
            cell.addEventListener('drop', (event) => {
              const moved = Number(event.dataTransfer?.getData('text/x-fork-student'))
              if (!Number.isFinite(moved) || moved === studentId || group.students[moved] === undefined) return
              event.preventDefault()
              const rect = cell.getBoundingClientRect()
              moveStudent(group, moved, studentId, event.clientY > rect.top + rect.height / 2)
              GroupStudentsList(id, groups)
            })
          }
          // [fork] columna de nombre única: header2 ya no se muestra
          const header2 = utils.DOM.create('header', { class: 'is-hidden', text: student.firstname })
          const divGroup = utils.DOM.create('div', { class: 'cell is-col-span-2 has-text-centered' + background, text: student.groups.join(', ') })
          dom.appendChild(divGroup)
          const divSubgroup = utils.DOM.create('div', { class: 'cell has-text-centered' + background, text: studentSubgroupLabel(group, studentId) })
          dom.appendChild(divSubgroup)
          const divContainerActions = utils.DOM.create('div', { class: 'cell is-col-span-2' })
          const divDropDownActions = utils.DOM.create('div', { class: 'dropdown' })
          divContainerActions.appendChild(divDropDownActions)
          const divDropDownTrigger = utils.DOM.create('div', { class: 'dropdown-trigger' })
          divDropDownActions.appendChild(divDropDownTrigger)
          const buttonDropDownTrigger = utils.DOM.createButton({ class: 'button' })
          buttonDropDownTrigger.setAttribute('aria-haspopup', 'true')
          buttonDropDownTrigger.setAttribute('aria-controls', 'dropdown-menu')
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { text: t('group.actions.label') }))
          buttonDropDownTrigger.appendChild(utils.DOM.create('span', { class: 'icon is-small' }).appendChild(utils.DOM.create('i', { class: 'ri-arrow-down-s-line' })))
          buttonDropDownTrigger.onclick = () => {
            // [fork] antes buscaba los menús dentro de «.student» (que aquí no existe)
            // y el menú abierto no se podía cerrar
            closeStudentMenus(divDropDownActions)
            divDropDownActions.classList.toggle('is-active')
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
          buttonPrintMarker.appendChild(document.createTextNode(' ' + t('group.actions.marker')))
          buttonPrintMarker.onclick = () => {
            divDropDownActions.classList.remove('is-active')
            const fenetre = window.open('?view=marker&action=generate&id=' + String(student.markerId) + '&name=' + student.firstname + (student.name !== '' ? ' ' + student.name : ''))
            if (fenetre !== null) fenetre.onclose = () => { return false }
          }
          divDropDownContent.appendChild(buttonPrintMarker)
          const buttonEdit = utils.DOM.createAnchor({ class: 'dropdown-item' })
          const i = utils.DOM.create('i', { class: 'ri-edit-line' })
          buttonEdit.appendChild(i)
          buttonEdit.appendChild(document.createTextNode(' ' + t('group.actions.edit')))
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
            // mientras se edita, la fila no se arrastra (se podría seleccionar texto)
            header.draggable = false
            divMarker.draggable = false
            spanNumeroMarker.innerHTML = ''
            const listOfDisponibleMarkers = group.getListOfDisponibleMarkers()
            listOfDisponibleMarkers.unshift(0, student.markerId)
            const selectMarkerId = createSelect(listOfDisponibleMarkers, student.markerId)
            selectMarkerId.classList.add('select')
            selectMarkerId.onchange = () => { student.markerId = Number(selectMarkerId.value) }
            spanNumeroMarker.appendChild(selectMarkerId)
            header.classList.add('has-background-link-light')
            header2.classList.add('has-background-link-light')
            const editGroupsButton = utils.DOM.createButton({ html: '<i class="ri-user-follow-line"></i>', class: 'button is-small' })
            divGroup.appendChild(editGroupsButton)
            const modal = createGroupCheckList(student, groups)
            modal.classList.add('is-hidden', 'modal-select-student-groups')
            divGroup.appendChild(modal)
            editGroupsButton.onclick = () => {
              modal.classList.toggle('is-hidden')
            }
            const confirmButton = utils.DOM.createButton({ html: '<i class="ri-checkbox-circle-line"></i>', class: 'is-success button ml-3 is-outlined is-small', title: t('group.actions.confirmTitle') })
            divContainerActions.appendChild(confirmButton)
            const cancelButton = utils.DOM.createButton({ html: '<i class="ri-close-circle-line"></i>', class: 'is-danger button ml-3 is-outlined is-small', title: t('group.actions.cancelTitle') })
            divContainerActions.appendChild(cancelButton)
            confirmButton.onclick = async () => {
              header.contentEditable = 'false'
              header.classList.remove('has-background-link-light')
              header2.contentEditable = 'false'
              header2.classList.remove('has-background-link-light')
              spanNumeroMarker.innerText = String(student.markerId)
              const typedName = header.innerText.trim()
              if (typedName !== '' && typedName !== [name, firstname].filter(Boolean).join(' ')) {
                student.name = typedName
                student.firstname = ''
              }
              if (name !== student.name) changes = true
              if (firstname !== student.firstname) changes = true
              if (markerId !== student.markerId) changes = true
              const StudentGroupList = student.groups.slice().sort()
              if (!(groupList.length === StudentGroupList.length && groupList.slice().sort().every((value, index) => value === StudentGroupList[index]))) changes = true
              divGroup.removeChild(editGroupsButton)
              divGroup.removeChild(modal)
              divGroup.innerText = student.groups.join(', ')
              divContainerActions.removeChild(confirmButton)
              divContainerActions.removeChild(cancelButton)
              divDropDownActions.classList.remove('is-hidden')
              // sauvegarde
              if (changes && storage.isAvailable()) {
                await student.save()
              }
              GroupStudentsList(group.id, groups)
            }
            cancelButton.onclick = () => {
              header.contentEditable = 'false'
              header.classList.remove('has-background-link-light')
              header2.contentEditable = 'false'
              header2.classList.remove('has-background-link-light')
              spanNumeroMarker.innerText = String(markerId)
              header.draggable = true
              divMarker.draggable = true
              header.innerText = [name, firstname].filter(Boolean).join(' ')
              header2.innerText = firstname
              divGroup.removeChild(editGroupsButton)
              divGroup.removeChild(modal)
              divGroup.innerText = groupList.join(', ')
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
          buttonRemove.appendChild(document.createTextNode(' ' + t('group.actions.remove')))
          buttonRemove.onclick = async () => {
            divDropDownActions.classList.remove('is-active')
            if (confirm(t('group.student.deleteConfirm', { name: student.name }))) {
              await group.removeStudentById(student.id)
              GroupStudentsList(id, groups)
            }
          }
          divDropDownContent.appendChild(buttonRemove)
          dom?.appendChild(divContainerActions)
        }
        if (group !== undefined) dom.appendChild(quickAddRow(group, groups))
      }
    }
  }

  // [fork Primaria] alta rápida: se escribe un nombre, Intro, y el siguiente.
  // Cada alumno se guarda al instante con la primera tarjeta libre (orden 1, 2, 3…).
  // Pegar varias líneas añade un alumno por línea.
  function fullName (student: Student): string {
    return [student.name, student.firstname].filter(part => part !== undefined && part !== '').join(' ')
  }

  function quickAddRow (group: Group, groups: Group[]): HTMLElement {
    const row = utils.DOM.create('div', { class: 'cell fork-quick-add' })
    const input = document.createElement('input')
    input.id = 'fork-quick-student'
    input.className = 'input'
    input.type = 'text'
    input.autocomplete = 'off'
    input.placeholder = t('fork.group.quickPlaceholder')
    const next = utils.DOM.create('span', { class: 'fork-quick-next', text: t('fork.group.nextCard', { n: group.getListOfDisponibleMarkers()[0] }) })
    let busy = false
    async function add (lines: string[]): Promise<void> {
      const names = lines.map(line => line.trim()).filter(line => line !== '')
      if (names.length === 0 || busy) return
      busy = true
      try {
        for (const name of names) {
          await group.addStudent(name, '', group.getListOfDisponibleMarkers()[0])
        }
      } finally {
        busy = false
      }
      GroupStudentsList(group.id, groups)
      const fresh = document.getElementById('fork-quick-student')
      fresh?.focus()
      fresh?.scrollIntoView({ block: 'nearest' })
    }
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      add([input.value]).catch(err => { console.warn('quick add', err) })
    })
    input.addEventListener('paste', event => {
      const text = event.clipboardData?.getData('text') ?? ''
      if (!text.includes('\n')) return
      event.preventDefault()
      add(text.split(/\r?\n/)).catch(err => { console.warn('quick add', err) })
    })
    row.appendChild(input)
    row.appendChild(next)
    if (Object.keys(group.students).length === 0) setTimeout(() => { input.focus() }, 0)
    return row
  }

  function unActiveGroupList () {
    document.querySelectorAll('#groups-list.menu-list > li > a').forEach(el => { el.classList.remove('is-active') })
  }

  async function editNewStudent (dom: HTMLElement, group: Group, groups: Group[]): Promise<void> {
    const student = new Student(t('group.student.defaultName'), t('group.student.defaultFirstname'), [group.name], 0)
    await student.init(group.id)
    const header = utils.DOM.create('header', { class: 'cell is-col-span-3', text: student.name })
    const header2 = utils.DOM.create('header', { class: 'cell is-col-span-3', text: student.firstname })
    const divMarker = utils.DOM.create('div', { class: 'cell has-text-centered', text: t('group.student.markerLabel') + ' ' })
    const spanNumeroMarker = utils.DOM.create('span', { text: String(student.markerId) })
    divMarker.appendChild(spanNumeroMarker)
    const divGroup = utils.DOM.create('div', { class: 'cell is-col-span-2 has-text-centered', text: t('group.student.groupsLabel') + ' ' + student.groups.join(', ') })
    const divSubgroup = utils.DOM.create('div', { class: 'cell has-text-centered' })
    const divContainerActions = utils.DOM.create('div', { class: 'cell is-col-span-2' })
    const buttonPrintMarker = utils.DOM.createAnchor({ class: 'button' })
    const iPrint = utils.DOM.create('i', { class: 'ri-printer-line' })
    buttonPrintMarker.appendChild(iPrint)
    buttonPrintMarker.appendChild(document.createTextNode(' ' + t('group.actions.marker')))
    buttonPrintMarker.onclick = () => {
      const fenetre = window.open('?view=marker&action=generate&id=' + String(student.markerId) + '&name=' + student.name)
      if (fenetre !== null) fenetre.onclose = () => { return false }
    }
    divContainerActions.appendChild(buttonPrintMarker)
    header.contentEditable = 'true'
    header.onfocus = () => {
      if (header.innerText === t('group.student.defaultName')) header.innerText = ''
    }
    header2.contentEditable = 'true'
    header2.onfocus = () => {
      if (header2.innerText === t('group.student.defaultFirstname')) header2.innerText = ''
    }
    spanNumeroMarker.innerHTML = ''
    const listOfDisponibleMarkers = group.getListOfDisponibleMarkers()
    const selectMarkerId = createSelect(listOfDisponibleMarkers, student.markerId)
    selectMarkerId.classList.add('select')
    selectMarkerId.onchange = () => { student.markerId = Number(selectMarkerId.value) }
    spanNumeroMarker.appendChild(selectMarkerId)
    header.classList.add('has-background-link-light')
    header.classList.add('mx-2')
    header2.classList.add('has-background-link-light')
    header2.classList.add('mx-2')
    const editGroupsButton = utils.DOM.createButton({ html: '<i class="ri-user-follow-line"></i>', class: 'button is-small' })
    divGroup.appendChild(editGroupsButton)
    const modal = createGroupCheckList(student, groups)
    modal.classList.add('is-hidden', 'modal-select-student-groups')
    divGroup.appendChild(modal)
    editGroupsButton.onclick = () => {
      modal.classList.toggle('is-hidden')
    }
    const confirmButton = utils.DOM.createButton({ html: '<i class="ri-checkbox-circle-line"></i>', class: 'is-success button ml-3 is-outlined is-small', title: t('group.actions.confirmTitle') })
    divContainerActions.appendChild(confirmButton)
    const cancelButton = utils.DOM.createButton({ html: '<i class="ri-close-circle-line"></i>', class: 'is-danger button ml-3 is-outlined is-small', title: t('group.actions.cancelTitle') })
    divContainerActions.appendChild(cancelButton)
    confirmButton.onclick = async () => {
      if (header.innerText === t('group.student.defaultName') || header.innerText === '') {
        if (confirm(t('group.student.noNameConfirm'))) {
          return false
        }
      }
      student.markerId = Number(selectMarkerId.value)
      student.name = header.innerText
      student.firstname = header2.innerText
      await student.save()
      group.pushStudent(student)
      GroupStudentsList(group.id, groups)
    }
    const newStudentCells = [header, header2, divMarker, divGroup, divSubgroup, divContainerActions]
    cancelButton.onclick = async () => {
      await group.removeStudentById(student.id)
      for (const cell of newStudentCells) dom.removeChild(cell)
    }
    const fifthHeader = dom.querySelectorAll('header')[5] ?? null
    if (fifthHeader !== null) {
      const anchor = fifthHeader.nextSibling
      for (const cell of newStudentCells) dom.insertBefore(cell, anchor)
    }
  }

  function resetGroupStudentsList () {
    const div = utils.DOM.getById('students-list')
    if (div !== null) {
      div.innerHTML = `<div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold">
      <i class="ri-arrow-left-s-line"></i> ${t('group.select.prompt')}
    </div>`
    }
  }

  function createSelect (list: string[] | number[], selected?: string | number): HTMLSelectElement {
    const dom = utils.DOM.create('select') as HTMLSelectElement
    for (const value of list) {
      const option = utils.DOM.createOption({ value: String(value), text: String(value) })
      if (value === selected) {
        option.selected = true
      }
      dom.appendChild(option)
    }
    return dom
  }

  function createGroupCheckList (student: Student, groups: Group[]): HTMLElement {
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
  }

  function addGroup () {
    const group = new Group(t('group.new.defaultName'))
    group
      .init()
      .then(() => {
        $groups.push(group)
        selectedGroupId = group.id
        GroupStudentsList(group.id, $groups)
      })
      .catch(err => {
        console.log(err)
      })
  }

  function downloadGroups () {
    const groupsBlob = new Blob([JSON.stringify($groups, null, 2)], { type: 'application/json' })
    utils.file.download(groupsBlob, 'groupes.txt')
  }
</script>

<svelte:document on:click={onDocumentClick} on:keydown={onDocumentKey} />

<!--
  #groups-list et #students-list restent HORS de tout bloc {#key $currentLocale} :
  leur contenu est entièrement reconstruit de façon impérative par GroupList()/
  GroupStudentsList()/resetGroupStudentsList() (cf. bloc réactif $currentLocale
  plus haut). Les inclure dans un {#key} provoquerait une course avec Svelte, qui
  détruirait/recréerait ces conteneurs (et donc le contenu injecté en JS) au même
  tick que notre repopulation - {#key} n'entoure donc que les libellés 100%
  statiques du menu, jamais touchés par le JS.
-->
<div class="tab is-flex">
  <div>
    <aside class="menu mx-2">
      {#key $currentLocale}
      <p class="menu-label">{t('group.menu.title')}</p>
      {/key}
      <ul class="menu-list" id="groups-list">
        <li>{t('group.list.empty')}</li>
      </ul>
      {#key $currentLocale}
      <p class="menu-label">{t('group.menu.commands')}</p>
      <ul class="menu-list">
        <li>
          <button
            on:click={addGroup}
          >
            <i class="ri-play-list-add-line"></i>
            {t('group.actions.addGroup')}
          </button>
        </li>
        <li>
          <button
            on:click={() => { modalImportGroups?.resetImportUI(); showModal('qm-import-groups') }}
          >
            <i class="ri-file-upload-line"></i>
            {t('group.actions.importGroups')}
          </button>
        </li>
        <li>
          <button
            on:click={downloadGroups}
          >
          <i class="ri-file-download-line"></i>
          {t('group.actions.download')}
          </button>
        </li>
        <!--<li id="btn-save-groups"><button><i class="ri-save-line"></i> Enregistrer</button></li>-->
      </ul>
      {/key}
    </aside>
  </div>
  <div class="p-3 is-flex-grow-1">
    <div class="p-3" id="students-list">
      <div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold">
        <i class="ri-arrow-left-s-line"></i> {t('group.select.prompt')}
      </div>
    </div>
  </div>
</div>
<ModalImportGroups
  bind:this={modalImportGroups}
  {GroupList}
/>
<ModalGroupMaker
  displaySubgroups={displaySubgroupCards}
/>

<style>
  /* (las clases is-col-span-6/12 de Bulma no están en vendor.css) */
  :global(.fork-col-6) {
    grid-column: span 6;
  }

  :global(.fork-quick-add) {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 0.75em;
    padding: 0.5em 0;
  }

  :global(.fork-quick-add .input) {
    max-width: 32em;
    border: 2px solid #ffa14a;
  }

  :global(.fork-quick-next) {
    color: #7a7a7a;
    white-space: nowrap;
  }

  /* Reprise de l'ancien public/css/qcmcam.css. :global() obligatoire : la liste
     d'élèves est fabriquée en JS (utils.DOM.create) dans ce fichier. */
  :global(#students-list .student) {
    width: 100%;
  }

  :global(#students-list > .grid) {
    align-items: center;
  }

  :global(#students-list .fork-drag-row) {
    cursor: grab;
  }

  :global(#students-list .fork-drag-handle) {
    color: #b5b5b5;
    margin-right: 0.3em;
  }

  :global(#students-list .fork-drop-before) {
    box-shadow: inset 0 3px 0 #ffa14a;
  }

  :global(#students-list .fork-drop-after) {
    box-shadow: inset 0 -3px 0 #ffa14a;
  }

  :global(#students-list .fork-manual-sort) {
    margin-left: 0.5em;
    font-size: 0.75em;
    font-weight: normal;
    color: #ff8a00;
  }

  :global(#students-list > .grid > div),
  :global(#students-list > .grid > header) {
    line-height: 2.5em;
  }

  :global(#students-list-commands) {
    float: right;
    padding-top: 0.75rem;
  }

  :global(#students-list-commands button) {
    margin-right: 0.3em;
  }

  :global(.columns.student:hover) {
    background-color: rgb(209, 209, 209);
  }

  :global(.modal-select-student-groups) {
    position: absolute;
    margin-left: -50%;
    z-index: 5;
    padding: 1em;
    background-color: aliceblue;
    border: 1px solid rgb(176, 176, 176);
    border-radius: 0.5em;
  }

  /* nom de groupe en cours de renommage (classe posée/retirée en JS) */
  :global(.editable) {
    color: darkblue;
    border: 1px solid cornflowerblue;
  }
</style>
