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
  import { loadPersonalStorage, loadPassword, fetchBackupPresence, slugifyFolderName, slugifyFilename } from '../../../lib/ts/services/nextcloudUserStorage'
  import { t, currentLocale } from '../../../lib/ts/services/i18n'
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
    const section = $sections.find(s => s.id === sectionId)
    return section !== undefined ? slugifyFolderName(section.name) : ''
  }

  async function refreshBackupPresence (): Promise<void> {
    const personalStorage = await loadPersonalStorage()
    const password = loadPassword()
    if (personalStorage === null || password === '') {
      backedUpQcmIds = new Set()
      return
    }
    const share = { instance: personalStorage.instance, token: personalStorage.token, password }
    const folderPaths = $qcms.list.map(entry => qcmFolderPath(entry[4] ?? 0))
    const present = await fetchBackupPresence(share, folderPaths)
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

  interface SectionGroup { id: number, name: string, indices: number[] }

  // "Sans section" (id 0) n'est affichée que si elle contient des qcm, ou qu'aucune section n'existe encore
  // $currentLocale référencé explicitement pour forcer la recomputation du libellé
  // "Sans section" (via t()) au changement de langue - il ne fait sinon partie
  // d'aucune dépendance naturelle de $qcms.list/$sections.
  $: sectionGroups = groupQcmsBySection($qcms.list, $sections, $currentLocale)

  function groupQcmsBySection (list: typeof $qcms.list, sectionList: Section[], _locale: string): SectionGroup[] {
    const indicesBySection: Record<number, number[]> = {}
    list.forEach((entry, index) => {
      const sectionId = entry[4] ?? 0
      if (indicesBySection[sectionId] === undefined) indicesBySection[sectionId] = []
      indicesBySection[sectionId].push(index)
    })
    const groups: SectionGroup[] = [...sectionList]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(section => ({
        id: section.id,
        name: section.name,
        indices: indicesBySection[section.id] ?? []
      }))
    if ((indicesBySection[0]?.length ?? 0) > 0 || sectionList.length === 0) {
      groups.unshift({ id: 0, name: t('qcm.selection.noSection'), indices: indicesBySection[0] ?? [] })
    }
    return groups
  }

  async function addSection (): Promise<void> {
    const name = window.prompt(t('qcm.selection.newSectionPrompt'))
    if (name === null || name.trim() === '') return
    const section = new Section(name.trim())
    await section.init()
    $sections = [...$sections, section]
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

  async function removeSection (sectionId: number): Promise<void> {
    if (!confirm(t('qcm.selection.confirmDeleteSection', { noSection: t('qcm.selection.noSection') }))) return
    for (const entry of $qcms.list) {
      if ((entry[4] ?? 0) === sectionId) {
        await $qcms.moveQcmToSection(entry[0], 0)
      }
    }
    await Section.delete(sectionId)
    $sections = $sections.filter(s => s.id !== sectionId)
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
  async function addMarkdownQcm () {
    const qcm = new Qcm('Titre', 'markdown')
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
        <Button on:click={() => showModal('qm-import-qcm')}>
          <i class="ri-file-upload-line"></i>
          {t('qcm.selection.importQcm')}
        </Button>
        <Button on:click={downloadQcms}>
          <i class="ri-file-download-line"></i>
          {t('qcm.selection.download')}
        </Button>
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
        <li class="h-12 px-2 border-b border-transparent hover:border-black transition-colors duration-300 flex items-center"><button class="h-12" title={t('qcm.selection.addSectionTitle')} on:click={addSection}><i class="ri-add-line"></i></button></li>
      </ul>
    </div>
    {#each sectionGroups as group (group.id)}
      <section id="section-qcms-{group.id}" class="qcm-section">
        {#if group.id !== 0}
          <h3 class="qcm-section-title">
            <i class="ri-folder-3-line"></i> {group.name}
            <button class="button is-small" title={t('qcm.selection.renameSectionTitle')} on:click={() => renameSection(group.id)}><i class="ri-edit-line"></i></button>
            <button class="button is-small" title={t('qcm.selection.deleteSectionTitle')} on:click={() => removeSection(group.id)}><i class="ri-delete-bin-line"></i></button>
          </h3>
        {:else if $sections.length > 0}
          <h3 class="qcm-section-title">{group.name}</h3>
        {/if}
        {#if $config.isCardList}
          {#each group.indices as index (index)}
            <QcmSelectionCard
              qcms={$qcms}
              {index}
              {listQcms}
              {updateSelectedQcmId}
              {displayQcmEditor}
              sections={$sections}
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
{/key}
<ModalQcmImport
  {listQcms}
  bind:selectedQcmId={selectedQcmId}
/>

<style>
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

  /* Reprise de l'ancien public/css/qcmcam.css : vignettes de la liste de QCM,
     fabriquées en JS, d'où :global(). */
  :global(#qcms-list section>article) {
    width: 260px;
    display: inline-block;
    vertical-align: top;
  }

  :global(#qcms-list .media-content p) {
    font-size: 1em;
  }
</style>
