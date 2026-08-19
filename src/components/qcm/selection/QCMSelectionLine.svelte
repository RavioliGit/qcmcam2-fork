<script lang="ts">
  import utils from '../../../lib/ts/services/utils'
  import Qcm from '../../../lib/ts/models/qcm'
  import storage from '../../../lib/ts/services/storage'
  import type Section from '../../../lib/ts/models/section'
  import { loadPersonalStorage, loadPassword, sendQcmToPersonalStorage } from '../../../lib/ts/services/nextcloudUserStorage'
  import { sectionFolderPath } from '../../../lib/ts/services/sections'
  import { NextcloudError } from '../../../lib/ts/services/nextcloudClient'
  import { t, currentLocale } from '../../../lib/ts/services/i18n'

  export let qcms
  export let index
  export let listQcms: () => void
  export let updateSelectedQcmId: (id: number) => void
  export let displayQcmEditor: () => void
  export let sections: Section[] = []
  // sections proposées au déplacement, dans l'ordre de l'arborescence et libellées par leur
  // chemin complet (calculé une fois par QCMSelection.svelte plutôt qu'une fois par carte)
  export let sectionOptions: Array<{ id: number, label: string }> = []
  export let moveQcmToSection: (qcmId: number, sectionId: number) => Promise<void> = async () => {}
  export let backedUp = false
  export let markBackedUp: (qcmId: number) => void = () => {}

  let id: number
  let title: string
  let sectionId: number = 0
  let isMarkdown = false
  let sendingToBackup = false

  // dérivation réactive, pas onMount (qui ne se relance pas) : le tri
  // (sortQcms() dans QCMSelection.svelte) réordonne $qcms.list en place, et
  // le {#each group.indices as index (index)} de QCMSelection.svelte réutilise
  // la même instance de composant tant que la même valeur d'index réapparaît
  // dans le groupe - même si elle pointe maintenant vers un qcm différent.
  // Un onMount ne relirait donc plus jamais qcms.list[index] après le tri
  // initial, affichant un nom/id de qcm périmé (cf QCMSelectionCard.svelte,
  // qui utilise déjà ce pattern réactif correctement).
  $: if (qcms) {
    id = qcms.list[index][0]
    title = qcms.list[index][1]
    sectionId = qcms.list[index][4] ?? 0
    isMarkdown = qcms.list[index][5] === 'markdown'
  }

  const editQcm = () => {
    try {
      storage.db.store_data.put({ uid: 'QCMCamlatestSelectedQCM', data: String(id) })
      updateSelectedQcmId(index)
      displayQcmEditor()
    } catch (e) {
      alert(t('qcm.selection.errorLoadQcm'))
      console.warn(e)
    }
  }

  const copyQcm = async () => {
    try {
      const qcm = await Qcm.load(id)
      const newQcm = await qcm.copy()
      await newQcm.save()
      qcms.list.push([newQcm.id, newQcm.name, newQcm.questionsList[0], newQcm.questionsList.length, newQcm.sectionId, newQcm.type])
      await qcms.save()
      listQcms()
    } catch (err) {
      console.error('Erreur de copie', err)
    }
  }

  const downloadQcm = async () => {
    try {
      const qcm = await Qcm.load(id)
      const content = await qcm.export()
      const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
      utils.file.download(blob, `${qcm.name}.txt`)
    } catch (err) {
      console.warn('oupsi export qcm !', err)
    }
  }

  // Envoi direct vers le dossier de sauvegarde personnel sans repasser par
  // « Bibliothèques » → Parcourir — voir
  // docs/specs/nextcloud-user-storage-extensions.md, point 2.
  const sendToBackup = async () => {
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
    sendingToBackup = true
    try {
      const qcm = await Qcm.load(id)
      const content = JSON.stringify(await qcm.export(), null, 2)
      const share = { mode: 'share' as const, instance: personalStorage.instance, token: personalStorage.token, password }
      // Rangé dans le dossier de la section du QCM (créés au besoin), racine si sans
      // section : une sous-section donne un sous-dossier, l'arborescence distante reflète
      // donc celle de la vue QCM — voir
      // docs/specs/nextcloud-user-storage-extensions.md, point 3.
      const folderPath = sectionFolderPath(sections, sectionId)
      const filename = await sendQcmToPersonalStorage(share, folderPath, qcm.name, content)
      markBackedUp(id)
      alert(t('qcm.selection.backupSent', { name: qcm.name, filename }))
    } catch (err) {
      alert(err instanceof NextcloudError ? err.message : t('qcm.selection.errorBackupSend'))
    }
    sendingToBackup = false
  }

  const deleteQcm = async () => {
    if (confirm(t('qcm.selection.confirmDeleteQcm', { title }))) {
      await qcms.deleteQcmById(id)
      await qcms.save()
      listQcms()
    }
  }
