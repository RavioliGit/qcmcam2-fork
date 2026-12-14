// [fork Primaria] «Crear con IA» sin conexión: la aplicación prepara unas
// instrucciones para copiarlas en cualquier IA (ChatGPT, Claude, Gemini…) y
// convierte la respuesta pegada en un cuestionario. Usa el formato
// QCMCam-Markdown de siempre (services/markdownQcm.ts), compatible con la web
// oficial. No se envía nada a ningún servidor.
import { compileMarkdownQcm, type ParsedQcm } from './markdownQcm'
import { FIGURE_TOKEN, parseFigureToken, figureToPng, figureAlt, type FigureSpec } from './forkFigures'

export interface AiPromptOptions {
  topic: string
  level: string
  count: number
  extra: string
}

const PROMPT_ES = `Eres un asistente que prepara cuestionarios para QCMCam, una aplicación en la que la clase vota con tarjetas A, B, C y D.

Crea {count} preguntas de opción múltiple sobre: {topic}
Curso / nivel: {level}
{extra}
Responde SOLO con el cuestionario en el formato de abajo: sin explicaciones antes ni después y sin bloque de código.

# Título del cuestionario {colored}

## Enunciado de la primera pregunta
- [ ] Respuesta incorrecta
- [x] Respuesta correcta
- [ ] Respuesta incorrecta
- [ ] Respuesta incorrecta

## Enunciado de la segunda pregunta {timer=30}
- [x] Respuesta correcta
- [ ] Respuesta incorrecta
- [ ] Respuesta incorrecta

Reglas del formato:
- La primera línea es el título: «# » + título + « {colored}».
- Cada pregunta empieza por «## » seguido del enunciado en una sola línea. Si hace falta, puede haber una o dos líneas de texto debajo, antes de las respuestas.
- Entre 2 y 4 respuestas (nunca más de 4), cada una en su línea: «- [ ] » si es incorrecta, «- [x] » si es correcta.
- Exactamente una respuesta correcta por pregunta (salvo que se pida otra cosa).
- Cambia de posición la respuesta correcta: que no sea siempre la primera.
- Respuestas cortas, sin «A)», «B)» ni números delante.
- Matemáticas en LaTeX entre $…$, por ejemplo $\\frac{3}{4}$ o $7 \\times 8$.
- Opcional, al final del enunciado: {timer=30} para un tiempo en segundos, {shuffle=false} para no mezclar las respuestas (por ejemplo en Verdadero / Falso).
- Lenguaje claro y adecuado a la edad; las respuestas incorrectas deben ser creíbles.
- Sin tablas.
- Imágenes (opcional): solo si conoces una dirección pública que funcione, en su propia línea debajo del enunciado: ![descripción](https://…). Puede ir también como respuesta.
- Figuras de fracciones (recomendado para fracciones): en su propia línea debajo del enunciado o como respuesta, escribe un marcador así:
  [[fraccion: circulo 3/4]]  [[fraccion: barra 2/5]]  [[fraccion: cuadricula 2x4 5]] (5 casillas coloreadas de 2×4)
  Rellenos divertidos: pizza, tarta o naranja (círculo); chocolate, bombones o huevos (barra o cuadrícula). Ejemplo: [[fraccion: pizza 3/8]]`

