<script lang="ts">
  import { createEventDispatcher, onDestroy, onMount, tick } from 'svelte'
  import QRCode from 'qrcode'
  import type { BrowsableLibrary } from '../../lib/ts/services/libraries'
  import { validateQcmContent } from '../../lib/ts/services/library/qcmContent'
  import { getFile, shareAccess } from '../../lib/ts/services/library/webdav'
  import { providerFor } from '../../lib/ts/services/library/registry'
  import { LibraryError, type LibraryEntry, type LibrarySource, type WebdavAccess } from '../../lib/ts/services/library/types'
  import { renderQuestionsPreview, parseQcmV1ToPreview, textToQuestionWidthFactor, type PreviewQuestion } from '../../lib/ts/services/qcm'
  import { renderLatex } from '../../lib/ts/services/katex'
  import { buildEleveLinkUrl } from '../../lib/ts/models/eleveLink'
  import { qcms, config, sections } from '../../lib/ts/services/store'
  import { ensureSectionPath } from '../../lib/ts/services/sections'
  import { goToView } from '../../lib/ts/services/navigation'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  // Rendu du markup de question fabriqué par services/qcm.ts ; feuille partagée
  // car plusieurs vues affichent la même structure (cf. son en-tête).
  import '../../styles/question.css'

  export let library: BrowsableLibrary
  export let file: LibraryEntry
  // Accès authentifié au dossier personnel — requis pour lire un fichier du
  // stockage personnel (voir LibraryBrowser.svelte) ; absent pour une
  // bibliothèque commune, dont la lecture passe par providerFor() ci-dessous
  // et ne manipule jamais de secret.
  export let access: WebdavAccess | undefined = undefined
  // Recrée localement, à l'import, les sections correspondant aux dossiers du fichier
  // distant (voir onImport) — activé pour le stockage personnel uniquement, cf. son
  // instanciation dans LibraryBrowser.svelte.
  export let mapFoldersToSections = false

  const dispatch = createEventDispatcher<{ imported: void }>()
  const PREVIEW_ID = 'library-preview-questions'

  let loading = true
  let errorMessage = ''
  let importing = false
  let importError = ''
  let qcmName = ''
  let previewQuestions: PreviewQuestion[] = []
  let previewHtml = ''
  let rawText = ''
  let eleveLinkUrl = ''
  let eleveQrDataUrl = ''
  let eleveLinkCopied = false

  onMount(() => {
    void load()
    window.addEventListener('resize', adjustPreviewFontSize)
  })
  onDestroy(() => { window.removeEventListener('resize', adjustPreviewFontSize) })

  // Même technique que setQCMCardsFontSize() (QCMSelection.svelte) et
  // setQCMQuestionFontSize() (services/qcm.ts) : .question (question.css) ne
  // fixe qu'un font-size:1em, relatif au conteneur — sans ce calcul, l'aperçu
  // hérite du corps de texte ambiant de l'appli (~1rem) au lieu de la taille
  // large utilisée partout ailleurs pour une question (édition, diaporama,
  // vignettes), d'où un texte minuscule dans cet aperçu (bug constaté).
  function adjustPreviewFontSize (): void {
    const container = document.getElementById(PREVIEW_ID)
    if (container === null) return
    const width = container.getBoundingClientRect().width
    if (width > 0) container.style.fontSize = String(width / textToQuestionWidthFactor) + 'px'
  }

  // Invariant interne : le dossier personnel fournit toujours un `access`
  // authentifié (voir LibraryBrowser.svelte), donc `library` n'y porte
  // jamais de `source` — load()/onGenerateEleveLink() ci-dessous ne
  // l'appellent que dans la branche `access === undefined`, réservée aux
  // bibliothèques communes (BrowsableLibrary avec `source`, voir
  // libraries.ts). Erreur explicite plutôt qu'une LibrarySource WebDAV
  // factice (jeton vide) qui aurait pu être déréférencée par erreur.
  function requireSource (): LibrarySource {
    if (!('source' in library)) throw new LibraryError('not-found', t('library.error.libraryNotFound'))
    return library.source
  }

  async function load (): Promise<void> {
    loading = true
    errorMessage = ''
    try {
      // Pour une bibliothèque (access absent), on passe par le fournisseur
      // (registre) — pour le dossier personnel, l'accès authentifié transmis
      // par LibraryBrowser.svelte reste nécessaire, et getFile() est appelé
      // directement : deux chemins distincts, jamais fusionnés.
      if (access !== undefined) {
        rawText = await getFile(access, file.path)
      } else {
        const source = requireSource()
        rawText = await providerFor(source).get(source, file.path)
      }
      const parsedContent = validateQcmContent(rawText, file.name)
      qcmName = parsedContent.name
      if (parsedContent.format === 'qcmcam2') {
        previewQuestions = parsedContent.raw.questions.map((question) => ({
          content: question._content,
          displayMode: question._displayMode,
          answers: question._answers.map((answer) => ({ content: answer._content, isCorrect: answer._isCorrect }))
        }))
      } else if (parsedContent.format === 'qcmcam1') {
        previewQuestions = parseQcmV1ToPreview(parsedContent.raw)
      } else {
        // markdown / aiken : ParsedQuestion[] (markdownQcm.ts/aikenQcm.ts) a déjà
        // exactement la forme PreviewQuestion[] (content/displayMode/answers),
        // aucune conversion dédiée nécessaire ici contrairement au format v1.
        previewQuestions = parsedContent.raw.questions
      }
      previewHtml = renderQuestionsPreview(previewQuestions)
      // `loading` doit repasser à false AVANT tick()/renderLatex() : le
      // conteneur #PREVIEW_ID n'existe dans le DOM que dans la branche
      // {:else} du {#if loading} du template — renderLatex() cherchait
      // .math-tex dans un conteneur pas encore monté (bug constaté : les
      // spans math-tex restaient tels quels, jamais rendus par KaTeX).
      loading = false
      await tick()
      adjustPreviewFontSize()
      renderLatex(PREVIEW_ID, { sansSerif: $config.katexSansSerif })
    } catch (e) {
      previewQuestions = []
      errorMessage = e instanceof LibraryError ? e.message : t('library.error.network')
      loading = false
    }
  }

  // Lien élève : seulement depuis une bibliothèque partagée (access
  // undefined), jamais depuis le Dossier personnel protégé — voir la
  // condition d'affichage du bouton dans le template. Verrou structurel en
  // plus de l'absence de champ password dans EleveLink lui-même (aucun lien
  // élève ne peut donc jamais viser un partage protégé).
  async function onGenerateEleveLink (): Promise<void> {
    const eleveBase = window.location.origin + window.location.pathname.replace(/index\.html$/, '') + 'eleve.html'
    // EleveLink reste au format instance/token (voir models/eleveLink.ts,
    // hors périmètre de cette tâche) : shareAccess() extrait ces deux
    // champs de la source WebDAV/Nextcloud — le seul cas possible ici,
    // le bouton n'étant proposé que pour ces bibliothèques (prop `access`
    // undefined, voir la garde du template). Nom local distinct du prop
    // `access` (qui désigne l'accès authentifié au dossier personnel) pour
    // ne pas le masquer.
    const libraryAccess = shareAccess(requireSource()) as Extract<WebdavAccess, { mode: 'share' }>
    eleveLinkUrl = buildEleveLinkUrl(eleveBase, {
      instance: libraryAccess.instance,
      token: libraryAccess.token,
      path: file.path,
      name: qcmName
    })
    eleveLinkCopied = false
    eleveQrDataUrl = await QRCode.toDataURL(eleveLinkUrl)
  }

  async function onCopyEleveLink (): Promise<void> {
    await navigator.clipboard.writeText(eleveLinkUrl)
    eleveLinkCopied = true
  }

  async function onImport (event: MouseEvent): Promise<void> {
    importing = true
    importError = ''
    try {
      const imported = await $qcms.importQcm(rawText, qcmName)
      // Le QCM retrouve la section correspondant à son emplacement distant : les dossiers
      // parents du fichier (créés à l'envoi d'après l'arborescence des sections, cf.
      // services/sections.ts) redeviennent une chaîne de section/sous-sections, créée ici
      // si elle n'existe pas encore localement.
      if (mapFoldersToSections && imported !== undefined) {
        const folderNames = file.path.split('/').slice(0, -1).filter((segment) => segment !== '')
        if (folderNames.length > 0) {
          const { sectionId, sections: updatedSections } = await ensureSectionPath($sections, folderNames)
          $sections = updatedSections
          await $qcms.moveQcmToSection(imported.id, sectionId)
        }
      }
      // getMiniatures() régénère les vignettes/le tri interne avant de
      // notifier les abonnés — même convention que QCMSelection.svelte
      // après un import classique.
      await $qcms.getMiniatures()
      $qcms = $qcms
      dispatch('imported')
      // La spec attend une confirmation explicite à l'ajout ("le QCM
      // apparaît…") ; auparavant la navigation vers ?view=qcm était le seul
      // signal, ce qui la rendait indiscernable d'un import silencieux —
      // même convention alert() que le reste de l'appli (Group.svelte,
      // QCMEdition.svelte) plutôt qu'un nouveau système de notification.
      alert(t('library.alert.qcmImported', { name: qcmName }))
      goToView(event, 'qcm')
    } catch (e) {
      importError = t('library.error.importQcmFailed')
    }
    importing = false
  }
