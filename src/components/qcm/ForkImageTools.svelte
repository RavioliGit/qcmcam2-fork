<script lang="ts">
  // [fork Primaria] Herramientas de imagen del editor:
  //  - «crop»: recortar una imagen antes de insertarla;
  //  - «figure»: crear figuras de fracciones (círculo, barra, cuadrícula) haciendo
  //    clic en las partes que se quieren colorear.
  // El resultado es una imagen PNG normal (compatible con la web oficial) que se
  // inserta en el enunciado o en una respuesta. Todo ocurre en el navegador.
  import { createEventDispatcher, onMount } from 'svelte'
  import { pasteImageInto } from '../../lib/ts/services/forkImages'
  import { t } from '../../lib/ts/services/i18n'

  export let mode: 'crop' | 'figure'
  export let file: File | null = null
  export let targets: Array<{ label: string, element: HTMLElement }> = []
  export let targetIndex = 0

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

  // ---------- Figuras ----------
  type Shape = 'circle' | 'bar' | 'grid'
  let shape: Shape = 'circle'
  let parts = 4
  let rows = 2
  let cols = 4
  let color = '#5593dd'
  let filled: boolean[] = []

  $: total = shape === 'grid' ? clampInt(rows, 1, 10) * clampInt(cols, 1, 10) : clampInt(parts, 1, 24)
  $: if (filled.length !== total) filled = Array.from({ length: total }, (_, i) => i < Math.floor(total / 2))
  $: filledCount = filled.filter(Boolean).length

  function clampInt (value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Math.round(Number(value) || min)))
  }

  function toggle (index: number): void {
    filled[index] = !filled[index]
    filled = filled
  }

  const STROKE = '#c4c4bc'
  const EMPTY = '#ffffff'

  function sectorPath (index: number, count: number, r: number, c: number): string {
    if (count === 1) return `M ${c - r} ${c} A ${r} ${r} 0 1 1 ${c + r} ${c} A ${r} ${r} 0 1 1 ${c - r} ${c} Z`
    const a0 = (index / count) * 2 * Math.PI - Math.PI / 2
    const a1 = ((index + 1) / count) * 2 * Math.PI - Math.PI / 2
    const x0 = c + r * Math.cos(a0)
    const y0 = c + r * Math.sin(a0)
    const x1 = c + r * Math.cos(a1)
    const y1 = c + r * Math.sin(a1)
    const large = a1 - a0 > Math.PI ? 1 : 0
    return `M ${c} ${c} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`
  }

  // geometría común a la vista previa y a la imagen final
  $: figure = buildFigure(shape, total, clampInt(rows, 1, 10), clampInt(cols, 1, 10))
  function buildFigure (s: Shape, count: number, r: number, c: number): { width: number, height: number, cells: Array<{ d?: string, x?: number, y?: number, w?: number, h?: number }> } {
    if (s === 'circle') {
      return { width: 400, height: 400, cells: Array.from({ length: count }, (_, i) => ({ d: sectorPath(i, count, 190, 200) })) }
    }
    const rowsCount = s === 'grid' ? r : 1
    const colsCount = s === 'grid' ? c : count
    const width = 480
    const height = s === 'grid' ? Math.round(width * rowsCount / colsCount * 1.0) : 400
    const cellW = (width - 8) / colsCount
    const cellH = (height - 8) / rowsCount
    const cells = []
    for (let row = 0; row < rowsCount; row++) {
      for (let col = 0; col < colsCount; col++) cells.push({ x: 4 + col * cellW, y: 4 + row * cellH, w: cellW, h: cellH })
    }
    return { width, height: Math.max(height, 120), cells }
  }

  function svgMarkup (): string {
    const cells = figure.cells.map((cell, i) => {
      const fill = filled[i] ? color : EMPTY
      return cell.d !== undefined
        ? `<path d="${cell.d}" fill="${fill}" stroke="${STROKE}" stroke-width="6" stroke-linejoin="round"/>`
        : `<rect x="${cell.x}" y="${cell.y}" width="${cell.w}" height="${cell.h}" fill="${fill}" stroke="${STROKE}" stroke-width="6"/>`
    }).join('')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${figure.width}" height="${figure.height}" viewBox="0 0 ${figure.width} ${figure.height}">${cells}</svg>`
  }

  async function figureToFile (): Promise<File | null> {
    const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgMarkup())
    const image = new Image()
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url })
    const canvas = document.createElement('canvas')
    canvas.width = figure.width
    canvas.height = figure.height
    canvas.getContext('2d')?.drawImage(image, 0, 0)
    const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, 'image/png') })
    return blob === null ? null : new File([blob], 'fraccion.png', { type: 'image/png' })
  }

  async function insert (): Promise<void> {
    if (busy) return
    busy = true
    try {
      const result = mode === 'crop' ? await cropToFile() : await figureToFile()
      const target = targets[targetIndex]?.element
      if (result !== null && target !== undefined) void pasteImageInto(target, result)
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
        <label>{t('fork.figure.color')} <input type="color" bind:value={color}></label>
      </div>
      <p class="fork-it-hint">{t('fork.figure.hint')} <strong>{filledCount}/{total}</strong></p>
      <div class="fork-fig-preview">
        <svg viewBox="0 0 {figure.width} {figure.height}" width={figure.width} height={figure.height}>
          {#each figure.cells as cell, i}
            {#if cell.d !== undefined}
              <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
              <path d={cell.d} fill={filled[i] ? color : EMPTY} stroke={STROKE} stroke-width="6" stroke-linejoin="round" on:click={() => { toggle(i) }} />
            {:else}
              <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
              <rect x={cell.x} y={cell.y} width={cell.w} height={cell.h} fill={filled[i] ? color : EMPTY} stroke={STROKE} stroke-width="6" on:click={() => { toggle(i) }} />
            {/if}
          {/each}
        </svg>
      </div>
    {/if}

    <div class="fork-it-footer">
      <label>
        {t('fork.image.insertIn')}
        <select bind:value={targetIndex}>
          {#each targets as target, i}<option value={i}>{target.label}</option>{/each}
        </select>
      </label>
      {#if mode === 'crop' && selection !== null}
        <button class="button" on:click={() => { selection = null }}>{t('fork.image.cropReset')}</button>
      {/if}
      <button class="button is-success" disabled={busy || targets.length === 0} on:click={insert}>
        {mode === 'crop' ? (selection === null ? t('fork.image.insertWhole') : t('fork.image.insertCropped')) : t('fork.figure.insert')}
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

  .fork-fig-preview :is(path, rect) {
    cursor: pointer;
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
