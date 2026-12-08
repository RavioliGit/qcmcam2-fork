// [fork Primaria] Tamaño de las fórmulas y del texto en el editor clásico.
//
// - Texto: se añade a la barra de CKEditor el selector de tamaño (el plugin
//   FontSize ya venía en el build pero no estaba en la barra). Cada tamaño se
//   guarda con la clase estándar de CKEditor (text-big…) y un estilo en «em», para
//   que la web oficial lo muestre igual y su editor lo conserve.
// - Fórmulas: el tamaño se escribe dentro de la propia fórmula con los comandos
//   de KaTeX (\small, \Large, \huge). Así viaja con la fórmula a cualquier formato
//   (QCMCam v2, Markdown…) y la web oficial la dibuja con el mismo tamaño.
import { ForkImagePlugin, FORK_IMAGE_TOOLBAR } from './forkImageFree'
import { t } from './i18n'

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyEditor = any

export type MathSize = 'small' | 'normal' | 'large' | 'huge'

const SIZE_COMMANDS: Record<MathSize, string> = {
  small: '\\small ',
  normal: '',
  large: '\\Large ',
  huge: '\\huge '
}

const SIZE_PREFIX = /^\s*\\(tiny|scriptsize|footnotesize|small|normalsize|large|Large|LARGE|huge|Huge)(?![a-zA-Z])\s*/

export function stripMathSize (equation: string): string {
  return equation.replace(SIZE_PREFIX, '')
}

export function mathSizeOf (equation: string): MathSize {
  const match = SIZE_PREFIX.exec(equation)
  if (match === null) return 'normal'
  const command = match[1]
  if (['tiny', 'scriptsize', 'footnotesize', 'small'].includes(command)) return 'small'
  if (['huge', 'Huge'].includes(command)) return 'huge'
  if (['large', 'Large', 'LARGE'].includes(command)) return 'large'
  return 'normal'
}

export function withMathSize (equation: string, size: MathSize): string {
  return SIZE_COMMANDS[size] + stripMathSize(equation)
}

/** Configuración común de los editores de pregunta y respuesta. */
export function forkEditorConfig (editorClass: AnyEditor): Record<string, unknown> {
  const defaults: string[] = editorClass?.defaultConfig?.toolbar?.items ?? []
  // [fork] barra más sencilla: solo lo que se usa en un cuestionario de clase
  const wanted = ['undo', 'redo', '|', 'bold', 'italic', 'fontSize', 'fontColor', 'fontBackgroundColor', '|', 'alignment', 'bulletedList', 'numberedList', '|', 'math', 'insertTable', 'link', 'heading']
  const available = new Set([...defaults, 'fontSize', '|'])
  const items = wanted.filter(item => available.has(item))
  const option = (model: string, em: string, title: string): Record<string, unknown> => ({
    model,
    title,
    view: { name: 'span', classes: 'text-' + model, styles: { 'font-size': em } },
    upcastAlso: [{ name: 'span', classes: 'text-' + model }]
  })
  const imageDefaults: unknown[] = editorClass?.defaultConfig?.image?.toolbar ?? []
  return {
    toolbar: { items, shouldNotGroupWhenFull: false },
    // [fork] imágenes libres (mover, estirar, girar) y botones propios en la barra de imagen
    extraPlugins: [ForkImagePlugin],
    image: { toolbar: [...FORK_IMAGE_TOOLBAR, ...imageDefaults] },
    fontSize: {
      options: [
        option('tiny', '0.7em', t('fork.font.tiny')),
        option('small', '0.85em', t('fork.font.small')),
        'default',
        option('big', '1.4em', t('fork.font.big')),
        option('huge', '1.8em', t('fork.font.huge'))
      ]
    }
  }
}

function selectedMath (editor: AnyEditor): AnyEditor | null {
  const element = editor?.model?.document?.selection?.getSelectedElement?.()
  if (element === null || element === undefined) return null
  return typeof element.name === 'string' && element.name.startsWith('mathtex') ? element : null
}

/**
 * Muestra una mini barra de tamaño al seleccionar una fórmula dentro de `root`.
 * Devuelve la función que la desinstala.
 */
