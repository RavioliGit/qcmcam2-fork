<script lang="ts">
  import { displayQcmEditor } from '../../lib/ts/services/qcm'
  import { qcms } from '../../lib/ts/services/store'
  import utils from '../../lib/ts/services/utils'
  import QcmsList from '../../lib/ts/models/qcmsList.js'
  import { hideModal } from '../../lib/ts/services/modal'
  import { t, currentLocale } from '../../lib/ts/services/i18n'

  export let listQcms: () => void
  export let selectedQcmId: number
  let modal: HTMLElement

  function replaceMathJax (str: string): string {
    return str
      .replace(/(?<!\\)\\\(/g, "<span class='math-tex'>")
      .replace(/(?<!\\)\\\)/g, '</span>')
  }

  function openQCMFile (qcms: QcmsList, event: Event): void {
    if (event.target !== null) {
      const importModalFoot = document.querySelector('#qm-import-qcm .has-text-danger')
      const input = event.target as unknown as HTMLInputElement
      if (input.files === null) {
        return
      }
      for (let i = 0, len = input.files.length; i < len; i++) {
        const file = input.files[i]
        const reader = new FileReader()
        reader.onload = async function () {
          if (typeof reader.result === 'string') {
            const data = replaceMathJax(reader.result)
            // Un contenu Markdown/Aiken (cf CLAUDE.md, formats d'import) n'est
            // volontairement pas du JSON : JSON.parse échoue alors ici, et `result`
            // doit rester `undefined` plutôt que de planter le `result.uid` juste en
            // dessous (c'était le cas avant que ces deux formats existent - aucun
            // fichier réellement importable ne pouvait déclencher cette erreur).
            let result
            try { result = JSON.parse(data) } catch (e) { result = undefined }
            if (result !== undefined && result !== null && result.uid !== undefined) {
              const resultOfImport = await qcms.importQcmList(data, file.name)
              if (resultOfImport) {
                if (i === len - 1) {
                  utils.DOM.removeClass('qm-import-qcm', 'is-active')
                }
                listQcms()
              } else {
                (importModalFoot as HTMLElement).innerText = t('qcm.import.errorImport')
              }
            } else {
              const qcm = await qcms.importQcm(data, file.name)
              if (qcm !== undefined && i === len - 1) {
                // listQcms()
                selectedQcmId = qcms.list.length - 1
                displayQcmEditor()
                utils.DOM.removeClass('qm-import-qcm', 'is-active')
              } else {
                (importModalFoot as HTMLElement).innerText = t('qcm.import.errorImport')
              }
            }
          }
        }
        reader.onerror = function () {
          if (importModalFoot !== null) {
            (importModalFoot as HTMLElement).innerText = t('qcm.import.errorLoad')
          }
        }
        reader.readAsText(file)
      }
    }
  }
async function importOnlineFile (qcms: QcmsList, event: Event): Promise<void> {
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
    let nomDuFichier = window.prompt(t('qcm.import.namePrompt'), fileName)
    if (nomDuFichier === null) {
      nomDuFichier = t('qcm.import.defaultName')
    }
    const reader = new XMLHttpRequest()
    reader.open('GET', 'phploader.php?url=' + encodeURIComponent(url), false)
    // importQcm() est asynchrone (persistance Dexie) : sans ce await, la promesse
    // qu'elle renvoie n'est jamais `undefined` (c'est un objet Promise), donc la
    // branche "succès" s'exécutait toujours immédiatement, avant même que l'import
    // soit terminé — displayQcmEditor() lisait alors un QCM pas encore dans $qcms.list
    // et plantait (TypeError dans QCMEdition.svelte).
    reader.onreadystatechange = async () => {
      if (reader.readyState === 4) {
        if (reader.status === 200 || reader.status === 0) {
          try {
            const qcm = await qcms.importQcm(reader.responseText, nomDuFichier)
            if (qcm !== undefined) {
              listQcms()
              selectedQcmId = qcms.list.length - 1
              displayQcmEditor()
              utils.DOM.removeClass('qm-import-qcm', 'is-active')
            } else if (importModalFoot !== null) {
              (importModalFoot as HTMLElement).innerText = t('qcm.import.errorFormat')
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
async function importQCMFromText (qcms: QcmsList, event: Event): Promise<void> {
  if (event.target !== null) {
    const importModalFoot = document.querySelector('#qcm-import-qcm .has-text-danger')
    const input = event.target as HTMLTextAreaElement
    if (input.value !== '') {
      let Titre = window.prompt(t('qcm.import.namePrompt'))
      if (Titre === null) {
        Titre = t('qcm.import.defaultName')
      }
      // cf commentaire de importOnlineFile ci-dessus : await indispensable, importQcm()
      // est asynchrone.
      const qcm = await qcms.importQcm(input.value, Titre)
      if (qcm !== undefined) {
        listQcms()
        selectedQcmId = qcms.list.length - 1
        displayQcmEditor()
        utils.DOM.removeClass('qm-import-qcm', 'is-active')
      } else if (importModalFoot !== null) {
        (importModalFoot as HTMLElement).innerText = t('qcm.import.errorFormat')
      }
    }
  }
}
</script>

{#key $currentLocale}
<!-- svelte-ignore a11y-no-static-element-interactions -->
<!-- svelte-ignore a11y-click-events-have-key-events -->
<div class="modal" id="qm-import-qcm" bind:this={modal}>
  <div class="modal-background" on:click|self={() => hideModal(modal)}></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">{t('qcm.import.title')}</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-import-qcm" on:click={() => hideModal(modal)}></button>
    </header>
    <section class="modal-card-body">
      <div class="label">{t('qcm.import.fileLabel')}</div>
      <div class="file is-centered">
        <label class="file-label">
          <input
            class="file-input"
            type="file"
            id="import-qcm-file"
            name="resume"
            accept=".txt,.json,.md"
            on:change={(event) => { openQCMFile($qcms, event) }}
            multiple
          >
          <span class="file-cta">
            <span class="file-icon">
              <i class="ri-upload-2-line"></i>
            </span>
            <span class="file-label">
              {t('qcm.import.fileButton')}
            </span>
          </span>
          <span class="file-name">{t('qcm.import.fileFormats')}</span>
        </label>
      </div>
      <div class="label">{t('qcm.import.onlineLabel')}</div>
      <input
        type="text"
        id="import-qcm-url"
        class="input"
        placeholder={t('qcm.import.onlinePlaceholder')}
        on:input={(event) => { importOnlineFile($qcms, event) }}
      >
      <div class="label">{t('qcm.import.pasteLabel')}</div>
      <!-- textarea (pas un <input> mono-ligne) : indispensable pour les formats
           sensibles aux retours à la ligne (Markdown, Aiken) — un <input> les aurait
           silencieusement aplatis en une seule ligne, rendant leur import impossible
           par ce champ alors qu'il fonctionne très bien depuis un fichier. -->
      <textarea
        id="import-qcm-text"
        class="textarea"
        rows="4"
        placeholder={t('qcm.import.pastePlaceholder')}
        on:input={(event) => { importQCMFromText($qcms, event) }}
      ></textarea>
    </section>
    <footer class="modal-card-foot">
      <a href="blabla.html">{t('qcm.import.footerLink')}</a>
      <span class="has-text-danger"></span>
    </footer>
  </div>
</div>
{/key}
