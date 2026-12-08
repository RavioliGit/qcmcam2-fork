// [fork Primaria] Imágenes «libres» en el editor: al seleccionar una imagen salen
// asas para moverla, estirarla (ancho y alto por separado), escalarla y girarla.
// Se guarda en el propio <img> como atributo `data-fork-free="x y ancho alto giro"`
// (en em, para que en la presentación conserve la proporción con el texto) y unas
// variables CSS en `style`; el dibujo lo hace styles/fork-images.css. La web oficial
// ignora el atributo y muestra la imagen normal.
// También añade a la barra de imagen de CKEditor los botones «Recortar» y «Restablecer».
import { t } from './i18n'

type AnyEditor = any // eslint-disable-line @typescript-eslint/no-explicit-any
type AnyNode = any // eslint-disable-line @typescript-eslint/no-explicit-any

export const FREE_ATTR = 'data-fork-free'
const MODEL_ATTR = 'forkFree'
const IMAGE_NAMES = ['imageBlock', 'imageInline']

export interface FreeBox { x: number, y: number, w: number, h: number, r: number }

const round = (n: number, d = 2): number => Math.round(n * 10 ** d) / 10 ** d

export function parseFree (value: unknown): FreeBox | null {
  if (typeof value !== 'string') return null
  const n = value.trim().split(/\s+/).map(Number)
  if (n.length !== 5 || n.some(v => !isFinite(v)) || n[2] <= 0 || n[3] <= 0) return null
  return { x: n[0], y: n[1], w: n[2], h: n[3], r: n[4] }
}

export function formatFree (f: FreeBox): string {
  return [round(f.x), round(f.y), round(Math.max(0.5, f.w)), round(Math.max(0.5, f.h)), round(((f.r % 360) + 360) % 360, 1)].join(' ')
}

export function freeStyles (f: FreeBox): Record<string, string> {
  return {
    '--fork-x': String(round(f.x)) + 'em',
    '--fork-y': String(round(f.y)) + 'em',
    '--fork-w': String(round(Math.max(0.5, f.w))) + 'em',
    '--fork-h': String(round(Math.max(0.5, f.h))) + 'em',
    '--fork-r': String(round(f.r, 1)) + 'deg'
  }
}

function applyToDom (img: HTMLElement, f: FreeBox): void {
  img.setAttribute(FREE_ATTR, formatFree(f))
  for (const [k, v] of Object.entries(freeStyles(f))) img.style.setProperty(k, v)
}

const isImage = (el: AnyNode): boolean => el !== null && el !== undefined && IMAGE_NAMES.includes(el.name)

function viewImg (viewElement: AnyNode): AnyNode {
  if (viewElement === null || viewElement === undefined) return null
  if (viewElement.is('element', 'img')) return viewElement
  for (const child of viewElement.getChildren()) {
    if (child.is('element', 'img')) return child
    if (child.is('element', 'picture')) for (const sub of child.getChildren()) if (sub.is('element', 'img')) return sub
  }
  return null
}

// «Recortar» lo implementa el editor (QCMEdition), que abre su diálogo
let cropHandler: ((editor: AnyEditor) => void) | null = null
export function setForkImageCropHandler (handler: ((editor: AnyEditor) => void) | null): void { cropHandler = handler }

const ICON_CROP = '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M5.5 1.5v13h13" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M1.5 5.5h13v13" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'
const ICON_RESET = '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M4.6 7A6.2 6.2 0 1 1 3.8 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M2.5 2.8v5.4h5.4z"/></svg>'

export const FORK_IMAGE_TOOLBAR = ['forkImageCrop', 'forkImageReset', '|']