</script>

{#key $currentLocale}
<div>
  {#if loading}
    <p>{t('library.common.loading')}</p>
  {:else if errorMessage !== ''}
    <p class="has-text-danger">{errorMessage}</p>
  {:else}
    <div class="is-flex is-align-items-center is-justify-content-space-between mb-3">
      <h3 class="title is-5">{qcmName}</h3>
      <div class="is-flex" style="gap: 0.5em;">
        {#if access === undefined}
          <button class="button" on:click={onGenerateEleveLink}>
            <i class="ri-share-forward-line"></i>&nbsp;{t('library.preview.generateEleveLinkButton')}
          </button>
        {/if}
        <button class="button is-link" disabled={importing} on:click={onImport}>
          <i class="ri-download-2-line"></i>&nbsp;{t('library.preview.addButton')}
        </button>
      </div>
    </div>
    {#if importError !== ''}
      <p class="has-text-danger mb-3">{importError}</p>
    {/if}
    {#if eleveLinkUrl !== ''}
      <div class="eleve-link-box mb-3">
        <p class="eleve-link-title">{t('library.preview.eleveLinkTitle')}</p>
        <div class="eleve-link-row">
          {#if eleveQrDataUrl !== ''}
            <img src={eleveQrDataUrl} alt="QR code" class="eleve-link-qr" />
          {/if}
          <div class="eleve-link-copy-area">
            <input class="input" type="text" readonly value={eleveLinkUrl} />
            <button class="button" on:click={onCopyEleveLink}>
              {eleveLinkCopied ? t('library.preview.eleveLinkCopied') : t('library.preview.eleveLinkCopy')}
            </button>
          </div>
        </div>
      </div>
    {/if}
    <div id={PREVIEW_ID} class="library-preview-questions">
      {@html previewHtml}
    </div>
  {/if}
</div>
{/key}

<style>
  .library-preview-questions :global(.library-preview-question) {
    margin-bottom: 1.5em;
  }
  .library-preview-questions :global(.library-preview-label) {
    font-weight: bold;
    color: #555;
    margin-bottom: 0.3em;
  }

  .eleve-link-box {
    border: 1px solid #ddd;
    border-radius: 0.4em;
    padding: 1em;
    background-color: #fafafa;
  }

  .eleve-link-title {
    font-weight: bold;
    margin-bottom: 0.5em;
  }

  .eleve-link-row {
    display: flex;
    align-items: center;
    gap: 1em;
    flex-wrap: wrap;
  }

  .eleve-link-qr {
    width: 120px;
    height: 120px;
  }

  .eleve-link-copy-area {
    display: flex;
    gap: 0.5em;
    flex: 1;
    min-width: 220px;
  }

  .eleve-link-copy-area .input {
    flex: 1;
  }
</style>
