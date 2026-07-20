<script lang="ts">
  import { createEventDispatcher, onMount, tick } from 'svelte'
  import type { Library } from '../../lib/ts/services/nextcloudLibraries'
  import { getFile, validateQcmContent, NextcloudError, type NextcloudEntry } from '../../lib/ts/services/nextcloudClient'
  import { renderQuestionsPreview, type PreviewQuestion } from '../../lib/ts/services/qcm'
  import { renderLatex } from '../../lib/ts/services/katex'
  import { qcms } from '../../lib/ts/services/store'
  import { goToView } from '../../lib/ts/services/navigation'

  export let library: Library
  export let file: NextcloudEntry

  const dispatch = createEventDispatcher<{ back: void, imported: void }>()
  const PREVIEW_ID = 'library-preview-questions'

  // Forme réelle d'un export qcmcam2 (voir Qcm.export()) : sérialisation
  // brute des champs privés de Question/Answer, pas encore de vraies
  // instances de classe — la prévisualisation lit ces champs directement
  // sans persister, exactement comme Stats.svelte lit les champs privés
  // bruts d'une session (cf CLAUDE.md, note sur remake()).
  interface RawAnswer { _content: string, _isCorrect: boolean }
  interface RawQuestion { _content: string, _displayMode: string, _answers: RawAnswer[] }
  interface RawQcmExport { qcm: { _name: string }, questions: RawQuestion[] }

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
      rawText = await getFile({ instance: library.instance, token: library.token }, file.path)
      const { name, raw } = validateQcmContent(rawText)
      const parsed = raw as RawQcmExport
      qcmName = name
      previewQuestions = parsed.questions.map((question) => ({
        content: question._content,
        displayMode: question._displayMode,
        answers: question._answers.map((answer) => ({ content: answer._content, isCorrect: answer._isCorrect }))
      }))
      previewHtml = renderQuestionsPreview(previewQuestions)
      await tick()
      renderLatex(PREVIEW_ID)
    } catch (e) {
      previewQuestions = []
      errorMessage = e instanceof NextcloudError ? e.message : 'Le proxy est injoignable, réessayez plus tard.'
    }
    loading = false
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
      goToView(event, 'qcm')
    } catch (e) {
      importError = "Impossible d'importer ce QCM."
    }
    importing = false
  }
</script>

<div>
  <button class="button is-small mb-3" on:click={() => dispatch('back')}>
    <i class="ri-arrow-left-line"></i>&nbsp;Retour au dossier
  </button>

  {#if loading}
    <p>Chargement…</p>
  {:else if errorMessage !== ''}
    <p class="has-text-danger">{errorMessage}</p>
  {:else}
    <div class="is-flex is-align-items-center is-justify-content-space-between mb-3">
      <h3 class="title is-5">{qcmName}</h3>
      <button class="button is-link" disabled={importing} on:click={onImport}>
        <i class="ri-download-2-line"></i>&nbsp;Ajouter à ma bibliothèque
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