/** Plugin de CKEditor (se pasa en `extraPlugins`). */
export function ForkImagePlugin (editor: AnyEditor): void {
  const schema = editor.model.schema
  // las imágenes se registran después que este plugin: una comprobación propia en
  // lugar de schema.extend (que se saltaba y hacía perder el atributo al recargar)
  schema.addAttributeCheck((context: AnyNode, attributeName: string) => {
    if (attributeName === MODEL_ATTR && IMAGE_NAMES.includes(context.last?.name)) return true
    return undefined
  })

  editor.conversion.for('upcast').attributeToAttribute({
    view: { name: 'img', key: FREE_ATTR },
    model: { key: MODEL_ATTR, value: (viewImage: AnyNode) => { const f = parseFree(viewImage.getAttribute(FREE_ATTR)); return f === null ? null : formatFree(f) } }
  })
  editor.conversion.for('downcast').add((dispatcher: AnyNode) => {
    dispatcher.on('attribute:' + MODEL_ATTR, (evt: AnyNode, data: AnyNode, api: AnyNode) => {
      if (!isImage(data.item) || !api.consumable.consume(data.item, evt.name)) return
      const writer = api.writer
      const element = api.mapper.toViewElement(data.item)
      const img = viewImg(element)
      if (img === null) return
      const f = parseFree(data.attributeNewValue)
      const keys = Object.keys(freeStyles({ x: 0, y: 0, w: 1, h: 1, r: 0 }))
      if (f === null) {
        writer.removeAttribute(FREE_ATTR, img)
        for (const k of keys) writer.removeStyle(k, img)
        if (element !== img) writer.removeClass('fork-free', element)
      } else {
        writer.setAttribute(FREE_ATTR, formatFree(f), img)
        writer.setStyle(freeStyles(f), img)
        if (element !== img) writer.addClass('fork-free', element)
      }
    })
  })

  const factory = editor.ui.componentFactory
  const button = (name: string, label: string, icon: string, run: () => void): void => {
    factory.add(name, (locale: AnyNode) => {
      const ButtonView = factory.create('imageTextAlternative').constructor
      const view = new ButtonView(locale)
      view.set({ label, icon, tooltip: true, class: 'fork-ck-image-button' })
      view.on('execute', run)
      return view
    })
  }
  button('forkImageCrop', t('fork.ck.crop'), ICON_CROP, () => { cropHandler?.(editor) })
  button('forkImageReset', t('fork.image.reset'), ICON_RESET, () => {
    const element = editor.model.document.selection.getSelectedElement()
    if (!isImage(element)) return
    editor.model.change((writer: AnyNode) => {
      writer.removeAttribute(MODEL_ATTR, element)
      writer.removeAttribute('resizedWidth', element)
      writer.removeAttribute('resizedHeight', element)
    })
  })

  const refresh = (): void => { overlay.update(editor) }
  editor.model.document.selection.on('change:range', refresh)
  editor.model.document.on('change:data', refresh)
  editor.ui.focusTracker.on('change:isFocused', refresh)
  editor.ui.on('update', refresh)
  editor.on('destroy', () => { overlay.forget(editor) })
}

/** Elemento <img> del DOM de edición para la imagen del modelo. */
function domImgOf (editor: AnyEditor, modelElement: AnyNode): HTMLImageElement | null {
  const img = viewImg(editor.editing.mapper.toViewElement(modelElement))
  if (img === null) return null
  const dom = editor.editing.view.domConverter.mapViewToDom(img)
  return dom instanceof HTMLImageElement ? dom : null
}

type Handle = 'move' | 'rotate' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const DIRS: Record<string, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1] }

class Overlay {
  private box: HTMLDivElement | null = null
  private editor: AnyEditor = null
  private model: AnyNode = null
  private img: HTMLImageElement | null = null
  private dragging = false
  private listening = false
  private frame = 0
  private pending: AnyEditor = null

  forget (editor: AnyEditor): void {
    if (this.editor === editor) this.hide()
  }

