// [fork Primaria] Reducción automática de las imágenes pegadas o arrastradas en
// el editor clásico. CKEditor las guarda en base64 dentro del HTML de la pregunta:
// una foto de móvil sin reducir añade varios megas a cada pregunta (y al archivo
// exportado). Todo ocurre en el navegador, sin enviar nada a ningún servidor.

export const MAX_IMAGE_SIDE = 1600
const MAX_BYTES_UNTOUCHED = 300 * 1024
const QUALITY = 0.85
// Formatos que se pueden redibujar sin perder nada importante (no GIF animados ni SVG).
const SHRINKABLE = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp']

// Eventos que ya hemos reenviado con la imagen reducida: no volver a tratarlos.
const processed = new WeakSet<Event>()

export async function shrinkImageFile (file: File): Promise<File> {
  if (!SHRINKABLE.includes(file.type)) return file
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }
  const longest = Math.max(bitmap.width, bitmap.height)
  if (longest <= MAX_IMAGE_SIDE && file.size <= MAX_BYTES_UNTOUCHED) {
    bitmap.close()
    return file
  }
  const ratio = Math.min(1, MAX_IMAGE_SIDE / longest)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
  const context = canvas.getContext('2d')
  if (context === null) { bitmap.close(); return file }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  // WebP conserva la transparencia y comprime mucho; si el navegador no sabe
  // codificarlo, toBlob devuelve PNG y probamos JPEG (sin transparencia).
  let blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, 'image/webp', QUALITY) })
  if (blob === null || blob.type !== 'image/webp') {
    blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, file.type === 'image/png' ? 'image/png' : 'image/jpeg', QUALITY) })
  }
  if (blob === null || blob.size >= file.size) return file
  const extension = blob.type.split('/')[1] ?? 'img'
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.' + extension, { type: blob.type })
}

function imageFiles (data: DataTransfer | null): File[] {
  if (data === null) return []
  return Array.from(data.files).filter(file => file.type.startsWith('image/'))
}

/**
 * Intercepta en fase de captura los pegados y soltados de imágenes dentro de
 * `root`, reduce las imágenes y reenvía el mismo evento con los archivos
 * reducidos para que CKEditor las inserte como siempre. Devuelve la función
 * que retira los escuchadores.
 */
export function installImageShrinker (root: HTMLElement, onShrunk?: () => void): () => void {
  async function handle (event: ClipboardEvent | DragEvent): Promise<void> {
    const data = event instanceof ClipboardEvent ? event.clipboardData : event.dataTransfer
    const files = imageFiles(data)
    if (files.length === 0 || processed.has(event)) return
    const target = event.target
    if (!(target instanceof Node)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    // le presse-papiers n'est plus lisible une fois l'événement terminé : on lit tout avant d'attendre
    const html = data?.getData('text/html') ?? ''
    const shrunk = await Promise.all(files.map(shrinkImageFile))
    const transfer = new DataTransfer()
    for (const file of shrunk) transfer.items.add(file)
    if (html !== '' && !/<img[^>]+src="data:/i.test(html)) transfer.setData('text/html', html)
    let replay: Event
    if (event instanceof ClipboardEvent) {
      replay = new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
    } else {
      replay = new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true, clientX: event.clientX, clientY: event.clientY })
    }
    processed.add(replay)
    target.dispatchEvent(replay)
    if (onShrunk !== undefined && shrunk.some((file, i) => file !== files[i])) onShrunk()
  }
  const listener = (event: Event): void => {
    if (event instanceof ClipboardEvent || event instanceof DragEvent) handle(event).catch(err => { console.error('Reducción de imagen', err) })
  }
  root.addEventListener('paste', listener, true)
  root.addEventListener('drop', listener, true)
  return () => {
    root.removeEventListener('paste', listener, true)
    root.removeEventListener('drop', listener, true)
  }
}

/** Abre el selector de archivos y devuelve la imagen elegida (o null). */
export function pickImageFile (): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => { resolve(input.files?.[0] ?? null) }
    input.click()
  })
}

/** Inserta una imagen en un editable de CKEditor simulando un pegado (pasa por la reducción). */
export async function pasteImageInto (editable: HTMLElement, file: File): Promise<void> {
  await placeCaretForImage(editable)
  const transfer = new DataTransfer()
  transfer.items.add(file)
  editable.dispatchEvent(new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }))
}

/** Inserta una imagen ya preparada (sin reducir) con su texto alternativo; lo usan
    las figuras de fracción, que guardan en el «alt» cómo se dibujaron. */
export async function insertImageWithAlt (editable: HTMLElement, file: File, alt: string): Promise<void> {
  const editor = await placeCaretForImage(editable)
  if (editor === null) { await pasteImageInto(editable, file); return }
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => { resolve(String(reader.result)) }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
  editor.execute('insertImage', { source: [{ src, alt }] })
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function placeCaretForImage (editable: HTMLElement): Promise<any> {
  const wasFocused = editable.contains(document.activeElement)
  editable.focus()
  // CKEditor resincroniza la selección tras el foco: se espera antes de colocar el cursor
  await new Promise(resolve => setTimeout(resolve, 60))
  const editor = (editable as HTMLElement & { ckeditorInstance?: any }).ckeditorInstance
  if (editor !== undefined && editor !== null) {
    const model = editor.model
    model.change((writer: any) => {
      // sin cursor previo → al final; si hay una imagen/fórmula seleccionada, el
      // pegado la sustituiría: se pega en un párrafo nuevo detrás de ella
      const root = model.document.getRoot()
      let anchor = model.document.selection.getSelectedElement()
      if (!wasFocused) {
        const last = root.getChild(root.childCount - 1)
        if (last?.is('element', 'paragraph') === true && last.isEmpty === true) { writer.setSelection(last, 0); return }
        anchor = last ?? null
      }
      if (anchor === null) return
      if (anchor.parent === root) {
        const paragraph = writer.createElement('paragraph')
        writer.insert(paragraph, writer.createPositionAfter(anchor))
        writer.setSelection(paragraph, 0)
      } else {
        writer.setSelection(writer.createPositionAfter(anchor))
      }
    })
  }
  return editor ?? null
}
/* eslint-enable @typescript-eslint/no-explicit-any */
