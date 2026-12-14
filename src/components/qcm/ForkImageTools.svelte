<script lang="ts">
  // [fork Primaria] Herramientas de imagen del editor:
  //  - «crop»: recortar una imagen antes de insertarla;
  //  - «figure»: crear figuras de fracciones (círculo, barra, cuadrícula) haciendo
  //    clic en las partes que se quieren colorear.
  // El resultado es una imagen PNG normal (compatible con la web oficial) que se
  // inserta en el enunciado o en una respuesta. Todo ocurre en el navegador.
  import { createEventDispatcher, onMount } from 'svelte'
  import { pasteImageInto, insertImageWithAlt } from '../../lib/ts/services/forkImages'
  import { t } from '../../lib/ts/services/i18n'
  import { figureSvg, figureToPng, figureAlt, themesFor, totalCells, type FigureShape, type FigureTheme, type FigureSpec } from '../../lib/ts/services/forkFigures'

  export let mode: 'crop' | 'figure'
  export let file: File | null = null
  export let targets: Array<{ label: string, element: HTMLElement }> = []
  export let targetIndex = 0
  // [fork] si se indica, el recorte sustituye a una imagen ya insertada
  // (en «figure», sustituye a la figura que se está editando; `alt` la describe)
  export let replace: ((result: File, alt?: string) => Promise<void>) | null = null
  // [fork] figura que se edita (leída del alt de la imagen)
  export let initial: FigureSpec | null = null

  const dispatch = createEventDispatcher<{ close: undefined }>()
  let busy = false

  // ---------- Recorte ----------
  let imageUrl = ''
  let imageElement: HTMLImageElement
  let stage: HTMLDivElement
  // selección en fracciones (0..1) de la imagen mostrada
  let selection: { x: number, y: number, w: number, h: number } | null = null
  let dragStart: { x: number, y: number } | null = null

  onMount(() => {
    if (file !== null) imageUrl = URL.createObjectURL(file)
    return () => { if (imageUrl !== '') URL.revokeObjectURL(imageUrl) }
  })

  function relativePoint (event: PointerEvent): { x: number, y: number } {
    const rect = imageElement.getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    }
  }

  function onPointerDown (event: PointerEvent): void {
    event.preventDefault()
    stage.setPointerCapture(event.pointerId)
    dragStart = relativePoint(event)
    selection = { x: dragStart.x, y: dragStart.y, w: 0, h: 0 }
  }

  function onPointerMove (event: PointerEvent): void {
    if (dragStart === null) return
    const point = relativePoint(event)
    selection = {
      x: Math.min(dragStart.x, point.x),
      y: Math.min(dragStart.y, point.y),
      w: Math.abs(point.x - dragStart.x),
      h: Math.abs(point.y - dragStart.y)
    }
  }

  function onPointerUp (): void {
    dragStart = null
    if (selection !== null && (selection.w < 0.02 || selection.h < 0.02)) selection = null
  }

  async function cropToFile (): Promise<File | null> {
    if (file === null) return null
    if (selection === null) return file
    const naturalWidth = imageElement.naturalWidth
    const naturalHeight = imageElement.naturalHeight
    const sx = Math.round(selection.x * naturalWidth)
    const sy = Math.round(selection.y * naturalHeight)
    const sw = Math.max(1, Math.round(selection.w * naturalWidth))
    const sh = Math.max(1, Math.round(selection.h * naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = sw
    canvas.height = sh
    canvas.getContext('2d')?.drawImage(imageElement, sx, sy, sw, sh, 0, 0, sw, sh)
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'
    const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, type, 0.92) })
    if (blob === null) return file
    return new File([blob], 'recorte.' + (type === 'image/jpeg' ? 'jpg' : 'png'), { type })
  }

  // ---------- Figuras (dibujo en services/forkFigures.ts) ----------
  let shape: FigureShape = initial?.shape ?? 'circle'
  let theme: FigureTheme = initial?.theme ?? 'plain'
  let parts = initial?.parts ?? 4
  let rows = initial?.rows ?? 2
  let cols = initial?.cols ?? 4
  let color = initial?.color ?? '#5593dd'
  let filled: boolean[] = initial?.filled.slice() ?? []

  $: total = totalCells({ shape, parts, rows, cols })
  $: if (filled.length !== total) filled = Array.from({ length: total }, (_, i) => i < Math.floor(total / 2))
  $: if (!themesFor(shape).includes(theme)) theme = 'plain'
  $: filledCount = filled.filter(Boolean).length
  $: spec = { shape, theme, parts, rows, cols, color, filled } satisfies FigureSpec
  $: preview = figureSvg(spec)

  const THEME_ICONS: Record<FigureTheme, string> = { plain: '🎨', pizza: '🍕', cake: '🍰', orange: '🍊', chocolate: '🍫', bonbons: '🍬', eggs: '🥚' }

  function onPreviewClick (event: MouseEvent): void {
    const cell = event.target instanceof Element ? event.target.closest('[data-cell]') : null
    if (cell === null) return
    const index = Number(cell.getAttribute('data-cell'))
    filled[index] = !filled[index]
    filled = filled
  }

  async function figureToFile (): Promise<File | null> {
    return await figureToPng(spec)
  }

  async function insert (): Promise<void> {
    if (busy) return
    busy = true
    try {
      const result = mode === 'crop' ? await cropToFile() : await figureToFile()
      const alt = mode === 'figure' ? figureAlt(spec) : undefined
      const target = targets[targetIndex]?.element
      if (result !== null && replace !== null) await replace(result, alt)
      else if (result !== null && target !== undefined) {
        if (alt !== undefined) void insertImageWithAlt(target, result, alt)
        else void pasteImageInto(target, result)
      }
      dispatch('close')
    } finally {
      busy = false
    }
  }

  function onKeydown (event: KeyboardEvent): void {
    if (event.key === 'Escape') dispatch('close')
  }