</script>

{#key $currentLocale}
<div class="qcm-line">
    <div class="floatting">
      <input type="checkbox" value={id} id="qcm-selection-{index}" class="check-selection">
    </div>
    <label for="qcm-selection-{index}" class="qcm-title">
      {#if isMarkdown}<i class="ri-markdown-line" title={t('qcm.selection.markdownBadge')}></i>{/if}
      {#if backedUp}<i class="ri-cloud-line has-text-success" title={t('qcm.selection.alreadyBackedUp')}></i>{/if}
      {title}
    </label>
    <select
      class="qcm-section-select"
      title={t('qcm.selection.actions.moveToSection')}
      value={sectionId}
      on:change={(e) => { if (e.target instanceof HTMLSelectElement) moveQcmToSection(Number(id), Number(e.target.value)) }}
    >
      <option value={0}>{t('qcm.selection.noSection')}</option>
      {#each sectionOptions as option (option.id)}
        <option value={option.id}>{option.label}</option>
      {/each}
    </select>
    <div class="button-list">
        <button class="btn-select-qcm" title={t('qcm.selection.actions.edit')} on:click={editQcm}>
        <i class="ri-edit-line"></i>
        </button>
        <button class="btn-select-qcm" title={t('qcm.selection.actions.duplicate')} on:click={copyQcm}>
        <i class="ri-file-copy-line"></i>
        </button>
        <button class="btn-select-qcm" title={t('qcm.selection.actions.export')} on:click={downloadQcm}>
        <i class="ri-file-download-line"></i>
        </button>
        <button class="btn-select-qcm" title={t('qcm.selection.actions.sendToBackup')} disabled={sendingToBackup} on:click={sendToBackup}>
        <i class="ri-upload-cloud-2-line"></i>
        </button>
        <button class="btn-select-qcm" title={t('qcm.selection.actions.delete')} on:click={deleteQcm}>
        <i class="ri-delete-bin-line"></i>
        </button>
    </div>
</div>
{/key}

<style>
    .qcm-line {
        margin-left: 1em;
        margin-bottom: 0.3em;
        position: relative;
    }
    .qcm-line::before {
        content: '';
        display: inline-block;
        vertical-align: middle;
        margin-right: 0.5em;
        width: 0.5em;
        height: 0.5em;
        border-radius: 50%;
        background-color: grey;
    }
    .button-list {
        display: inline-block;
        vertical-align: middle;
    }
    .qcm-section-select {
        display: inline-block;
        vertical-align: middle;
        margin-left: 0.5em;
        margin-right: 0.5em;
    }
    .qcm-title {
        display: inline-block;
        vertical-align: middle;
    }
    .qcm-title i.ri-markdown-line {
        margin-right: 0.3em;
        color: rgb(120, 120, 120);
    }
    .qcm-line .floatting {
      position: absolute;
      top:0.4rem;
      left:-0.2rem;
    }
    .qcm-line .floatting input {
      display: none;
    }
    .qcm-line .floatting input:checked {
      display: block;
    }
    .qcm-line label {
      cursor: pointer;
    }
    .qcm-line:hover .floatting input {
      display: block;
    }

</style>