const PROMPT_EN = `You prepare quizzes for QCMCam, an app where the class votes with A, B, C and D cards.

Create {count} multiple-choice questions about: {topic}
Grade / level: {level}
{extra}
Reply ONLY with the quiz in the format below: no explanations before or after and no code block.

# Quiz title {colored}

## First question
- [ ] Wrong answer
- [x] Right answer
- [ ] Wrong answer
- [ ] Wrong answer

## Second question {timer=30}
- [x] Right answer
- [ ] Wrong answer
- [ ] Wrong answer

Format rules:
- The first line is the title: "# " + title + " {colored}".
- Each question starts with "## " followed by the question on a single line. One or two extra lines of text may follow, before the answers.
- 2 to 4 answers (never more than 4), one per line: "- [ ] " if wrong, "- [x] " if right.
- Exactly one right answer per question (unless asked otherwise).
- Vary the position of the right answer.
- Short answers, without "A)", "B)" or numbers in front.
- Maths in LaTeX between $…$, e.g. $\\frac{3}{4}$ or $7 \\times 8$.
- Optional, at the end of the question line: {timer=30} for a time limit in seconds, {shuffle=false} to keep the answer order (e.g. True / False).
- Clear, age-appropriate language; wrong answers must be plausible.
- No tables.
- Images (optional): only if you know a working public URL, on its own line below the question: ![description](https://…). It can also be an answer.
- Fraction figures (recommended for fractions): on their own line below the question or as an answer, write a marker like:
  [[fraccion: circle 3/4]]  [[fraccion: bar 2/5]]  [[fraccion: grid 2x4 5]] (5 shaded cells of 2×4)
  Fun fills: pizza, cake or orange (circle); chocolate, bonbons or eggs (bar or grid). Example: [[fraccion: pizza 3/8]]`

const APPEND_ES = `

Este cuestionario YA EXISTE. Estas son sus preguntas actuales (no las repitas ni las copies):

{existing}

Escribe SOLO las preguntas nuevas, con el mismo formato y empezando por la línea del título.`

const APPEND_EN = `

This quiz ALREADY EXISTS. These are its current questions (do not repeat or copy them):

{existing}

Write ONLY the new questions, in the same format, starting with the title line.`

export function buildAiPrompt (options: AiPromptOptions, locale: string, existingMarkdown?: string): string {
  const append = existingMarkdown !== undefined ? (locale === 'es' ? APPEND_ES : APPEND_EN).replace('{existing}', () => existingMarkdown.trim()) : ''
  const template = (locale === 'es' ? PROMPT_ES : PROMPT_EN) + append
  const topic = options.topic.trim() !== '' ? options.topic.trim() : (locale === 'es' ? '(escribe aquí el tema)' : '(write the topic here)')
  const level = options.level.trim() !== '' ? options.level.trim() : '-'
  const extra = options.extra.trim() !== '' ? options.extra.trim() + '\n' : ''
  const count = Number.isFinite(options.count) && options.count > 0 ? Math.min(50, Math.round(options.count)) : 10
  return template
    .replace('{count}', String(count))
    .replace('{topic}', topic)
    .replace('{level}', level)
    .replace('{extra}\n', extra)
}

/**
 * Limpia lo que devuelve una IA: quita bloques ```, texto antes del primer
 * título y espacios raros, y acepta «-[x]», «* [x]» o «- [X]».
 */