  update (editor: AnyEditor): void {
    if (this.dragging) return
    const element = editor.model.document.selection.getSelectedElement()
    const focused: boolean = editor.ui.focusTracker.isFocused
    if (!focused || !isImage(element)) {
      if (this.editor === editor || this.pending === editor) {
        cancelAnimationFrame(this.frame)
        this.pending = null
        this.hide()
      }
      return
    }
    // se espera a que la vista esté pintada (y se vuelve a comprobar: el foco
    // puede haberse ido entretanto)
    cancelAnimationFrame(this.frame)
    this.pending = editor
    this.frame = requestAnimationFrame(() => {
      this.pending = null
      const now = editor.model.document.selection.getSelectedElement()
      if (!(editor.ui.focusTracker.isFocused as boolean) || now !== element) { if (this.editor === editor) this.hide(); return }
      const img = domImgOf(editor, element)
      if (img === null) { this.hide(); return }
      this.editor = editor
      this.model = element
      this.img = img
      this.ensureBox()
      this.place()
    })
  }

  private hide (): void {
    this.box?.classList.remove('is-active')
    this.editor = null
    this.model = null
    this.img = null
  }

  private ensureBox (): void {
    if (this.box === null) {
      const box = document.createElement('div')
      box.className = 'fork-free-box'
      box.title = t('fork.image.move')
      box.addEventListener('mousedown', e => { e.preventDefault() })
      // arrastrar la propia imagen la mueve
      box.addEventListener('pointerdown', e => { if (e.target === box) this.start(e, 'move') })
      const add = (handle: Handle, title: string): void => {
        const h = document.createElement('div')
        h.className = 'fork-free-handle is-' + handle
        h.dataset.handle = handle
        h.title = title
        if (handle === 'rotate') h.innerHTML = '<i class="ri-refresh-line"></i>'
        h.addEventListener('pointerdown', e => { this.start(e, handle) })
        box.appendChild(h)
      }
      add('rotate', t('fork.image.rotate'))
      for (const d of Object.keys(DIRS)) add(d as Handle, d.length === 2 ? t('fork.image.scale') : t('fork.image.stretch'))
      document.body.appendChild(box)
      this.box = box
    }
    if (!this.listening) {
      this.listening = true
      window.addEventListener('scroll', () => { this.place() }, { passive: true, capture: true })
      window.addEventListener('resize', () => { this.place() })
    }
  }

  private current (img: HTMLImageElement): FreeBox {
    const fs = parseFloat(getComputedStyle(img).fontSize) || 16
    return parseFree(img.getAttribute(FREE_ATTR)) ?? { x: 0, y: 0, w: img.offsetWidth / fs, h: img.offsetHeight / fs, r: 0 }
  }

  private place (): void {
    const box = this.box
    const img = this.img
    if (box === null || img === null) return
    if (!img.isConnected) { this.hide(); return }
    const rect = img.getBoundingClientRect()
    const w = img.offsetWidth
    const h = img.offsetHeight
    const f = parseFree(img.getAttribute(FREE_ATTR))
    box.style.width = String(w) + 'px'
    box.style.height = String(h) + 'px'
    box.style.left = String(rect.left + rect.width / 2 - w / 2) + 'px'
    box.style.top = String(rect.top + rect.height / 2 - h / 2) + 'px'
    box.style.transform = 'rotate(' + String(f?.r ?? 0) + 'deg)'
    box.classList.add('is-active')
  }

