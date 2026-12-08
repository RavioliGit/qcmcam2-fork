<script lang="ts">
  import Button from '../../shared/Button.svelte'
  import ModalQcmImport from '../ModalQCMImport.svelte'
  import { showModal } from '../../../lib/ts/services/modal'
  import Qcm from '../../../lib/ts/models/qcm'
  import Section from '../../../lib/ts/models/section'
  import { qcms, config, sections } from '../../../lib/ts/services/store'
  import { displayQcmEditor, textToQuestionWidthFactor } from '../../../lib/ts/services/qcm'
  import utils from '../../../lib/ts/services/utils'
  import { onMount, tick } from 'svelte'
  import { renderLatex } from '../../../lib/ts/services/katex'
  import QcmSelectionCard from './QCMSelectionCard.svelte'
  import QcmSelectionLine from './QCMSelectionLine.svelte'
  import QcmList from '../../../lib/ts/models/qcmsList';
  import { saveSettings } from '../../../lib/ts/services/settings'
  import { loadPersonalStorage, loadPassword, fetchBackupPresence, sendQcmToPersonalStorage, slugifyFilename, withPassword } from '../../../lib/ts/services/personalStorage'
  import { flattenSections, sectionFolderPath, sectionLabel, descendantIds, canMoveSection } from '../../../lib/ts/services/sections'
  import { t, currentLocale } from '../../../lib/ts/services/i18n'
  import ForkAiCreator from '../ForkAiCreator.svelte'
  import type { ParsedQcm } from '../../../lib/ts/services/markdownQcm'
  // Rendu du markup de question fabriqué par services/qcm.ts ; feuille partagée
  // car plusieurs vues affichent la même structure (cf. son en-tête).
  import '../../../styles/question.css'

  export let selectedQcmId: number

  // Icône « déjà sauvegardé » par QCM — voir
  // docs/specs/nextcloud-user-storage-extensions.md, point 1. Calculé une
  // fois au montage (pas à chaque rendu, cf. fetchBackupPresence : peu de
  // requêtes, mais pas gratuit), puis mis à jour localement par
  // markBackedUp() après un envoi réussi plutôt que de tout recharger.
  let backedUpQcmIds = new Set<number>()

  function qcmFolderPath (sectionId: number): string {
    return sectionFolderPath($sections, sectionId)
  }

  // Envoi en masse : réservé au dossier de sauvegarde configuré ET connecté (mot de passe
  // en mémoire), sinon le bouton n'a rien à envoyer et n'est pas affiché.
  let canSendToBackup = false
  let sendingAllToBackup = false
  let sentToBackupCount = 0
  let sendToBackupTotal = 0

  async function refreshBackupPresence (): Promise<void> {
    const personalStorage = await loadPersonalStorage()
    const password = loadPassword()
    canSendToBackup = personalStorage !== null && password !== ''
    if (personalStorage === null || password === '') {
      backedUpQcmIds = new Set()
      return
    }
    const access = withPassword(personalStorage.access, password)
    const folderPaths = $qcms.list.map(entry => qcmFolderPath(entry[4] ?? 0))
    const present = await fetchBackupPresence(access, folderPaths)
    const result = new Set<number>()
    for (const entry of $qcms.list) {
      const filenames = present.get(qcmFolderPath(entry[4] ?? 0))
      if (filenames?.has(slugifyFilename(entry[1])) === true) result.add(entry[0])
    }
    backedUpQcmIds = result
  }

  function markBackedUp (qcmId: number): void {
    backedUpQcmIds = new Set(backedUpQcmIds).add(qcmId)
  }

  interface SectionGroup {
    id: number
    name: string
    parentId: number
    // profondeur dans l'arborescence (0 = section racine), sert à indenter le bloc
    depth: number
    hasChildren: boolean
    collapsed: boolean
    indices: number[]
  }

  // Sections repliées : préférence d'affichage persistée dans config (comme le tri et le
  // mode cartes/liste), d'où le passage par un Set pour les tests d'appartenance.
  $: collapsedSections = new Set($config.collapsedSections)

  // "Sans section" (id 0) n'est affichée que si elle contient des qcm, ou qu'aucune section n'existe encore
  // $currentLocale référencé explicitement pour forcer la recomputation du libellé
  // "Sans section" (via t()) au changement de langue - il ne fait sinon partie
  // d'aucune dépendance naturelle de $qcms.list/$sections.
  $: sectionGroups = groupQcmsBySection($qcms.list, $sections, collapsedSections, $currentLocale)

  // Sections proposées dans les sélecteurs « déplacer vers une section » des cartes/lignes :
  // même ordre que l'affichage (parcours préfixe de l'arbre) et libellé de chemin complet,
  // pour distinguer deux sous-sections homonymes rangées sous des parents différents.
  $: sectionOptions = flattenSections($sections).map(node => ({
    id: node.section.id,
    label: sectionLabel($sections, node.section.id)
  }))

  function groupQcmsBySection (list: typeof $qcms.list, sectionList: Section[], collapsed: Set<number>, _locale: string): SectionGroup[] {
    const indicesBySection: Record<number, number[]> = {}
    list.forEach((entry, index) => {
      const sectionId = entry[4] ?? 0
      if (indicesBySection[sectionId] === undefined) indicesBySection[sectionId] = []
      indicesBySection[sectionId].push(index)
    })
    // flattenSections() omet déjà les descendants d'une section repliée : ils ne sont donc
    // ni affichés ni rendus tant qu'elle n'est pas dépliée.
    const groups: SectionGroup[] = flattenSections(sectionList, collapsed)
      .map(node => ({
        id: node.section.id,
        name: node.section.name,
        parentId: node.section.parentId,
        depth: node.depth,
        hasChildren: node.hasChildren,
        collapsed: collapsed.has(node.section.id),
        indices: indicesBySection[node.section.id] ?? []
      }))
    if ((indicesBySection[0]?.length ?? 0) > 0 || sectionList.length === 0) {
      groups.unshift({
        id: 0,
        name: t('qcm.selection.noSection'),
        parentId: 0,
        depth: 0,
        hasChildren: false,
        collapsed: collapsed.has(0),
        indices: indicesBySection[0] ?? []
      })
    }
    return groups
  }

  function toggleCollapse (sectionId: number): void {
    const collapsed = $config.collapsedSections
    $config.collapsedSections = collapsed.includes(sectionId)
      ? collapsed.filter(id => id !== sectionId)
      : [...collapsed, sectionId]
    saveSettings()
    // déplier recrée les cartes du bloc : même besoin de re-rendu que moveQcmToSection()
    listQcms()
  }

  // parentId = 0 pour une section racine, l'id de la section parente pour une sous-section
  async function addSection (parentId = 0): Promise<void> {
    const name = window.prompt(t(parentId === 0 ? 'qcm.selection.newSectionPrompt' : 'qcm.selection.newSubsectionPrompt'))
    if (name === null || name.trim() === '') return
    const section = new Section(name.trim(), 0, parentId)
    await section.init()
    $sections = [...$sections, section]
    // la nouvelle sous-section serait invisible si son parent était replié
    if (parentId !== 0 && $config.collapsedSections.includes(parentId)) toggleCollapse(parentId)
  }

  // Déplacement d'une section existante sous une autre (ou à la racine) : sans cela, les
  // sections créées avant les sous-sections ne pourraient jamais être rangées entre elles.
  // canMoveSection() écarte les destinations qui créeraient un cycle (soi-même, un de ses
  // descendants) — elles ne sont de toute façon pas proposées dans le sélecteur.
  async function moveSection (sectionId: number, newParentId: number): Promise<void> {
    const section = $sections.find(s => s.id === sectionId)
    if (section === undefined || !canMoveSection($sections, sectionId, newParentId)) return
    section.parentId = newParentId
    await section.save()
    $sections = $sections
    // la section déplacée serait invisible si sa nouvelle parente était repliée
    if (newParentId !== 0 && $config.collapsedSections.includes(newParentId)) toggleCollapse(newParentId)
    // les cartes changent de bloc : même besoin de re-rendu que moveQcmToSection()
    listQcms()
  }

  async function renameSection (sectionId: number): Promise<void> {
    const section = $sections.find(s => s.id === sectionId)
    if (section === undefined) return
    const name = window.prompt(t('qcm.selection.renameSectionPrompt'), section.name)
    if (name === null || name.trim() === '') return
    section.name = name.trim()
    await section.save()
    $sections = $sections
  }

  // Supprime la section ET ses sous-sections : laisser des sous-sections orphelines
  // reviendrait à les faire réapparaître à la racine sans que l'utilisateur l'ait demandé.
  // Tous les QCM concernés (à n'importe quel niveau) repassent dans "Sans section".
  async function removeSection (sectionId: number): Promise<void> {
    const children = descendantIds($sections, sectionId)
    const message = children.length === 0
      ? t('qcm.selection.confirmDeleteSection', { noSection: t('qcm.selection.noSection') })
      : t('qcm.selection.confirmDeleteSectionWithChildren', { count: String(children.length), noSection: t('qcm.selection.noSection') })
    if (!confirm(message)) return
    const removedIds = [sectionId, ...children]
    for (const entry of $qcms.list) {
      if (removedIds.includes(entry[4] ?? 0)) {
        await $qcms.moveQcmToSection(entry[0], 0)
      }
    }
    for (const id of removedIds) {
      await Section.delete(id)
    }
    $sections = $sections.filter(s => !removedIds.includes(s.id))
    // pas d'état de repli résiduel pour des sections qui n'existent plus
    if ($config.collapsedSections.some(id => removedIds.includes(id))) {
      $config.collapsedSections = $config.collapsedSections.filter(id => !removedIds.includes(id))
      saveSettings()
    }
    // les cartes déplacées changent de bloc #each (nouvelle section) : elles sont recréées avec
    // le contenu brut, il faut donc redéclencher le rendu katex et le dimensionnement comme listQcms() le fait
    listQcms()
  }

  async function moveQcmToSection (qcmId: number, sectionId: number): Promise<void> {
    await $qcms.moveQcmToSection(qcmId, sectionId)
    // idem : la carte est recréée dans la nouvelle section, il faut relancer le rendu katex/la mise à l'échelle
    listQcms()
  }

  onMount(
    async () => {
      // todo: optimiser le chargement de la liste des qcms qui ne doit
      // se produire qu'une fois que qcm a chargé toutes ses questions
      if ($qcms.list.length === 0) {
        setTimeout(() => {listQcms()}, 250)
      } else {
        listQcms()
      }
      void refreshBackupPresence()
  })

  // App.svelte relit la config en base de façon asynchrone : les préférences d'affichage
  // peuvent donc arriver après le montage de cette vue. On redessine la liste à chaque
  // changement (chargement initial comme clic sur les boutons de tri/affichage).
  let lastDisplayPrefs = ''
  $: {
    const displayPrefs = String($config.isAlphabeticallySorted) + '|' + String($config.isCardList)
    if (displayPrefs !== lastDisplayPrefs) {
      lastDisplayPrefs = displayPrefs
      listQcms()
    }
  }

  function listQcms () {
    $qcms.getMiniatures()
      .then(async () => {
        // l'ordre choisi (alphabétique ou par id) est une préférence persistée dans config :
        // on le réapplique à chaque (re)construction de la liste, sinon il serait perdu au
        // retour sur la vue alors que le réglage, lui, a bien été sauvegardé.
        applySortOrder()
        $qcms = $qcms
        // todo: optimiser le chargement de la liste des qcms qui ne doit
        // se produire qu'une fois que les miniatures se sont chargées
        setTimeout(() => {renderLatex('qcms-list', { sansSerif: $config.katexSansSerif })},250)
        // attend que Svelte ait posé les cartes dans le DOM (les cartes changeant
        // de section sont détruites/recréées) avant de mesurer/appliquer la taille de police
        await tick()
        setQCMCardsFontSize()
      })
  }

  async function addQcm () {
    const qcm = new Qcm('Titre', 'qcmcam2')
    qcm.coloredAnswers = true // [fork Primaria] respuestas coloreadas por defecto
    qcm.init()
    const question = await qcm.createQuestion('<h3>Question 1</h3>')
    question.addAnwser('')
    question.addAnwser('')
    await question.save()
    await qcm.save()
    // id du qcm, nom du qcm, id de la première question, nb de questions du qcm, id de la section, type
    $qcms.list.push([qcm.id, qcm.name, qcm.questionsList[0], 1, qcm.sectionId, qcm.type])
    selectedQcmId = $qcms.list.length - 1
    displayQcmEditor()
  }

  // QCM démarrant vide (aucune question) : l'éditeur Markdown compile le
  // document dès sa première sauvegarde, cf QCMEditionMarkdown.svelte. Le
  // sentinel "0" pour l'id de la 1re question (au lieu de undefined, qui
  // ferait planter Question.load) est traité par le reste du code comme
  // "aucune question chargeable" sans erreur (uid Dexie auto-incrémenté
  // démarre à 1, donc 0 n'existera jamais).
  // [fork Primaria] «Crear con IA»: cuestionario clásico a partir del Markdown pegado
  let showAiCreator = false
  async function createFromAi (parsed: ParsedQcm): Promise<void> {
    const qcm = await Qcm.fromAiMarkdown(parsed, t('fork.ai.defaultName'))
    $qcms.list.push([qcm.id, qcm.name, qcm.questionsList[0] ?? 0, qcm.questionsList.length, qcm.sectionId, qcm.type])
    selectedQcmId = $qcms.list.length - 1
    showAiCreator = false
    displayQcmEditor()
  }

  async function addMarkdownQcm () {
    const qcm = new Qcm('Titre', 'markdown')
    qcm.coloredAnswers = true // [fork Primaria] respuestas coloreadas por defecto
    await qcm.init()
    $qcms.list.push([qcm.id, qcm.name, 0, 0, qcm.sectionId, qcm.type])
    selectedQcmId = $qcms.list.length - 1
    displayQcmEditor()
  }

  function downloadQcms () {
    const selection = document.querySelectorAll('#qcms-list .check-selection:checked')
    if (selection.length === 0) {
      $qcms.export()
      .then(blob => {
        utils.file.download(blob, 'qcmcam-liste-des-qcm.txt')
      })
      .catch(err => {
        console.log(err)
      })      
    } else {
      const lesQcms = new QcmList()
      for (const element of Array.from(selection)) {
        lesQcms.list.push($qcms.list.filter(o => o[0] === parseInt((element as HTMLInputElement).value))[0])
      }
      lesQcms.export()
        .then(blob => {
          utils.file.download(blob, 'qcmcam-liste-des-qcm.txt')
        })
        .catch(err => {
          console.log(err)
        })
    }
  }

  // Envoi en masse vers le dossier de sauvegarde : mêmes règles que le bouton nuage d'un
  // QCM (chemin de section, choix remplacer/dupliquer en cas de collision), appliquées à la
  // sélection — ou à toute la liste si rien n'est coché, comme downloadQcms(). Un échec sur
  // un QCM n'interrompt pas les suivants : les noms en échec sont listés à la fin.
  async function sendQcmsToBackup (): Promise<void> {
    if (sendingAllToBackup) return
    const selection = document.querySelectorAll('#qcms-list .check-selection:checked')
    const ids = selection.length === 0
      ? $qcms.list.map(entry => entry[0])
      : Array.from(selection).map(element => Number((element as HTMLInputElement).value))
    if (ids.length === 0) return
    const personalStorage = await loadPersonalStorage()
    if (personalStorage === null) {
      alert(t('qcm.selection.errorNoBackupFolder'))
      return
    }
    const password = loadPassword()
    if (password === '') {
      alert(t('qcm.selection.errorBackupPasswordMissing'))
      return
    }
    // envoi vers un service externe, potentiellement long : on annonce le nombre exact
    if (!confirm(t('qcm.selection.confirmSendToBackup', { count: String(ids.length) }))) return
    const access = withPassword(personalStorage.access, password)
    sendingAllToBackup = true
    sentToBackupCount = 0
    sendToBackupTotal = ids.length
    const failed: string[] = []
    for (const qcmId of ids) {
      const entry = $qcms.list.find(item => item[0] === qcmId)
      try {
        const qcm = await Qcm.load(qcmId)
        const content = JSON.stringify(await qcm.export(), null, 2)
        await sendQcmToPersonalStorage(access, sectionFolderPath($sections, qcm.sectionId), qcm.name, content)
        markBackedUp(qcmId)
      } catch (err) {
        failed.push(entry !== undefined ? entry[1] : String(qcmId))
      }
      sentToBackupCount++
    }
    sendingAllToBackup = false
    alert(failed.length === 0
      ? t('qcm.selection.backupBatchSent', { count: String(ids.length) })
      : t('qcm.selection.backupBatchPartial', { count: String(ids.length - failed.length), failed: failed.join(', ') }))
  }

  async function deleteQcms () {
    const selection = document.querySelectorAll('#qcms-list .check-selection:checked')
    if(selection.length === 0) {
      if (confirm(t('qcm.selection.confirmDeleteAll'))) {
        for (const qcm of $qcms.list) {
          await $qcms.deleteQcmById(qcm[0])
        }
        listQcms()
      }
    } else {
      if (confirm(t('qcm.selection.confirmDeleteSelected'))) {
        for (const element of Array.from(selection)) {
          await $qcms.deleteQcmById(parseInt((element as HTMLInputElement).value))
        }
        listQcms()
        document.querySelectorAll('#qcms-list .check-selection:checked').forEach(element => {
          (element as HTMLInputElement).checked = false
        })
      }
    }
  }

  function setQCMCardsFontSize (): void {
    const questionContainers = document.querySelectorAll<HTMLElement>('#qcms-list .question-container')
    for (const questionContainer of Array.from(questionContainers)) {
      const width = questionContainer.getBoundingClientRect().width
      const pixelSize = width / textToQuestionWidthFactor
      questionContainer.style.fontSize = String(pixelSize) + 'px'
      utils.image.defaultPixelSize = pixelSize
    }
  }

  function updateSelectedQcmId (id: number): void {
    selectedQcmId = id
  }

  function applySortOrder (): void {
    if ($config.isAlphabeticallySorted) {
      $qcms.list.sort((a, b) => a[1].localeCompare(b[1]))
    } else {
      $qcms.list.sort((a, b) => a[0] - b[0])
    }
    const iconSort = document.getElementById('icon-sort')
    if (iconSort === null) return
    // l'icône annonce le tri que produirait un clic, donc l'inverse du tri courant
    iconSort.classList.toggle('ri-sort-number-asc', $config.isAlphabeticallySorted)
    iconSort.classList.toggle('ri-sort-alphabet-asc', !$config.isAlphabeticallySorted)
  }