export function cleanAiMarkdown (raw: string): string {
  let text = raw.replace(/\r\n/g, '\n').replace(/ /g, ' ')
  text = text.replace(/^\s*```[a-zA-Z]*\s*$/gm, '')
  const lines = text.split('\n')
  const first = lines.findIndex(line => /^\s*#{1,2}\s/.test(line))
  const kept = first >= 0 ? lines.slice(first) : lines
  return kept
    .map(line => line.replace(/^\s*[*•]\s*\[/, '- [').replace(/^\s*-\s*\[\s*([xX]?)\s*]\s*/, (_m, x: string) => '- [' + (x === '' ? ' ' : 'x') + '] '))
    .join('\n')
    .trim() + '\n'
}

export interface AiParseResult {
  source: string
  parsed: ParsedQcm
  errors: string[]
  figures: FigureSpec[]
}

// Las figuras y las imágenes exportadas («imagen-N») se sustituyen por
// direcciones provisionales que se cambian por la imagen real al crear.
const MEDIA_HOST = 'https://fork-media.invalid/'

export function parseAiMarkdown (raw: string): AiParseResult {
  const figures: FigureSpec[] = []
  const source = cleanAiMarkdown(raw)
    .replace(FIGURE_TOKEN, (token, body: string) => {
      const spec = parseFigureToken(body)
      if (spec === null) return token
      figures.push(spec)
      return '![' + figureAlt(spec) + '](' + MEDIA_HOST + 'f' + String(figures.length - 1) + ')'
    })
    .replace(/\]\(\s*imagen-(\d+)\s*\)/g, (_m, n: string) => '](' + MEDIA_HOST + 'i' + n + ')')
  const parsed = compileMarkdownQcm(source)
  const errors: string[] = []
  parsed.questions.forEach((question, i) => {
    for (const error of question.errors) errors.push(String(i + 1) + ': ' + error)
  })
  return { source, parsed, errors, figures }
}

async function fileToDataUrl (file: Blob): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => { resolve(String(reader.result)) }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

/** Cambia las direcciones provisionales por las figuras dibujadas y las imágenes exportadas.
 *  `imageAttrs` devuelve a cada imagen exportada sus atributos (tamaño, posición libre, giro…). */
export async function resolveAiMedia (result: AiParseResult, images: string[] = [], imageAttrs: ImageAttrs[] = []): Promise<ParsedQcm> {
  const figureUrls: string[] = []
  for (const spec of result.figures) {
    const file = await figureToPng(spec)
    figureUrls.push(file === null ? '' : await fileToDataUrl(file))
  }
  const swap = (html: string): string => restoreImageAttrs(html, imageAttrs).replace(/https:\/\/fork-media\.invalid\/([fi])(\d+)/g, (_m, kind: string, n: string) => {
    const url = kind === 'f' ? figureUrls[Number(n)] : images[Number(n)]
    return url ?? ''
  })
  for (const question of result.parsed.questions) {
    question.content = swap(question.content)
    for (const answer of question.answers) answer.content = swap(answer.content)
  }
  return result.parsed
}

/** Atributos de una imagen exportada, salvo src y alt (que van en el Markdown). */
export type ImageAttrs = Record<string, string>

/** Vuelve a poner sus atributos a las imágenes exportadas (`…invalid/iN`) antes de cambiar la dirección. */
export function restoreImageAttrs (html: string, imageAttrs: ImageAttrs[]): string {
  if (imageAttrs.length === 0 || !html.includes('fork-media.invalid/i')) return html
  return html.replace(/<img\b[^>]*>/g, tag => {
    const n = /fork-media\.invalid\/i(\d+)/.exec(tag)?.[1]
    const attrs = n === undefined ? undefined : imageAttrs[Number(n)]
    if (attrs === undefined) return tag
    const kept = tag.replace(/\s(?:style|width|height|data-fork-free)="[^"]*"/g, '').replace(/\s*\/?>$/, '')
    const extra = Object.entries(attrs).map(([k, v]) => ' ' + k + '="' + v.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"').join('')
    return kept + extra + '>'
  })
}

// ---------- Exportar un cuestionario a Markdown (para dárselo a una IA) ----------

export interface ExportQuestion {
  content: string
  answers: Array<{ content: string, isCorrect: boolean }>
  timedMode: boolean
  duration: number
  shuffleMode: boolean
  displayMode: string
}

function inlineMarkdown (node: Node, images: string[], attrs: ImageAttrs[] = []): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\s+/g, ' ')
  if (!(node instanceof Element)) return ''
  if (node.classList.contains('math-tex')) {
    const tex = (node.textContent ?? '').trim().replace(/^\\[([]/, '').replace(/\\[)\]]$/, '').trim()
    return '$' + tex + '$'
  }
  if (node.tagName === 'IMG') {
    const src = node.getAttribute('src') ?? ''
    // [fork] tamaño, posición libre y giro se guardan aparte y se devuelven al importar
    const own: ImageAttrs = {}
    for (const attr of [...node.attributes]) if (attr.name !== 'src' && attr.name !== 'alt') own[attr.name] = attr.value
    // ancho de una imagen redimensionada en CKEditor (va en el <figure>)
    const figureWidth = node.parentElement?.tagName === 'FIGURE' ? node.parentElement.style.width : ''
    if (figureWidth !== '' && !/(^|;)\s*width\s*:/.test(own.style ?? '')) own.style = (own.style ?? '') + 'width:' + figureWidth + ';'
    if (src.startsWith('data:') || Object.keys(own).length > 0) {
      images.push(src)
      attrs[images.length - 1] = own
      return '![imagen](imagen-' + String(images.length - 1) + ')'
    }
    return '![' + (node.getAttribute('alt') ?? '') + '](' + src + ')'
  }
  if (node.tagName === 'BR') return ' '
  const inner = [...node.childNodes].map(child => inlineMarkdown(child, images, attrs)).join('')
  if (node.tagName === 'STRONG' || node.tagName === 'B') return inner.trim() === '' ? inner : '**' + inner.trim() + '**'
  if (node.tagName === 'EM' || node.tagName === 'I') return inner.trim() === '' ? inner : '*' + inner.trim() + '*'
  return inner
}

const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'DIV', 'FIGURE', 'LI', 'BLOCKQUOTE', 'TABLE', 'UL', 'OL'])

/** Líneas de texto de un HTML de CKEditor: un bloque por línea. */
function htmlToLines (html: string, images: string[], attrs: ImageAttrs[] = []): string[] {
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html')
  const root = doc.body.firstElementChild
  if (root === null) return []
  const lines: string[] = []
  let current = ''
  const flush = (): void => {
    if (current.trim() !== '') lines.push(current.trim())
    current = ''
  }
  const walk = (node: Node): void => {
    const isBlock = node instanceof Element && BLOCK_TAGS.has(node.tagName)
    if (isBlock && [...(node as Element).children].some(child => BLOCK_TAGS.has(child.tagName))) {
      flush()
      node.childNodes.forEach(walk)
      flush()
    } else if (isBlock) {
      flush()
      current = inlineMarkdown(node, images, attrs)
      flush()
    } else {
      current += inlineMarkdown(node, images, attrs)
    }
  }
  root.childNodes.forEach(walk)
  flush()
  return lines
}

export function qcmToMarkdown (name: string, colored: boolean, questions: ExportQuestion[]): { markdown: string, images: string[], imageAttrs: ImageAttrs[] } {
  const images: string[] = []
  const imageAttrs: ImageAttrs[] = []
  const title = name.replace(/<[^>]+>/g, '').trim()
  const out: string[] = ['# ' + (title === '' ? 'Cuestionario' : title) + (colored ? ' {colored}' : ''), '']
  for (const question of questions) {
    const lines = htmlToLines(question.content, images, imageAttrs)
    // el enunciado es la primera línea de texto; las imágenes sueltas van debajo
    const headingAt = lines.findIndex(line => !/^!\[[^\]]*\]\([^)]*\)$/.test(line))
    const heading = headingAt === -1 ? '…' : lines[headingAt]
    const body = lines.filter((_line, i) => i !== headingAt)
    const meta: string[] = []
    if (question.timedMode && question.duration > 0) meta.push('timer=' + String(question.duration))
    if (!question.shuffleMode) meta.push('shuffle=false')
    if (question.displayMode !== 'classic' && question.displayMode !== '') meta.push('disposition=' + question.displayMode)
    out.push('## ' + heading + (meta.length > 0 ? ' {' + meta.join(' ') + '}' : ''))
    out.push(...body)
    for (const answer of question.answers) {
      const text = htmlToLines(answer.content, images, imageAttrs).join(' ')
      out.push('- [' + (answer.isCorrect ? 'x' : ' ') + '] ' + text)
    }
    out.push('')
  }
  return { markdown: out.join('\n').trim() + '\n', images, imageAttrs }
}

// ---------- Duplicados ----------

/** Clave para comparar enunciados: sin etiquetas, acentos, signos ni espacios. */
export function questionKey (html: string): string {
  const firstBlock = /<h\d[^>]*>([\s\S]*?)<\/h\d>/i.exec(html)?.[1] ?? html
  const text = firstBlock.replace(/<img[^>]*>/g, ' ').replace(/<[^>]+>/g, ' ')
  const decoded = new DOMParser().parseFromString(text, 'text/html').body.textContent ?? text
  return decoded.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\\[()[\]]/g, '').replace(/[^\p{L}\p{N}]+/gu, '')
}
