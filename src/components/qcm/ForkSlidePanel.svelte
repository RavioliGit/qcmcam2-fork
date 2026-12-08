<script lang="ts">
  // [fork Primaria] Panel lateral de diapositivas (como en PowerPoint): miniaturas
  // reales de todas las preguntas para saltar de una a otra y reordenarlas.
  //   · clic → ir a la pregunta (y elegir solo esa)
  //   · Ctrl+clic → añadir/quitar de la selección · Mayús+clic → rango
  //   · arrastrar → mover la pregunta, o todas las seleccionadas juntas
  // El arrastre es con eventos de puntero (no HTML5 drag & drop) para poder
  // desplazar la lista suavemente al acercarse a los bordes.
  import { createEventDispatcher, onDestroy, tick } from 'svelte'
  import type Question from '../../lib/ts/models/question'
  import { config } from '../../lib/ts/services/store'
  import { renderSlideThumb, watchThumb } from '../../lib/ts/services/forkThumbs'
  import { t } from '../../lib/ts/services/i18n'

  export let questions: Question[] = []
  export let active = -1
  export let colored = false
  export let selected: number[] = []
  export let version = 0
  export let open = true

  const dispatch = createEventDispatcher<{ goto: number, move: { indices: number[], to: number } }>()

  let list: HTMLDivElement
  let anchor = -1
  let dropAt: number | null = null
  let dragging = false
  let ghostX = 0
  let ghostY = 0
  let pointerY = 0
  let scrollFrame = 0
  let start: { x: number, y: number, index: number } | null = null

  function thumb (node: HTMLElement, params: { q: Question, v: number, c: boolean, cfg: unknown }): { update: (p: typeof params) => void, destroy: () => void } {
    let last = params
    let lastKey = signature(params.q)
    renderSlideThumb(node, params.q, $config, params.c)
    const stop = watchThumb(node)
    return {
      update (p) {
        // solo se redibuja si cambia la pregunta, su contenido (version) o el tema
        const key = signature(p.q)
        if (p.q === last.q && key === lastKey && p.c === last.c && p.cfg === last.cfg) return
        last = p
        lastKey = key
        renderSlideThumb(node, p.q, $config, p.c)
      },
      destroy: stop
    }
  }

  /** Huella del contenido visible: la miniatura solo se redibuja si cambia. */
  function signature (q: Question): string {
    return [q.content, q.displayMode, q.type, q.textSize, ...q.answers.map(a => a.content + (a.isCorrect ? '1' : '0'))].join('')
  }

  // la pregunta activa siempre visible en el panel
  $: if (open && active >= 0 && list !== undefined && !dragging) void revealActive(active)
  async function revealActive (index: number): Promise<void> {
    await tick()
    const item = list?.querySelector<HTMLElement>(`[data-slide="${index}"]`)
    if (item === null || item === undefined) return
    const box = list.getBoundingClientRect()
    const r = item.getBoundingClientRect()
    if (r.top < box.top || r.bottom > box.bottom) item.scrollIntoView({ block: 'nearest' })
  }

  function onPointerDown (event: PointerEvent, index: number): void {
    if (event.button !== 0) return
    start = { x: event.clientX, y: event.clientY, index }
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp, { once: true })
  }

  function onPointerMove (event: PointerEvent): void {
    if (start === null) return
    if (!dragging) {
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return
      dragging = true
      if (!selected.includes(start.index)) { selected = [start.index]; anchor = start.index }
      scrollFrame = requestAnimationFrame(autoScroll)
    }
    event.preventDefault()
    ghostX = event.clientX
    ghostY = event.clientY
    pointerY = event.clientY
    updateDrop()
  }

  /** Hueco de inserción según la altura del puntero respecto al centro de cada miniatura. */
  function updateDrop (): void {
    const items = Array.from(list.querySelectorAll<HTMLElement>('[data-slide]'))
    let at = items.length
    for (const item of items) {
      const r = item.getBoundingClientRect()
      if (pointerY < r.top + r.height / 2) { at = Number(item.dataset.slide); break }
    }
    dropAt = at
  }

  /** Desplaza la lista al acercarse al borde; más rápido cuanto más cerca. */
  function autoScroll (): void {
    if (!dragging) return
    const box = list.getBoundingClientRect()
    const zone = Math.min(90, box.height / 4)
    let speed = 0
    if (pointerY < box.top + zone) speed = -Math.ceil(((box.top + zone - pointerY) / zone) * 18)
    else if (pointerY > box.bottom - zone) speed = Math.ceil(((pointerY - (box.bottom - zone)) / zone) * 18)
    if (speed !== 0) {
      list.scrollTop += speed
      updateDrop()
    }
    scrollFrame = requestAnimationFrame(autoScroll)
  }

  function onPointerUp (event: PointerEvent): void {
    window.removeEventListener('pointermove', onPointerMove)
    cancelAnimationFrame(scrollFrame)
    const wasDragging = dragging
    const begin = start
    dragging = false
    start = null
    if (wasDragging) {
      const to = dropAt
      dropAt = null
      if (to === null) return
      const indices = [...selected].sort((a, b) => a - b)
      // soltar dentro del propio bloque seleccionado no cambia nada
      const unchanged = indices.every((value, k) => value === indices[0] + k) && to >= indices[0] && to <= indices[indices.length - 1] + 1
      if (!unchanged) dispatch('move', { indices, to })
      return
    }
    if (begin === null) return
    select(begin.index, event)
  }

  function select (index: number, event: MouseEvent | KeyboardEvent): void {
    if (event.shiftKey && anchor >= 0) {
      const [a, b] = [Math.min(anchor, index), Math.max(anchor, index)]
      selected = Array.from({ length: b - a + 1 }, (_, k) => a + k)
    } else if (event.ctrlKey || event.metaKey) {
      selected = selected.includes(index) ? selected.filter(i => i !== index) : [...selected, index]
      anchor = index
    } else {
      selected = [index]
      anchor = index
    }
    dispatch('goto', index)
  }

  function onKeydown (event: KeyboardEvent, index: number): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      select(index, event)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = Math.max(0, Math.min(questions.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
      list.querySelector<HTMLElement>(`[data-slide="${next}"]`)?.focus()
      select(next, event)
    }
  }

  onDestroy(() => {
    window.removeEventListener('pointermove', onPointerMove)
    cancelAnimationFrame(scrollFrame)
  })
