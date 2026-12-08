<script lang="ts">
  // [fork Primaria] «Crear con IA»: 1) la app prepara las instrucciones para
  // copiarlas en cualquier IA; 2) se pega su respuesta y se crea el cuestionario.
  // Sin conexión a ningún servicio: todo ocurre en el navegador.
  import { createEventDispatcher } from 'svelte'
  import { buildAiPrompt, parseAiMarkdown } from '../../lib/ts/services/forkAi'
  import { t, currentLocale } from '../../lib/ts/services/i18n'

  const dispatch = createEventDispatcher<{ close: undefined, create: { parsed: ReturnType<typeof parseAiMarkdown>['parsed'] } }>()

  let topic = ''
  let level = ''
  let count = 10
  let extra = ''
  let pasted = ''
  let copied = false
  let creating = false

  $: prompt = buildAiPrompt({ topic, level, count, extra }, $currentLocale)
  $: result = pasted.trim() === '' ? null : parseAiMarkdown(pasted)
  $: questionCount = result?.parsed.questions.length ?? 0

  async function copyPrompt (): Promise<void> {
    try {
      await navigator.clipboard.writeText(prompt)
    } catch {
      const area = document.getElementById('fork-ai-prompt') as HTMLTextAreaElement | null
      area?.select()
      document.execCommand('copy')
    }
    copied = true
    setTimeout(() => { copied = false }, 2000)
  }

  function create (): void {
    if (result === null || questionCount === 0 || creating) return
    creating = true
    dispatch('create', { parsed: result.parsed })
  }

  function onKeydown (event: KeyboardEvent): void {
    if (event.key === 'Escape') dispatch('close')
  }
</script>

<svelte:window on:keydown={onKeydown} />

<div class="fork-ai-backdrop" role="presentation" on:click|self={() => dispatch('close')}>
  <div class="fork-ai-dialog box" role="dialog" aria-modal="true" aria-label={t('fork.ai.title')}>
    <button class="delete is-pulled-right" aria-label={t('fork.ai.close')} on:click={() => dispatch('close')}></button>
    <h3 class="title is-4"><i class="ri-sparkling-line"></i> {t('fork.ai.title')}</h3>
    <p class="fork-ai-intro">{t('fork.ai.intro')}</p>

    <div class="fork-ai-columns">
      <section>
        <h4 class="fork-ai-step"><span>1</span> {t('fork.ai.step1')}</h4>
        <label class="label" for="fork-ai-topic">{t('fork.ai.topic')}</label>
        <input id="fork-ai-topic" class="input" type="text" bind:value={topic} placeholder={t('fork.ai.topicPlaceholder')}>
        <div class="fork-ai-row">
          <div>
            <label class="label" for="fork-ai-level">{t('fork.ai.level')}</label>
            <input id="fork-ai-level" class="input" type="text" bind:value={level} placeholder={t('fork.ai.levelPlaceholder')}>
          </div>
          <div class="fork-ai-count">
            <label class="label" for="fork-ai-count">{t('fork.ai.count')}</label>
            <input id="fork-ai-count" class="input" type="number" min="1" max="50" bind:value={count}>
          </div>
        </div>
        <label class="label" for="fork-ai-extra">{t('fork.ai.extra')}</label>
        <input id="fork-ai-extra" class="input" type="text" bind:value={extra} placeholder={t('fork.ai.extraPlaceholder')}>
        <textarea id="fork-ai-prompt" class="textarea fork-ai-prompt" readonly value={prompt}></textarea>
        <button class="button is-warning" on:click={copyPrompt}>
          <i class="ri-file-copy-line mr-1"></i>{copied ? t('fork.ai.copied') : t('fork.ai.copy')}
        </button>
      </section>

      <section>
        <h4 class="fork-ai-step"><span>2</span> {t('fork.ai.step2')}</h4>
        <textarea class="textarea fork-ai-paste" bind:value={pasted} placeholder={t('fork.ai.pastePlaceholder')}></textarea>
        {#if result !== null}
          <p class="fork-ai-status" class:is-bad={questionCount === 0}>
            {questionCount === 0 ? t('fork.ai.none') : t('fork.ai.detected', { n: questionCount })}
          </p>
          {#if result.errors.length > 0}
            <ul class="fork-ai-errors">
              {#each result.errors.slice(0, 5) as error}<li>{t('fork.ai.question')} {error}</li>{/each}
            </ul>
          {/if}
        {/if}
        <button class="button is-success" disabled={questionCount === 0 || creating} on:click={create}>
          <i class="ri-magic-line mr-1"></i>{t('fork.ai.create')}
        </button>
      </section>
    </div>
  </div>
</div>

<style>
  .fork-ai-backdrop {
    position: fixed;
    inset: 0;
    z-index: 1200;
    background-color: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }

  .fork-ai-dialog {
    width: min(1100px, 100%);
    max-height: 100%;
    overflow-y: auto;
    border-top: 4px solid #ffa14a;
  }

  .fork-ai-intro {
    margin-bottom: 1rem;
    color: #555;
  }

  .fork-ai-columns {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.5rem;
  }

  @media (max-width: 800px) {
    .fork-ai-columns {
      grid-template-columns: 1fr;
    }
  }

  .fork-ai-step {
    font-weight: 700;
    font-size: 1.1rem;
    margin-bottom: 0.6rem;
  }

  .fork-ai-step span {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.6em;
    height: 1.6em;
    border-radius: 50%;
    background-color: #ffa14a;
    color: #1a1000;
    margin-right: 0.3em;
  }

  .label {
    margin: 0.5rem 0 0.2rem;
  }

  .fork-ai-row {
    display: flex;
    gap: 0.75rem;
  }

  .fork-ai-row > div:first-child {
    flex: 1;
  }

  .fork-ai-count {
    width: 7rem;
  }

  .fork-ai-prompt {
    margin: 0.75rem 0;
    min-height: 11rem;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 0.78rem;
    background-color: #f7f7f7;
  }

  .fork-ai-paste {
    min-height: 22rem;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 0.85rem;
    margin-bottom: 0.5rem;
  }

  .fork-ai-status {
    font-weight: 700;
    color: #1e8a3a;
    margin-bottom: 0.4rem;
  }

  .fork-ai-status.is-bad {
    color: #c0392b;
  }

  .fork-ai-errors {
    font-size: 0.85rem;
    color: #a35200;
    margin: 0 0 0.6rem 1.2rem;
    list-style: disc;
  }
</style>