</script>

<svelte:window on:keydown={onKeydown} />

<div class="fork-it-backdrop" role="presentation" on:click|self={() => dispatch('close')}>
  <div class="fork-it-dialog box" role="dialog" aria-modal="true">
    <button class="fork-it-close" aria-label={t('fork.ai.close')} on:click={() => dispatch('close')}>×</button>
    <h3 class="title is-5">{mode === 'crop' ? t('fork.image.cropTitle') : t('fork.figure.title')}</h3>

    {#if mode === 'crop'}
      <p class="fork-it-hint">{t('fork.image.cropHint')}</p>
      <div
        class="fork-crop-stage"
        bind:this={stage}
        on:pointerdown={onPointerDown}
        on:pointermove={onPointerMove}
        on:pointerup={onPointerUp}
        role="presentation"
      >
        {#if imageUrl !== ''}
          <img src={imageUrl} alt="" bind:this={imageElement} draggable="false">
        {/if}
        {#if selection !== null}
          <div
            class="fork-crop-box"
            style="left:{selection.x * 100}%;top:{selection.y * 100}%;width:{selection.w * 100}%;height:{selection.h * 100}%"
          ></div>
        {/if}
      </div>
    {:else}
      <div class="fork-fig-controls">
        <div class="fork-fig-shapes">
          <button class="button is-small" class:is-selected={shape === 'circle'} on:click={() => { shape = 'circle' }}>◔ {t('fork.figure.circle')}</button>
          <button class="button is-small" class:is-selected={shape === 'bar'} on:click={() => { shape = 'bar' }}>▥ {t('fork.figure.bar')}</button>
          <button class="button is-small" class:is-selected={shape === 'grid'} on:click={() => { shape = 'grid' }}>▦ {t('fork.figure.grid')}</button>
        </div>
        {#if shape === 'grid'}
          <label>{t('fork.figure.rows')} <input class="input is-small" type="number" min="1" max="10" bind:value={rows}></label>
          <label>{t('fork.figure.cols')} <input class="input is-small" type="number" min="1" max="10" bind:value={cols}></label>
        {:else}
          <label>{t('fork.figure.parts')} <input class="input is-small" type="number" min="1" max="24" bind:value={parts}></label>
        {/if}
        {#if theme === 'plain'}
          <label>{t('fork.figure.color')} <input type="color" bind:value={color}></label>
        {/if}
      </div>
      <div class="fork-fig-themes" role="radiogroup" aria-label={t('fork.figure.theme')}>
        {#each themesFor(shape) as option}
          <button class="fork-fig-theme" class:is-selected={theme === option} role="radio" aria-checked={theme === option} on:click={() => { theme = option }}>
            <span>{THEME_ICONS[option]}</span>{t('fork.figure.theme.' + option)}
          </button>
        {/each}
      </div>
      <p class="fork-it-hint">{t('fork.figure.hint')} <strong>{filledCount}/{total}</strong></p>
      <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
      <div class="fork-fig-preview" on:click={onPreviewClick}>
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html preview.svg}
      </div>
    {/if}

    <div class="fork-it-footer">
      {#if replace === null}
        <label>
          {t('fork.image.insertIn')}
          <select bind:value={targetIndex}>
            {#each targets as target, i}<option value={i}>{target.label}</option>{/each}
          </select>
        </label>
      {/if}
      {#if mode === 'crop' && selection !== null}
        <button class="button" on:click={() => { selection = null }}>{t('fork.image.cropReset')}</button>
      {/if}
      <button class="button is-success" disabled={busy || (targets.length === 0 && replace === null) || (mode === 'crop' && replace !== null && selection === null)} on:click={insert}>
        {replace !== null ? (mode === 'figure' ? t('fork.figure.apply') : t('fork.image.applyCrop')) : mode === 'crop' ? (selection === null ? t('fork.image.insertWhole') : t('fork.image.insertCropped')) : t('fork.figure.insert')}
      </button>
    </div>
  </div>
</div>

<style>
  .fork-it-backdrop {
    position: fixed;
    inset: 0;
    z-index: 1200;
    background-color: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }

  .fork-it-dialog {
    position: relative;
    width: min(760px, 100%);
    max-height: 100%;
    overflow-y: auto;
    border-top: 4px solid #ffa14a;
    color: #363636;
    background-color: #fff;
  }

  .fork-it-close {
    position: absolute;
    top: 0.5rem;
    right: 0.75rem;
    border: none;
    background: none;
    font-size: 1.6rem;
    line-height: 1;
    cursor: pointer;
    color: #777;
  }

  .fork-it-hint {
    color: #666;
    margin-bottom: 0.6rem;
  }

  .fork-crop-stage {
    position: relative;
    display: inline-block;
    max-width: 100%;
    cursor: crosshair;
    user-select: none;
    touch-action: none;
  }

  .fork-crop-stage img {
    display: block;
    max-width: 100%;
    max-height: 60vh;
  }

  .fork-crop-box {
    position: absolute;
    border: 2px dashed #ffa14a;
    box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.45);
    pointer-events: none;
  }

  .fork-fig-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }

  .fork-fig-controls label {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }

  .fork-fig-controls .input {
    width: 4.5rem;
  }

  .fork-fig-shapes {
    display: inline-flex;
    gap: 0.3rem;
  }

  .fork-fig-shapes .is-selected {
    background-color: #ffa14a;
    border-color: #ffa14a;
    color: #1a1000;
    font-weight: 700;
  }

  .fork-fig-preview {
    text-align: center;
  }

  .fork-fig-preview svg {
    max-width: 100%;
    height: auto;
    max-height: 50vh;
  }

  .fork-fig-preview :global(svg) {
    max-width: 100%;
    height: auto;
    max-height: 46vh;
  }

  .fork-fig-preview :global([data-cell]) {
    cursor: pointer;
  }

  .fork-fig-themes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.6rem 0 0.2rem;
  }

  .fork-fig-theme {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.35rem 0.8rem;
    border: 2px solid #e3e3e3;
    border-radius: 999px;
    background: #fff;
    font-weight: 600;
    cursor: pointer;
  }

  .fork-fig-theme span { font-size: 1.2rem; }

  .fork-fig-theme.is-selected {
    border-color: #ffa14a;
    background-color: #fff3e6;
  }

  .fork-it-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.6rem;
    margin-top: 1rem;
  }

  .fork-it-footer label {
    margin-right: auto;
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
  }
</style>