</script>

{#key $currentLocale}
<div class="tab">
  <nav class="navbar">
    <div class="navbar-menu">
      <div class="navbar-brand">
        <div class="navbar-item"> {t('qcm.selection.commandsLabel')}</div>
      </div>
      <div class="navbar-start">
        <Button on:click={addQcm}>
          <i class="ri-play-list-add-line"></i>
          {t('qcm.selection.createQcm')}
        </Button>
        <Button on:click={addMarkdownQcm}>
          <i class="ri-markdown-line"></i>
          {t('qcm.selection.createMarkdownQcm')}
        </Button>
        <Button on:click={() => { showAiCreator = true }}>
          <i class="ri-sparkling-line"></i>
          {t('fork.ai.button')}
        </Button>
        <Button on:click={() => showModal('qm-import-qcm')}>
          <i class="ri-file-upload-line"></i>
          {t('qcm.selection.importQcm')}
        </Button>
        <Button on:click={downloadQcms}>
          <i class="ri-file-download-line"></i>
          {t('qcm.selection.download')}
        </Button>
        {#if canSendToBackup}
          <Button on:click={sendQcmsToBackup} disabled={sendingAllToBackup}>
            <i class="ri-upload-cloud-2-line"></i>
            {sendingAllToBackup
              ? t('qcm.selection.uploadProgress', { done: String(sentToBackupCount), total: String(sendToBackupTotal) })
              : t('qcm.selection.upload')}
          </Button>
        {/if}
        <Button on:click={deleteQcms}>
          <i class="ri-delete-bin-line"></i>
          {t('qcm.selection.deleteQcms')}
        </Button>
        <!-- <a id="btn-save-qcms"><i class="ri-save-line"></i> Enregistrer</a>-->
      </div>
    </div>
  </nav>
  <div id="qcms-list">
    <div class="flex flex-row border-b">
      <ul class="flex flex-row items-center">
        <li class="h-12 px-2 border-b border-transparent hover:border-black transition-colors duration-300 flex items-center"><button class="h-12">{t('qcm.selection.myQuestionnaires')}</button></li>
        <li class="h-12 px-2 border-b border-transparent hover:border-black transition-colors duration-300 flex items-center">
          <button class="h-12" title={t('qcm.selection.sortTitle')} on:click={() => { $config.isAlphabeticallySorted = !$config.isAlphabeticallySorted; saveSettings() }}><i id="icon-sort" class="ri-sort-alphabet-asc"></i></button>
        </li>
        <li class="h-12 px-2 border-b border-transparent hover:border-black transition-colors duration-300 flex items-center"><button class="h-12" title={t('qcm.selection.displayTitle')} on:click={() => { $config.isCardList = !$config.isCardList; saveSettings() }}><i class="ri-list-settings-line"></i></button></li>
        <li class="h-12 px-2 border-b border-transparent hover:border-black transition-colors duration-300 flex items-center"><button class="h-12" title={t('qcm.selection.addSectionTitle')} on:click={() => addSection(0)}><i class="ri-add-line"></i></button></li>
      </ul>
    </div>
    {#each sectionGroups as group (group.id)}
      <section id="section-qcms-{group.id}" class="qcm-section" class:fork-cards={$config.isCardList} style="--section-depth: {group.depth}">
        {#if group.id !== 0}
          <h3 class="qcm-section-title">
            <button
              class="button is-small qcm-section-toggle"
              title={t(group.collapsed ? 'qcm.selection.expandSectionTitle' : 'qcm.selection.collapseSectionTitle')}
              aria-expanded={!group.collapsed}
              on:click={() => toggleCollapse(group.id)}
            >
              <i class={group.collapsed ? 'ri-arrow-right-s-line' : 'ri-arrow-down-s-line'}></i>
            </button>
            <i class="ri-folder-3-line"></i> {group.name}
            <button class="button is-small" title={t('qcm.selection.addSubsectionTitle')} on:click={() => addSection(group.id)}><i class="ri-add-line"></i></button>
            <select
              class="qcm-section-parent"
              title={t('qcm.selection.moveSectionTitle')}
              value={group.parentId}
              on:change={(e) => { if (e.target instanceof HTMLSelectElement) moveSection(group.id, Number(e.target.value)) }}
            >
              <option value={0}>{t('qcm.selection.rootSection')}</option>
              {#each sectionOptions.filter(option => canMoveSection($sections, group.id, option.id)) as option (option.id)}
                <option value={option.id}>{option.label}</option>
              {/each}
            </select>
            <button class="button is-small" title={t('qcm.selection.renameSectionTitle')} on:click={() => renameSection(group.id)}><i class="ri-edit-line"></i></button>
            <button class="button is-small" title={t('qcm.selection.deleteSectionTitle')} on:click={() => removeSection(group.id)}><i class="ri-delete-bin-line"></i></button>
          </h3>
        {:else if $sections.length > 0}
          <h3 class="qcm-section-title">
            <button
              class="button is-small qcm-section-toggle"
              title={t(group.collapsed ? 'qcm.selection.expandSectionTitle' : 'qcm.selection.collapseSectionTitle')}
              aria-expanded={!group.collapsed}
              on:click={() => toggleCollapse(group.id)}
            >
              <i class={group.collapsed ? 'ri-arrow-right-s-line' : 'ri-arrow-down-s-line'}></i>
            </button>
            {group.name}
          </h3>
        {/if}
        {#if group.collapsed}
          <!-- section repliée : ses QCM et ses sous-sections ne sont pas rendus -->
        {:else if $config.isCardList}
          {#each group.indices as index (index)}
            <QcmSelectionCard
              qcms={$qcms}
              {index}
              {listQcms}
              {updateSelectedQcmId}
              {displayQcmEditor}
              sections={$sections}
              {sectionOptions}
              {moveQcmToSection}
              backedUp={backedUpQcmIds.has($qcms.list[index][0])}
              {markBackedUp}
            />
          {/each}
        {:else}
          {#each group.indices as index (index)}
            <QcmSelectionLine
              qcms={$qcms}
              {index}
              {listQcms}
              {updateSelectedQcmId}
              {displayQcmEditor}
              sections={$sections}
              {sectionOptions}
              {moveQcmToSection}
              backedUp={backedUpQcmIds.has($qcms.list[index][0])}
              {markBackedUp}
            />
          {/each}
        {/if}
      </section>
    {/each}
  </div>
</div>
{#if showAiCreator}
  <ForkAiCreator on:close={() => { showAiCreator = false }} on:create={(event) => { createFromAi(event.detail.parsed).catch(err => { console.error(err) }) }} />
{/if}
{/key}
<ModalQcmImport
  {listQcms}
  bind:selectedQcmId={selectedQcmId}
/>

<style>
  /* --section-depth (posé sur <section>) = niveau dans l'arborescence : le décalage rend
     visible le rattachement d'une sous-section à sa section parente, titre et QCM compris. */
  .qcm-section {
    padding-left: calc(var(--section-depth, 0) * 1.5rem);
  }

  .qcm-section-title {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 1rem 0 0.5rem 0.5rem;
    font-weight: bold;
  }
  .qcm-section-title .button.is-small {
    padding: 0 0.4rem;
  }
  /* sélecteur de section parente : discret, à la même hauteur que les boutons du titre */
  .qcm-section-title .qcm-section-parent {
    font-size: 0.75rem;
    font-weight: normal;
    max-width: 12rem;
  }

  /* le chevron de repli n'est pas une action de gestion : pas de cadre de bouton */
  .qcm-section-title .button.is-small.qcm-section-toggle {
    border: none;
    background: transparent;
    font-size: 1.2rem;
    line-height: 1;
  }

  /* Reprise de l'ancien public/css/qcmcam.css : vignettes de la liste de QCM,
     fabriquées en JS, d'où :global(). */
  :global(#qcms-list section>article) {
    width: 260px;
    display: inline-block;
    vertical-align: top;
  }

  /* [fork Primaria] tarjetas en rejilla que ocupa todo el ancho */
  .qcm-section.fork-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
    gap: 1rem;
    padding: 1rem;
    padding-left: calc(1rem + var(--section-depth, 0) * 1.5rem);
  }
  .qcm-section.fork-cards > :global(h3) { grid-column: 1 / -1; margin: 0.4rem 0 0; }
  :global(#qcms-list) .qcm-section.fork-cards > :global(article) { width: auto; margin: 0; }

  :global(#qcms-list .media-content p) {
    font-size: 1em;
  }
</style>
