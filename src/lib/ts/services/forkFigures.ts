// [fork Primaria] Figuras de fracción (círculo, barra, cuadrícula) con rellenos
// temáticos: pizza, tarta y naranja para el círculo; chocolate, bombones y
// huevera para barras y cuadrículas. Se dibujan en SVG y se insertan como PNG,
// así que la web oficial las muestra igual. Lo usan el editor (ForkImageTools)
// y la importación desde IA (marcador «[[fraccion: …]]»).

export type FigureShape = 'circle' | 'bar' | 'grid'
export type FigureTheme = 'plain' | 'pizza' | 'cake' | 'orange' | 'chocolate' | 'bonbons' | 'eggs'

export interface FigureSpec {
  shape: FigureShape
  parts: number // círculo y barra
  rows: number // cuadrícula
  cols: number
  filled: boolean[]
  color: string
  theme: FigureTheme
}

export const CIRCLE_THEMES: FigureTheme[] = ['plain', 'pizza', 'cake', 'orange']
export const BLOCK_THEMES: FigureTheme[] = ['plain', 'chocolate', 'bonbons', 'eggs']

export function themesFor (shape: FigureShape): FigureTheme[] {
  return shape === 'circle' ? CIRCLE_THEMES : BLOCK_THEMES
}

export function clampInt (value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(Number(value) || min)))
}

export function totalCells (spec: Pick<FigureSpec, 'shape' | 'parts' | 'rows' | 'cols'>): number {
  return spec.shape === 'grid' ? clampInt(spec.rows, 1, 10) * clampInt(spec.cols, 1, 10) : clampInt(spec.parts, 1, 24)
}

const STROKE = '#c4c4bc'
const EMPTY = '#ffffff'
const R = 190
const C = 200

const f = (n: number): string => n.toFixed(1)

function polar (radius: number, angle: number): [number, number] {
  return [C + radius * Math.cos(angle), C + radius * Math.sin(angle)]
}