export function installMathSizer (root: HTMLElement): () => void {
  const bar = document.createElement('div')
  bar.className = 'fork-math-sizer'
  bar.setAttribute('role', 'toolbar')
  bar.setAttribute('aria-label', t('fork.math.size'))
  const label = document.createElement('span')
  label.textContent = t('fork.math.size') + ':'
  bar.appendChild(label)
  const sizes: MathSize[] = ['small', 'normal', 'large', 'huge']
  const buttons = new Map<MathSize, HTMLButtonElement>()
  let currentEditor: AnyEditor = null
  for (const size of sizes) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'fork-math-size-' + size
    button.textContent = t('fork.math.size.' + size)
    // mousedown sin foco: el editor no pierde el foco (se guarda al salir, como siempre)
    button.addEventListener('mousedown', event => { event.preventDefault() })
    button.addEventListener('click', () => {
      const element = selectedMath(currentEditor)
      if (element === null) return
      const equation = String(element.getAttribute('equation') ?? '')
      // on remplace l'élément (au lieu de setAttribute) : le widget KaTeX n'est
      // rendu qu'à sa création, sinon le changement n'apparaît qu'au rechargement
      currentEditor.model.change((writer: AnyEditor) => {
        const attributes: Record<string, unknown> = Object.fromEntries(element.getAttributes())
        attributes.equation = withMathSize(equation, size)
        const replacement = writer.createElement(element.name, attributes)
        writer.insert(replacement, writer.createPositionBefore(element))
        writer.remove(element)
        writer.setSelection(replacement, 'on')
      })
      // ferme le formulaire de formule de CKEditor s'il est ouvert : sinon sa
      // validation réécrirait l'ancienne équation (sans la taille)
      try { currentEditor.plugins.get('MathUI')?._hideUI?.() } catch { /* API interne absente */ }
      currentEditor.editing.view.focus()
      setTimeout(refresh, 0)
    })
    buttons.set(size, button)
    bar.appendChild(button)
  }
  bar.hidden = true
  document.body.appendChild(bar)

  function hide (): void { bar.hidden = true; currentEditor = null }

  function refresh (): void {
    const element = selectedMath(currentEditor)
    if (element === null) { hide(); return }
    const widget = root.querySelector('.ck-math-tex.ck-widget_selected')
    if (!(widget instanceof HTMLElement)) { hide(); return }
    const current = mathSizeOf(String(element.getAttribute('equation') ?? ''))
    for (const [size, button] of buttons) button.classList.toggle('is-current', size === current)
    const rect = widget.getBoundingClientRect()
    bar.hidden = false
    // à droite de la formule : la barre de CKEditor est au-dessus, son formulaire en dessous
    const left = Math.min(rect.right + 10, window.innerWidth - bar.offsetWidth - 8)
    bar.style.left = String(Math.max(4, left + window.scrollX)) + 'px'
    bar.style.top = String(Math.max(4, rect.top + window.scrollY + rect.height / 2 - bar.offsetHeight / 2)) + 'px'
  }

  function onClick (event: Event): void {
    const target = event.target
    if (!(target instanceof Element)) return
    if (bar.contains(target) || target.closest('.ck-balloon-panel') !== null) return
    const editable = target.closest('.ck-editor__editable') as (HTMLElement & { ckeditorInstance?: AnyEditor }) | null
    if (editable === null || target.closest('.ck-math-tex') === null) { hide(); return }
    currentEditor = editable.ckeditorInstance ?? null
    setTimeout(refresh, 0)
  }

  function onFocusOut (): void {
    setTimeout(() => {
      const active = document.activeElement
      const keep = active instanceof Element && (active.closest('.ck-editor__editable') !== null || active.closest('.ck-balloon-panel') !== null || bar.contains(active))
      if (!keep) hide()
    }, 150)
  }

  const onScroll = (): void => { if (!bar.hidden) refresh() }
  document.addEventListener('click', onClick, true)
  document.addEventListener('focusout', onFocusOut, true)
  window.addEventListener('scroll', onScroll, true)
  return () => {
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('focusout', onFocusOut, true)
    window.removeEventListener('scroll', onScroll, true)
    bar.remove()
  }
}

/**
 * [fork Primaria] Fracción automática: al escribir «4/16» seguido de un espacio
 * o un signo de puntuación, se convierte en la fórmula \frac{4}{16}. Ctrl+Z la
 * deshace. Desactivable (config.forkAutoFraction). Se engancha a cada editor
 * CKEditor de `root` la primera vez que recibe el foco.
 */
const FRACTION_AT_END = /(^|[^\d/.,])(\d{1,4})\/(\d{1,4})([\s.,;:!?)])$/

export function installAutoFraction (root: HTMLElement, isEnabled: () => boolean): () => void {
  const attached = new WeakSet<object>()

  function attach (editor: AnyEditor): void {
    attached.add(editor)
    editor.model.document.on('change:data', (_event: unknown, batch: AnyEditor) => {
      if (!isEnabled() || batch?.isLocal === false || batch?.isUndoable === false) return
      if (batch?.isTyping === false) return
      const selection = editor.model.document.selection
      if (!selection.isCollapsed) return
      const position = selection.getFirstPosition()
      if (position === null || position === undefined) return
      let text = ''
      const before = editor.model.createRange(editor.model.createPositionAt(position.parent, 0), position)
      for (const item of before.getItems()) {
        text = item.is('$textProxy') === true ? text + String(item.data) : ''
      }
      const match = FRACTION_AT_END.exec(text)
      if (match === null) return
      const [, , numerator, denominator, trailing] = match
      if (!editor.model.schema.checkChild(position, 'mathtex-inline')) return
      const length = numerator.length + 1 + denominator.length + trailing.length
      editor.model.enqueueChange((writer: AnyEditor) => {
        const end = editor.model.document.selection.getFirstPosition()
        const start = end.getShiftedBy(-length)
        const attributes = editor.model.document.selection.getAttributes()
        writer.remove(writer.createRange(start, end))
        const math = writer.createElement('mathtex-inline', { equation: String.raw`\frac{` + numerator + '}{' + denominator + '}', type: 'span', display: false })
        writer.insert(math, start)
        const after = writer.createPositionAfter(math)
        writer.insertText(trailing, attributes, after)
        writer.setSelection(writer.createPositionAfter(math).getShiftedBy(trailing.length))
      })
    })
  }

  function onFocusIn (event: Event): void {
    const target = event.target
    if (!(target instanceof Element)) return
    const editable = target.closest('.ck-editor__editable') as (HTMLElement & { ckeditorInstance?: AnyEditor }) | null
    const editor = editable?.ckeditorInstance
    if (editor !== undefined && editor !== null && !attached.has(editor)) attach(editor)
  }

  root.addEventListener('focusin', onFocusIn)
  return () => { root.removeEventListener('focusin', onFocusIn) }
}
