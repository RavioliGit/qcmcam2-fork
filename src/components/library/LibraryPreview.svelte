<script lang="ts">
  import { createEventDispatcher, onMount, tick } from 'svelte'
  import type { Library } from '../../lib/ts/services/nextcloudLibraries'
  import { getFile, validateQcmContent, NextcloudError, type NextcloudEntry } from '../../lib/ts/services/nextcloudClient'
  import { renderQuestionsPreview, parseQcmV1ToPreview, type PreviewQuestion } from '../../lib/ts/services/qcm'
  import { renderLatex } from '../../lib/ts/services/katex'
  import { qcms } from '../../lib/ts/services/store'
  import { goToView } from '../../lib/ts/services/navigation'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  // Rendu du markup de question fabriqué par services/qcm.ts ; feuille partagée
  // car plusieurs vues affichent la même structure (cf. son en-tête).
  import '../../styles/question.css'

  export let library: Library
  export let file: NextcloudEntry
  export let password: string | undefined = undefined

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

  onMount(() => { void load() })

  async function load (): Promise<void> {
    loading = true
    errorMessage = ''
    try {
      rawText = await getFile({ instance: library.instance, token: library.token, password }, file.path)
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
      renderLatex(PREVIEW_ID)
    } catch (e) {
      previewQuestions = []
      errorMessage = e instanceof NextcloudError ? e.message : t('library.error.network')
      loading = false
    }
  }

  async function onImport (event: MouseEvent): Promise<void> {
    importing = true
    importError = ''
    try {
      await $qcms.importQcm(rawText, qcmName)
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
      <button class="button is-link" disabled={importing} on:click={onImport}>
        <i class="ri-download-2-line"></i>&nbsp;{t('library.preview.addButton')}
      </button>
    </div>
    {#if importError !== ''}
      <p class="has-text-danger mb-3">{importError}</p>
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
</style>