function sector (index: number, count: number, radius: number): string {
  if (count === 1) return `M ${f(C - radius)} ${C} A ${radius} ${radius} 0 1 1 ${f(C + radius)} ${C} A ${radius} ${radius} 0 1 1 ${f(C - radius)} ${C} Z`
  const a0 = (index / count) * 2 * Math.PI - Math.PI / 2
  const a1 = ((index + 1) / count) * 2 * Math.PI - Math.PI / 2
  const [x0, y0] = polar(radius, a0)
  const [x1, y1] = polar(radius, a1)
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M ${C} ${C} L ${f(x0)} ${f(y0)} A ${radius} ${radius} 0 ${large} 1 ${f(x1)} ${f(y1)} Z`
}

function midAngle (index: number, count: number): number {
  return ((index + 0.5) / count) * 2 * Math.PI - Math.PI / 2
}

/** Tamaño de un adorno que quepa en la porción a la distancia `at` del centro. */
function decoSize (count: number, at: number, max: number): number {
  const arc = (2 * Math.PI * at) / count
  return Math.max(5, Math.min(max, arc * 0.28))
}

// ---------- Círculo ----------

function circleCell (i: number, count: number, on: boolean, theme: FigureTheme, color: string): string {
  const empty = `<path d="${sector(i, count, R)}" fill="#f4f4f1" stroke="${STROKE}" stroke-width="4" stroke-dasharray="10 8"/>`
  if (theme === 'plain') {
    return `<path d="${sector(i, count, R)}" fill="${on ? color : EMPTY}" stroke="${STROKE}" stroke-width="6" stroke-linejoin="round"/>`
  }
  if (!on) return empty
  const a = midAngle(i, count)
  if (theme === 'pizza') {
    let out = `<path d="${sector(i, count, R)}" fill="#d9923a" stroke="#9a5b1e" stroke-width="4" stroke-linejoin="round"/>`
    out += `<path d="${sector(i, count, R - 22)}" fill="#ffcf4d" stroke="#e8a92c" stroke-width="2"/>`
    const spots = count <= 4 ? [0.38, 0.68] : count <= 10 ? [0.62] : [0.7]
    for (const k of spots) {
      const at = (R - 22) * k
      const size = decoSize(count, at, 22)
      const [x, y] = polar(at, a + (count <= 4 && k < 0.5 ? 0.25 : 0))
      out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(size)}" fill="#c8452c"/><circle cx="${f(x - size * 0.3)}" cy="${f(y - size * 0.3)}" r="${f(size * 0.25)}" fill="#e0705a"/>`
    }
    if (count <= 8) {
      const [x, y] = polar((R - 22) * 0.5, a - 0.3)
      out += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="9" ry="5" fill="#3f9b45" transform="rotate(${f((a * 180) / Math.PI)} ${f(x)} ${f(y)})"/>`
    }
    return out
  }
  if (theme === 'cake') {
    let out = `<path d="${sector(i, count, R)}" fill="#e9799b" stroke="#b9506f" stroke-width="4" stroke-linejoin="round"/>`
    out += `<path d="${sector(i, count, R - 18)}" fill="#fdeef2" stroke="#f3c7d5" stroke-width="2"/>`
    const at = (R - 18) * 0.72
    const size = decoSize(count, at, 20)
    const [x, y] = polar(at, a)
    out += `<ellipse cx="${f(x)}" cy="${f(y + size * 0.15)}" rx="${f(size * 0.85)}" ry="${f(size)}" fill="#e5334b"/>`
    out += `<path d="M ${f(x - size * 0.6)} ${f(y - size * 0.7)} Q ${f(x)} ${f(y - size * 1.3)} ${f(x + size * 0.6)} ${f(y - size * 0.7)} Q ${f(x)} ${f(y - size * 0.45)} ${f(x - size * 0.6)} ${f(y - size * 0.7)} Z" fill="#3f9b45"/>`
    out += `<circle cx="${f(x - size * 0.3)}" cy="${f(y)}" r="${f(size * 0.12)}" fill="#ffd6dc"/><circle cx="${f(x + size * 0.25)}" cy="${f(y + size * 0.35)}" r="${f(size * 0.12)}" fill="#ffd6dc"/>`
    return out
  }
  // naranja
  let out = `<path d="${sector(i, count, R)}" fill="#f28c18" stroke="#d06f0a" stroke-width="3" stroke-linejoin="round"/>`
  out += `<path d="${sector(i, count, R - 12)}" fill="#fff1d2"/>`
  out += `<path d="${sector(i, count, R - 20)}" fill="#ffad33" stroke="#fff1d2" stroke-width="7" stroke-linejoin="round"/>`
  const [x1, y1] = polar((R - 20) * 0.25, a)
  const [x2, y2] = polar((R - 20) * 0.8, a)
  out += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="#ffd27a" stroke-width="5" stroke-linecap="round"/>`
  return out
}

// ---------- Barra y cuadrícula ----------

interface Box { x: number, y: number, w: number, h: number }

