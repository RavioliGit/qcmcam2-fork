<script lang="ts">
  import Group from '../../lib/ts/models/group'
  import { hideModal } from '../../lib/ts/services/modal'
  import storage from '../../lib/ts/services/storage'
  import { groups as groupsStore } from '../../lib/ts/services/store'
  import { askImportChoice } from '../../lib/ts/services/importConfirm'
  import { t, currentLocale } from '../../lib/ts/services/i18n'

  export let GroupList: (groups: Group[]) => void

  let modal: HTMLElement

  function selectFirstGroup (): void {
    const firstAnchor = document.querySelector('#groups-list > li > a') as HTMLAnchorElement | null
    firstAnchor?.click()
  }

  export function resetImportUI (): void {
    const domImport = document.getElementById('import-2nd')
    if (domImport !== null) {
      domImport.innerHTML = ''
      domImport.classList.add('is-hidden')
    }
  }

  function escapeHtml (text: string): string {
    const div = document.createElement('div')
    div.innerText = text
    return div.innerHTML
  }

  const headerSelectIndex: Record<string, number> = { prenom: 1, nom: 2, groupe: 3, marqueur: 4 }

  function normalizeHeader (text: string): string {
    const accents: Record<string, string> = { à: 'a', â: 'a', ä: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', î: 'i', ï: 'i', ô: 'o', ö: 'o', ù: 'u', û: 'u', ü: 'u', ç: 'c' }
    return text.trim().toLowerCase().split('').map((c) => accents[c] ?? c).join('')
  }

  function openGroupsFile (event: Event): void {
    // le fichier est un txt avec lignes au format Numero\tNom[\tclasse] ou Nom seul
    if (event.target !== null) {
      const input = event.target as unknown as HTMLInputElement
      const reader = new FileReader()
      reader.onload = async function () {
        if (typeof reader.result === 'string') {
          const result = await Group.import(reader.result, $groupsStore)
          if (result[1]) {
            groupsStore.set(result[0])
            GroupList($groupsStore)
            selectFirstGroup()
          } else if (result[0] !== '') {
            GroupImportString(result[0], $groupsStore)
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

  async function GroupImportString (result: string, groups: Group[]): Promise<void> {
    if (result === '') return
    let importGroup: Group | undefined
    let groupNumber = 0
    let userNumber = 0
    const groupNames: string[] = []
    let updateMode = false
    const choice = await askImportChoice(groups.length > 0)
    if (choice === 'cancel') {
      hideModal(modal)
      return
    }
    if (choice === 'replace') {
      if (storage.isAvailable()) {
        // delete all groups and students
        for (const group of groups) {
          await Group.deleteGroup(group)
        }
        groups = []
      }
    } else if (choice === 'update') {
      updateMode = true
      for (const group of groups) {
        groupNames.push(group.name)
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
    <option value=''>${t('group.import.select.choice')}</option>
    <option>${t('group.import.select.firstname')}</option>
    <option>${t('group.import.select.lastname')}</option>
    <option>${t('group.import.select.group')}</option>
    <option>${t('group.import.select.marker')}</option>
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
    TH1.innerText = t('group.import.line1')
    const TH2 = document.createElement('th')
    TH2.innerText = t('group.import.line2')
    const TH3 = document.createElement('th')
    TH3.innerText = t('group.import.correspondence')
    TR2.appendChild(TH1)
    TR2.appendChild(TH2)
    TR2.appendChild(TH3)
    const chckbxIgnoreL0 = document.createElement('input')
    chckbxIgnoreL0.type = 'checkbox'
    chckbxIgnoreL0.id = 'ignorel0'
    chckbxIgnoreL0.value = 'true'
    chckbxIgnoreL0.title = t('group.import.ignore')
    TD1.appendChild(chckbxIgnoreL0)
    const chckbxIgnoreL1 = document.createElement('input')
    chckbxIgnoreL1.type = 'checkbox'
    chckbxIgnoreL1.id = 'ignorel1'
    chckbxIgnoreL1.value = 'true'
    chckbxIgnoreL1.title = t('group.import.ignore')
    TD2.appendChild(chckbxIgnoreL1)
    TD3.innerText = t('group.import.ignoreArrow')
    const tbody = document.createElement('tbody')
    table.appendChild(tbody)
    let headerRowDetected = false
    for (const [index, txt] of line0.entries()) {
      const tr = document.createElement('tr')
      const td0 = document.createElement('td')
      const cleanTxt = txt.replace(/^"|"$/g, '')
      td0.innerText = cleanTxt
      const td1 = document.createElement('td')
      td1.innerText = line1[index].replace(/^"|"$/g, '')
      const td2 = document.createElement('td')
      const select = document.createElement('select')
      select.id = 'selectCorresp' + String(index)
      select.innerHTML = selectContent
      const guessedIndex = headerSelectIndex[normalizeHeader(cleanTxt)]
      if (guessedIndex !== undefined) {
        select.selectedIndex = guessedIndex
        select.classList.add('green')
        correspondances[index] = guessedIndex
        headerRowDetected = true
      }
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
    if (headerRowDetected) chckbxIgnoreL0.checked = true
    domImport?.appendChild(table)
    const newBtn = document.createElement('button')
    newBtn.type = 'submit'
    newBtn.classList.add('button', 'is-success')
    newBtn.id = 'btn-import-students'
    newBtn.innerText = t('group.import.validate')
    domImport?.appendChild(newBtn)
    newBtn.onclick = async (evt) => {
      evt.preventDefault()
      interface ParsedRow { nom: string, prenom: string, groupe: string | undefined, marqueur: string }
      const parsedRows: ParsedRow[] = []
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
        parsedRows.push({ nom: newUser.nom ?? '', prenom: newUser.prenom ?? '', groupe: newUser.groupe, marqueur: newUser.marqueur ?? '' })
      }
      // Tri alpha (nom puis prénom) avant l'attribution des numéros de carte auto, pour que les
      // marqueurs auto-générés suivent l'ordre alphabétique au sein de chaque groupe.
      parsedRows.sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
      for (const row of parsedRows) {
        if (row.marqueur === '') {
          const markerGroupKey = row.groupe ?? defaultGroupName
          if (markersId[markerGroupKey] === undefined) markersId[markerGroupKey] = 0
          row.marqueur = String(++markersId[markerGroupKey])
        }
      }
      // Détection des doublons : quand nom ou prénom est vide (fichier ne comportant qu'une des deux colonnes),
      // deux lignes identiques dans le même groupe deviendraient indiscernables. On bloque tout l'import dans ce cas.
      const seenIdentities = new Set<string>()
      for (const row of parsedRows) {
        if (row.nom !== '' && row.prenom !== '') continue
        const identityKey = (row.groupe ?? defaultGroupName) + '|' + row.nom + '|' + row.prenom
        if (seenIdentities.has(identityKey)) {
          const label = row.prenom || row.nom || t('group.import.emptyLabel')
          alert(t('group.import.duplicateAlert', { label }))
          return
        }
        seenIdentities.add(identityKey)
      }
      const groupRecords = new Map<Group, Array<{ name: string, firstname: string, markerId: number, groups: string[] }>>()
      for (const row of parsedRows) {
        let targetGroup: Group
        let recordGroups: string[]
        if (row.groupe === undefined) {
          if (importGroup === undefined) {
            importGroup = new Group(t('group.import.defaultGroupName'))
            await importGroup.init()
          }
          targetGroup = importGroup
          recordGroups = [defaultGroupName]
        } else {
          if (!groupNames.includes(row.groupe)) {
            groupNames.push(row.groupe)
            groupNumber++
            const group = new Group(row.groupe)
            groups.push(group)
            await group.init()
            targetGroup = group
          } else {
            targetGroup = groups[groupNames.indexOf(row.groupe)]
          }
          recordGroups = [row.groupe]
        }
        if (!groupRecords.has(targetGroup)) groupRecords.set(targetGroup, [])
        groupRecords.get(targetGroup)?.push({ name: row.nom, firstname: row.prenom, markerId: Number(row.marqueur), groups: recordGroups })
      }
      const allAddedNames: string[] = []
      const allRemovedNames: string[] = []
      for (const [group, records] of groupRecords) {
        if (updateMode) {
          const { addedNames, removedNames } = await Group.syncStudents(group, records)
          userNumber += addedNames.length
          allAddedNames.push(...addedNames)
          allRemovedNames.push(...removedNames)
        } else {
          for (const record of records) {
            const id = await group.addStudent(record.name, record.firstname, record.markerId, record.groups)
            if (id > 0) userNumber++
          }
        }
      }
      if (importGroup !== undefined) groups.push(importGroup)
      if (domImport !== null) {
        let bilanHtml = `<div class="has-text-danger has-text-weight-bold is-family-sans-serif">${t('group.import.summary', { groupCount: groupNumber, studentCount: userNumber })}</div>`
        if (allAddedNames.length > 0) {
          bilanHtml += `<div class="mt-2"><strong>${t('group.import.addedStudents', { count: allAddedNames.length })}</strong> ${allAddedNames.map(escapeHtml).join(', ')}</div>`
        }
        if (allRemovedNames.length > 0) {
          bilanHtml += `<div class="mt-2"><strong>${t('group.import.removedStudents', { count: allRemovedNames.length })}</strong> ${allRemovedNames.map(escapeHtml).join(', ')}</div>`
        }
        domImport.innerHTML = bilanHtml
      }
      // sauvegarde de tous les groupes
      for (const group of groups) {
        await group.save()
      }
      groupsStore.set(groups)
      GroupList(groups)
      selectFirstGroup()
    }
  }

  function handleImportGroupTextInput (event: Event) {
    if ((event.target as HTMLInputElement).type === 'textarea') {
      GroupImportString((event.target as HTMLInputElement).value, $groupsStore).catch(err => { console.log(err) })
    }
  }

</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<!-- svelte-ignore a11y-click-events-have-key-events -->
{#key $currentLocale}
<div
  class="modal"
  id="qm-import-groups"
  bind:this={modal}
>
  <div class="modal-background"
    on:click|self={() => hideModal(modal)}
  >
  </div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">{t('group.import.title')}</p>
      <button
        class="delete closebutton"
        aria-label="close"
        on:click={() => hideModal(modal)}
      >
      </button>
    </header>
    <section class="modal-card-body">
      <!-- svelte-ignore a11y-label-has-associated-control -->
      <label class="label">{t('group.import.fileLabel')}</label>
      <div class="file is-centered">
        <label class="file-label">
          <input
            class="file-input"
            type="file"
            name="resume"
            accept=".txt,.csv"
            on:change={(event) => { openGroupsFile(event) }}
          >
          <span class="file-cta">
            <span class="file-icon">
              <i class="ri-upload-2-line"></i>
            </span>
            <span class="file-label">
              {t('group.import.fileCta')}
            </span>
          </span>
          <span class="file-name">{t('group.import.fileName')}</span>
        </label>
      </div>
      <!-- svelte-ignore a11y-label-has-associated-control -->
      <label class="label">{t('group.import.pasteLabel')}</label>
      <textarea class="input" placeholder={t('group.import.pastePlaceholder')} cols="50" rows="1" on:input={handleImportGroupTextInput}></textarea>
    </section>
    <!--
      #import-2nd reste hors du contenu géré ci-dessus mais est quand même dans
      ce {#key} : son placeholder initial est immédiatement écrasé par
      GroupImportString() (imperatif, cf. script) dès qu'un import démarre, donc
      pas de risque de perte de contenu comme pour #groups-list/#students-list
      dans Group.svelte.
    -->
    <section id="import-2nd" class="modal-card-body is-hidden">
      {t('group.import.step2')}
    </section>
    <footer class="modal-card-foot">
      <a href="forgotpassword.html">{t('group.import.footerLink')}</a>
    </footer>
  </div>
</div>
{/key}