  private start (event: PointerEvent, handle: Handle): void {
    const img = this.img
    const editor = this.editor
    const model = this.model
    if (img === null || editor === null || model === null) return
    event.preventDefault()
    event.stopPropagation()
    const target = event.currentTarget as HTMLElement
    target.setPointerCapture(event.pointerId)
    this.dragging = true
    const fs = parseFloat(getComputedStyle(img).fontSize) || 16
    const wasFree = img.hasAttribute(FREE_ATTR)
    const rb = img.getBoundingClientRect()
    let start = this.current(img)
    applyToDom(img, start)
    if (!wasFree) {
      // al soltarse del texto la imagen no debe saltar: se queda donde estaba
      const ra = img.getBoundingClientRect()
      start = { ...start, x: start.x + (rb.left + rb.width / 2 - ra.left - ra.width / 2) / fs, y: start.y + (rb.top + rb.height / 2 - ra.top - ra.height / 2) / fs }
      applyToDom(img, start)
    }
    let moved = false
    const r0 = img.getBoundingClientRect()
    const c0 = { x: r0.left + r0.width / 2, y: r0.top + r0.height / 2 }
    const p0 = { x: event.clientX, y: event.clientY }
    const rad = (start.r * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    let f = { ...start }

    const move = (e: PointerEvent): void => {
      const dx = e.clientX - p0.x
      const dy = e.clientY - p0.y
      if (!moved && Math.hypot(dx, dy) < 3) return
      moved = true
      if (handle === 'move') {
        f = { ...start, x: start.x + dx / fs, y: start.y + dy / fs }
        applyToDom(img, f)
      } else if (handle === 'rotate') {
        let angle = (Math.atan2(e.clientY - c0.y, e.clientX - c0.x) * 180) / Math.PI - 90
        const step = e.shiftKey ? 15 : 90
        const snapped = Math.round(angle / step) * step
        if (e.shiftKey || Math.abs(angle - snapped) < 4) angle = snapped
        f = { ...start, r: angle }
        applyToDom(img, f)
      } else {
        const [sx, sy] = DIRS[handle]
        // desplazamiento en los ejes de la imagen (girada)
        const lx = dx * cos + dy * sin
        const ly = -dx * sin + dy * cos
        const w0 = start.w * fs
        const h0 = start.h * fs
        let w = w0 + sx * lx
        let h = h0 + sy * ly
        if (sx !== 0 && sy !== 0 && !e.shiftKey) {
          // esquinas: misma proporción (con Mayús, libre)
          const k = Math.max(0.05, (w * w0 + h * h0) / (w0 * w0 + h0 * h0))
          w = w0 * k
          h = h0 * k
        }
        w = Math.max(12, w)
        h = Math.max(12, h)
        if (sx === 0) w = w0
        if (sy === 0) h = h0
        // el lado contrario se queda quieto: el centro se mueve la mitad del cambio
        const ox = (sx * (w - w0)) / 2
        const oy = (sy * (h - h0)) / 2
        const want = { x: c0.x + ox * cos - oy * sin, y: c0.y + ox * sin + oy * cos }
        f = { ...start, w: w / fs, h: h / fs }
        applyToDom(img, f)
        const r = img.getBoundingClientRect()
        f = { ...f, x: f.x + (want.x - (r.left + r.width / 2)) / fs, y: f.y + (want.y - (r.top + r.height / 2)) / fs }
        applyToDom(img, f)
      }
      this.place()
    }
    const end = (): void => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', end)
      target.removeEventListener('pointercancel', end)
      this.dragging = false
      if (!moved) {
        // simple clic: todo queda como estaba
        if (!wasFree) {
          img.removeAttribute(FREE_ATTR)
          for (const k of Object.keys(freeStyles(f))) img.style.removeProperty(k)
        }
        this.update(editor)
        return
      }
      const value = formatFree(f)
      editor.model.change((writer: AnyNode) => {
        writer.setAttribute(MODEL_ATTR, value, model)
        writer.removeAttribute('resizedWidth', model)
        writer.removeAttribute('resizedHeight', model)
      })
      this.update(editor)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', end)
    target.addEventListener('pointercancel', end)
  }
}

const overlay = new Overlay()

// Una imagen que sobresale por un lado no debe desplazar el editor de lado (con
// la barra oculta, el navegador lo hacía al centrar algo y la diapositiva se
// veía corrida respecto a la presentación).
if (typeof window !== 'undefined') {
  window.addEventListener('scroll', (event) => {
    const el = event.target
    if (el instanceof HTMLElement && el.scrollLeft !== 0 && el.closest('#questions-list') !== null && el.querySelector('img[' + FREE_ATTR + ']') !== null) el.scrollLeft = 0
  }, { capture: true, passive: true })
}