function blockCell (b: Box, on: boolean, theme: FigureTheme, color: string): string {
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const m = Math.min(b.w, b.h)
  if (theme === 'plain') {
    return `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${f(b.h)}" fill="${on ? color : EMPTY}" stroke="${STROKE}" stroke-width="6"/>`
  }
  if (theme === 'chocolate') {
    const pad = Math.max(4, m * 0.06)
    if (!on) {
      return `<rect x="${f(b.x + pad)}" y="${f(b.y + pad)}" width="${f(b.w - 2 * pad)}" height="${f(b.h - 2 * pad)}" rx="6" fill="#ece7df" stroke="#c9b9a6" stroke-width="3" stroke-dasharray="8 6"/>`
    }
    const inset = Math.max(6, m * 0.14)
    return `<rect x="${f(b.x + pad)}" y="${f(b.y + pad)}" width="${f(b.w - 2 * pad)}" height="${f(b.h - 2 * pad)}" rx="6" fill="#5e2f14"/>` +
      `<rect x="${f(b.x + pad + inset)}" y="${f(b.y + pad + inset)}" width="${f(b.w - 2 * (pad + inset))}" height="${f(b.h - 2 * (pad + inset))}" rx="4" fill="#7d4220"/>` +
      `<path d="M ${f(b.x + pad + 3)} ${f(b.y + pad + 3)} L ${f(b.x + b.w - pad - 3)} ${f(b.y + pad + 3)} L ${f(b.x + b.w - pad - inset)} ${f(b.y + pad + inset)} L ${f(b.x + pad + inset)} ${f(b.y + pad + inset)} Z" fill="#94532c"/>`
  }
  if (theme === 'bonbons') {
    const cup = m * 0.4
    let out = `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(cup)}" fill="#e7c48d" stroke="#c99b55" stroke-width="3" stroke-dasharray="5 4"/>`
    if (on) {
      const r = cup * 0.78
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="#4a2410"/>`
      out += `<path d="M ${f(cx - r * 0.55)} ${f(cy)} q ${f(r * 0.27)} ${f(-r * 0.35)} ${f(r * 0.55)} 0 t ${f(r * 0.55)} 0" fill="none" stroke="#a8683c" stroke-width="${f(Math.max(2, r * 0.12))}" stroke-linecap="round"/>`
      out += `<ellipse cx="${f(cx - r * 0.35)}" cy="${f(cy - r * 0.45)}" rx="${f(r * 0.22)}" ry="${f(r * 0.12)}" fill="#8a5434"/>`
    }
    return out
  }
  // huevera
  const cupR = m * 0.38
  let out = `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(cupR)}" fill="#cbb48a" stroke="#ad9465" stroke-width="3"/>`
  if (on) {
    out += `<ellipse cx="${f(cx)}" cy="${f(cy - cupR * 0.1)}" rx="${f(cupR * 0.72)}" ry="${f(cupR * 0.9)}" fill="#fffaf0" stroke="#e3d6bd" stroke-width="2"/>`
    out += `<ellipse cx="${f(cx - cupR * 0.25)}" cy="${f(cy - cupR * 0.45)}" rx="${f(cupR * 0.15)}" ry="${f(cupR * 0.22)}" fill="#ffffff"/>`
  }
  return out
}

function blockBackground (width: number, height: number, theme: FigureTheme): string {
  if (theme === 'chocolate') return `<rect x="2" y="2" width="${width - 4}" height="${height - 4}" rx="16" fill="#4a230e"/>`
  if (theme === 'bonbons') return `<rect x="3" y="3" width="${width - 6}" height="${height - 6}" rx="18" fill="#b3263a" stroke="#e8c26a" stroke-width="6"/>`
  if (theme === 'eggs') return `<rect x="3" y="3" width="${width - 6}" height="${height - 6}" rx="22" fill="#dccaa6" stroke="#b9a37a" stroke-width="4"/>`
  return ''
}

export interface FigureGeometry { width: number, height: number, svg: string }

/**
 * SVG de la figura. Cada parte va en <g data-cell="i"> para poder pulsarla en
 * la vista previa.
 */
export function figureSvg (spec: FigureSpec): FigureGeometry {
  const count = totalCells(spec)
  const isOn = (i: number): boolean => spec.filled[i] === true
  const cells: string[] = []
  let width: number
  let height: number
  let background = ''
  if (spec.shape === 'circle') {
    width = 400
    height = 400
    if (spec.theme !== 'plain') background = `<circle cx="${C}" cy="${C}" r="${R + 6}" fill="#ffffff" stroke="#dcdcd6" stroke-width="3"/>`
    for (let i = 0; i < count; i++) {
      cells.push(`<g data-cell="${i}">${circleCell(i, count, isOn(i), spec.theme, spec.color)}<path d="${sector(i, count, R)}" fill="transparent"/></g>`)
    }
  } else {
    const rows = spec.shape === 'grid' ? clampInt(spec.rows, 1, 10) : 1
    const cols = spec.shape === 'grid' ? clampInt(spec.cols, 1, 10) : count
    const pad = spec.theme === 'plain' ? 4 : 14
    width = 480
    const cellW = (width - 2 * pad) / cols
    const naturalH = spec.shape === 'grid' ? cellW * rows : (spec.theme === 'plain' ? 400 : Math.min(400, Math.max(cellW, 140)))
    height = Math.max(120, Math.round(naturalH + 2 * pad))
    const cellH = (height - 2 * pad) / rows
    background = blockBackground(width, height, spec.theme)
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col
        const box = { x: pad + col * cellW, y: pad + row * cellH, w: cellW, h: cellH }
        cells.push(`<g data-cell="${i}">${blockCell(box, isOn(i), spec.theme, spec.color)}<rect x="${f(box.x)}" y="${f(box.y)}" width="${f(box.w)}" height="${f(box.h)}" fill="transparent"/></g>`)
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${background}${cells.join('')}</svg>`
  return { width, height, svg }
}

export async function figureToPng (spec: FigureSpec): Promise<File | null> {
  const { width, height, svg } = figureSvg(spec)
  const image = new Image()
  await new Promise((resolve, reject) => {
    image.onload = resolve
    image.onerror = reject
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.drawImage(image, 0, 0)
  const blob = await new Promise<Blob | null>(resolve => { canvas.toBlob(resolve, 'image/png') })
  return blob === null ? null : new File([blob], 'fraccion.png', { type: 'image/png' })
}

// ---------- Marcador de texto (importación desde IA) ----------

const THEME_WORDS: Record<string, FigureTheme> = {
  pizza: 'pizza', tarta: 'cake', pastel: 'cake', cake: 'cake', naranja: 'orange', orange: 'orange',
  chocolate: 'chocolate', tableta: 'chocolate', bombones: 'bonbons', bonbons: 'bonbons', huevos: 'eggs', huevera: 'eggs', eggs: 'eggs'
}
const SHAPE_WORDS: Record<string, FigureShape> = {
  circulo: 'circle', círculo: 'circle', circle: 'circle', quesito: 'circle',
  barra: 'bar', bar: 'bar', rectangulo: 'bar', rectángulo: 'bar',
  cuadricula: 'grid', cuadrícula: 'grid', grid: 'grid'
}

/** Expresión de los marcadores, p. ej. «[[fraccion: pizza 3/8]]» o «[[fraccion: cuadricula 2x4 5]]». */
export const FIGURE_TOKEN = /\[\[\s*fracci[oó]n\s*:\s*([^\]]+?)\s*\]\]/gi

/**
 * Interpreta el contenido de un marcador. Formatos aceptados:
 *   «pizza 3/8», «circulo 1/4», «barra 2/5», «chocolate 3/6»,
 *   «cuadricula 2x4 5» (5 casillas coloreadas de 2×4), «bombones 3x4 7».
 * Si el tema es de círculo (pizza, tarta, naranja) la forma es círculo; si es
 * chocolate/bombones/huevos, barra (o cuadrícula si se dan filas×columnas).
 */
export function parseFigureToken (body: string): FigureSpec | null {
  const words = body.toLowerCase().split(/[\s,;]+/).filter(Boolean)
  let shape: FigureShape | null = null
  let theme: FigureTheme = 'plain'
  let numerator: number | null = null
  let denominator: number | null = null
  let rows: number | null = null
  let cols: number | null = null
  let count: number | null = null
  let color = '#5593dd'
  for (const word of words) {
    const plain = word.normalize('NFD').replace(/\p{M}/gu, '')
    if (THEME_WORDS[plain] !== undefined) theme = THEME_WORDS[plain]
    else if (SHAPE_WORDS[plain] !== undefined || SHAPE_WORDS[word] !== undefined) shape = SHAPE_WORDS[plain] ?? SHAPE_WORDS[word]
    else if (/^#[0-9a-f]{3,6}$/.test(word)) color = word
    else if (/^\d+\/\d+$/.test(word)) { const [a, b] = word.split('/').map(Number); numerator = a; denominator = b }
    else if (/^\d+x\d+$/.test(word)) { const [a, b] = word.split('x').map(Number); rows = a; cols = b }
    else if (/^\d+$/.test(word)) count = Number(word)
  }
  if (shape === null) {
    if (CIRCLE_THEMES.includes(theme) && theme !== 'plain') shape = 'circle'
    else shape = rows !== null && cols !== null ? 'grid' : (theme === 'plain' ? 'circle' : 'bar')
  }
  if (shape === 'circle' && !CIRCLE_THEMES.includes(theme)) theme = 'plain'
  if (shape !== 'circle' && !BLOCK_THEMES.includes(theme)) theme = 'plain'
  let parts = 4
  let filledCount = 0
  if (shape === 'grid') {
    rows = clampInt(rows ?? 2, 1, 10)
    cols = clampInt(cols ?? (denominator !== null ? Math.ceil(denominator / rows) : 4), 1, 10)
    filledCount = count ?? numerator ?? 0
  } else {
    if (denominator === null) return null
    parts = clampInt(denominator, 1, 24)
    filledCount = numerator ?? 0
  }
  const spec: FigureSpec = { shape, theme, color, parts, rows: rows ?? 2, cols: cols ?? 4, filled: [] }
  const total = totalCells(spec)
  spec.filled = Array.from({ length: total }, (_, i) => i < Math.min(total, Math.max(0, filledCount)))
  return spec
}