</script>

<aside class="fork-slides" class:is-open={open} class:is-dragging={dragging}>
  <button class="fork-slides-toggle" title={open ? t('fork.slidePanel.hide') : t('fork.slidePanel.show')} on:click={() => { open = !open }}>
    <i class={open ? 'ri-arrow-right-s-line' : 'ri-arrow-left-s-line'}></i>
    {#if !open}<span>{t('fork.slidePanel.title')}</span>{/if}
  </button>
  {#if open}
    <header class="fork-slides-head">
      <b>{t('fork.slidePanel.title')}</b>
      <span>{questions.length}</span>
    </header>
    {#if selected.length > 1}
      <p class="fork-slides-sel">{t('fork.slidePanel.selected', { n: selected.length })}</p>
    {/if}
    <div class="fork-slides-list" bind:this={list}>
      {#each questions as question, index (question.id)}
        {#if dropAt === index}<div class="fork-slides-drop"></div>{/if}
        <div
          class="fork-slides-item"
          class:is-active={index === active}
          class:is-selected={selected.includes(index)}
          class:is-moving={dragging && selected.includes(index)}
          data-slide={index}
          role="button"
          tabindex="0"
          on:pointerdown={(e) => { onPointerDown(e, index) }}
          on:keydown={(e) => { onKeydown(e, index) }}
        >
          <span class="fork-slides-num">{index + 1}</span>
          <div class="fork-slides-thumb" use:thumb={{ q: question, v: version, c: colored, cfg: $config }}></div>
        </div>
      {/each}
      {#if dropAt === questions.length}<div class="fork-slides-drop"></div>{/if}
    </div>
    <p class="fork-slides-hint">{t('fork.slidePanel.hint')}</p>
  {/if}
</aside>
{#if dragging}
  <div class="fork-slides-ghost" style="left: {ghostX + 12}px; top: {ghostY + 8}px">
    <i class="ri-drag-move-2-line"></i> {selected.length > 1 ? t('fork.slidePanel.moving', { n: selected.length }) : t('fork.slidePanel.movingOne', { n: (selected[0] ?? 0) + 1 })}
  </div>
{/if}

<style>
  .fork-slides {
    position: sticky;
    top: 0;
    align-self: flex-start;
    flex-shrink: 0;
    width: 2.6rem;
    height: calc(100vh - 2.6rem);
    display: flex;
    flex-direction: column;
    border-left: 1px solid rgba(127, 127, 127, 0.2);
    background-color: rgba(127, 127, 127, 0.05);
    transition: width 0.18s;
    user-select: none;
  }

  .fork-slides.is-open { width: 230px; }

  .fork-slides-toggle {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    margin: 0.4rem;
    padding: 0.3rem;
    border: none;
    border-radius: 0.6rem;
    background-color: rgba(127, 127, 127, 0.12);
    color: inherit;
    cursor: pointer;
    font-size: 1.1rem;
  }

  .fork-slides:not(.is-open) .fork-slides-toggle {
    writing-mode: vertical-rl;
    padding: 0.6rem 0.25rem;
    font-size: 0.95rem;
    font-weight: 700;
  }

  .fork-slides.is-open .fork-slides-toggle { position: absolute; top: 0.2rem; right: 0.2rem; margin: 0; }

  .fork-slides-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.7rem 0.8rem 0.4rem;
  }

  .fork-slides-head span {
    font-size: 0.75rem;
    font-weight: 700;
    padding: 0 0.5rem;
    border-radius: 999px;
    background-color: rgba(127, 127, 127, 0.18);
  }

  .fork-slides-sel {
    margin: 0 0.8rem 0.3rem;
    font-size: 0.8rem;
    font-weight: 700;
    color: #e07d1f;
  }

  .fork-slides-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0.3rem 0.6rem 1rem 0.4rem;
  }

  .fork-slides-item {
    display: flex;
    align-items: flex-start;
    gap: 0.35rem;
    margin-bottom: 0.55rem;
    padding: 0.2rem;
    border-radius: 0.7rem;
    cursor: pointer;
    touch-action: none;
  }

  .fork-slides-item:focus-visible { outline: 3px solid rgba(255, 161, 74, 0.6); }

  .fork-slides-num {
    width: 1.5rem;
    flex-shrink: 0;
    text-align: right;
    font-size: 0.8rem;
    font-weight: 700;
    opacity: 0.7;
    padding-top: 0.15rem;
  }

  .fork-slides-thumb {
    flex: 1;
    min-width: 0;
    border: 2px solid rgba(127, 127, 127, 0.25);
    border-radius: 0.6rem;
    overflow: hidden;
    transition: border-color 0.12s, box-shadow 0.12s;
  }

  .fork-slides-item:hover .fork-slides-thumb { border-color: rgba(255, 161, 74, 0.6); }
  .fork-slides-item.is-selected .fork-slides-thumb { border-color: #ffa14a; box-shadow: 0 0 0 2px rgba(255, 161, 74, 0.35); }
  .fork-slides-item.is-active .fork-slides-thumb { border-color: #ffa14a; box-shadow: 0 0 0 3px #ffa14a; }
  .fork-slides-item.is-active .fork-slides-num { color: #e07d1f; opacity: 1; }
  .fork-slides-item.is-moving { opacity: 0.35; }

  .fork-slides-drop {
    height: 4px;
    margin: -0.3rem 0 0.25rem 1.9rem;
    border-radius: 4px;
    background-color: #ffa14a;
    box-shadow: 0 0 6px rgba(255, 161, 74, 0.8);
  }

  .fork-slides-hint {
    margin: 0;
    padding: 0.4rem 0.7rem 0.6rem;
    font-size: 0.72rem;
    opacity: 0.65;
    border-top: 1px solid rgba(127, 127, 127, 0.15);
  }

  .fork-slides-ghost {
    position: fixed;
    z-index: 300;
    pointer-events: none;
    padding: 0.3rem 0.7rem;
    border-radius: 999px;
    background-color: #ffa14a;
    color: #1a1000;
    font-weight: 700;
    font-size: 0.85rem;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
  }
</style>
