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

/** Pseudoaleatorio estable (misma figura → mismo dibujo). */
function rnd (i: number, k: number): number {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
  return x - Math.floor(x)
}

interface Spot { x: number, y: number, s: number, rot: number }

/** Puntos repartidos dentro de una porción sin salirse de ella. */
function spotsInSlice (i: number, count: number, inner: number, n: number, size: (at: number) => number, salt: number): Spot[] {
  const a0 = (i / count) * 2 * Math.PI - Math.PI / 2
  const a1 = ((i + 1) / count) * 2 * Math.PI - Math.PI / 2
  const out: Spot[] = []
  for (let k = 0; k < n; k++) {
    // radios escalonados para que no se amontonen en el centro
    const band = (k + 0.5 + (rnd(i, k + salt) - 0.5) * 0.6) / n
    const at = inner * (count === 1 ? 0.15 + 0.75 * band : 0.36 + 0.54 * band)
    const sz = size(at)
    const margin = Math.min((a1 - a0) / 2, (sz * 1.15) / at)
    const lo = a0 + margin
    const hi = a1 - margin
    const ang = hi > lo ? lo + (hi - lo) * rnd(i, k + salt + 50) : (a0 + a1) / 2
    const [x, y] = polar(at, ang)
    out.push({ x, y, s: sz, rot: rnd(i, k + salt + 90) * 360 })
  }
  return out
}

interface Topping { at: number, theta: number, s: number }

/**
 * Reparto regular de ingredientes en una porción: anillos concéntricos con
 * huecos iguales entre piezas. Es el mismo en todas las porciones (girado), así
 * que todas las partes se ven iguales. `theta` se mide desde el inicio de la porción.
 */
function pizzaLayout (count: number): { pepperoni: Topping[], olives: Topping[], basil: Topping[], bubbles: Topping[] } {
  const inner = R - 24
  const span = (2 * Math.PI) / count
  const whole = count === 1
  const s = Math.min(17, (span * inner * 0.78) / 3)
  const placed: Topping[] = []
  const xy = (t: Topping): [number, number] => [t.at * Math.cos(t.theta), t.at * Math.sin(t.theta)]
  // distancia al borde recto de la porción (para no invadir la de al lado)
  const inside = (t: Topping, gap: number): boolean => whole || t.at * Math.sin(Math.min(t.theta, span - t.theta, Math.PI / 2)) >= t.s + gap
  const free = (t: Topping, gap: number): boolean => inside(t, gap) && placed.every(p => {
    const [x1, y1] = xy(p)
    const [x2, y2] = xy(t)
    return Math.hypot(x1 - x2, y1 - y2) >= p.s + t.s + gap
  })
  /** Piezas repartidas por igual a lo largo de un anillo. */
  const ring = (at: number, size: number, spacing: number, shift = 0.5): Topping[] => {
    const margin = whole ? 0 : Math.min(span / 2, (size * 1.25) / at)
    const usable = span - 2 * margin
    if (usable < 0) return []
    const n = whole ? Math.floor((2 * Math.PI * at) / spacing) : Math.floor((usable * at) / spacing) + 1
    const out: Topping[] = []
    for (let k = 0; k < n; k++) {
      const frac = n === 1 && !whole ? 0.5 : (k + shift) / n
      out.push({ at, theta: margin + usable * frac, s: size })
    }
    return out
  }

  const pepperoni: Topping[] = []
  const rings = whole ? [0.8, 0.45] : [0.78, 0.42]
  rings.forEach((k, idx) => {
    for (const t of ring(inner * k, s, s * 3.6, idx % 2 === 0 ? 0.5 : 0)) {
      if (free(t, 4)) { pepperoni.push(t); placed.push(t) }
    }
  })
  if (whole && free({ at: 0.001, theta: 0, s }, 4)) {
    const c = { at: 0.001, theta: 0, s }
    pepperoni.push(c)
    placed.push(c)
  }
  if (pepperoni.length === 0) {
    const t = { at: inner * 0.72, theta: span / 2, s: Math.max(5, (span * inner * 0.72) / 2.6) }
    pepperoni.push(t)
    placed.push(t)
  }

  const pick = (size: number, gap: number, spacingFactor: number, ringsAt: number[], max: number): Topping[] => {
    const out: Topping[] = []
    for (const k of ringsAt) {
      for (const t of ring(inner * k, size, size * spacingFactor)) {
        if (out.length >= max) return out
        if (free(t, gap)) { out.push(t); placed.push(t) }
      }
    }
    return out
  }
  const olives = pick(Math.min(7, s * 0.4), 3, 7, count >= 8 ? [0.62, 0.92] : [0.64, 0.3, 0.92], whole ? 12 : Math.max(1, Math.round(6 / count) + 1))
  const basil = count <= 12 ? pick(Math.min(11, s * 0.6), 2, 6, [0.62, 0.32, 0.9], whole ? 6 : count <= 4 ? 2 : 1) : []
  const bubbles = pick(Math.min(8, s * 0.42), 1, 4, [0.9, 0.62, 0.33], whole ? 24 : Math.max(2, Math.round(16 / count)))
  return { pepperoni, olives, basil, bubbles }
}

function pizzaSlice (i: number, count: number): string {
  const inner = R - 24
  const start = (i / count) * 2 * Math.PI - Math.PI / 2
  const layout = pizzaLayout(count)
  const pos = (t: Topping): [number, number] => polar(t.at, start + t.theta)
  let out = `<path d="${sector(i, count, R)}" fill="url(#ff-crust)" stroke="#8f531c" stroke-width="3" stroke-linejoin="round"/>`
  out += `<path d="${sector(i, count, inner + 4)}" fill="#c8402a"/>`
  out += `<path d="${sector(i, count, inner)}" fill="url(#ff-cheese)" stroke="#f0b437" stroke-width="2" stroke-linejoin="round"/>`
  // burbujas de queso fundido
  for (const b of layout.bubbles) {
    const [x, y] = pos(b)
    out += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(b.s)}" ry="${f(b.s * 0.6)}" fill="#ffe592" opacity="0.85" transform="rotate(${f(((start + b.theta) * 180) / Math.PI)} ${f(x)} ${f(y)})"/>`
  }
  // pepperoni
  for (const p of layout.pepperoni) {
    const [x, y] = pos(p)
    out += `<circle cx="${f(x + 1.5)}" cy="${f(y + 2)}" r="${f(p.s)}" fill="#8e2a17" opacity="0.35"/>`
    out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(p.s)}" fill="#c0392b" stroke="#932b1c" stroke-width="${f(Math.max(1.5, p.s * 0.12))}"/>`
    out += `<circle cx="${f(x - p.s * 0.35)}" cy="${f(y - p.s * 0.2)}" r="${f(p.s * 0.14)}" fill="#e8806a"/>`
    out += `<circle cx="${f(x + p.s * 0.3)}" cy="${f(y + p.s * 0.3)}" r="${f(p.s * 0.11)}" fill="#e8806a"/>`
    out += `<circle cx="${f(x + p.s * 0.25)}" cy="${f(y - p.s * 0.4)}" r="${f(p.s * 0.09)}" fill="#e8806a"/>`
  }
  // aceitunas negras
  for (const o of layout.olives) {
    const [x, y] = pos(o)
    out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(o.s * 0.75)}" fill="none" stroke="#2b2b2b" stroke-width="${f(o.s * 0.5)}"/>`
  }
  // albahaca
  for (const l of layout.basil) {
    const [x, y] = pos(l)
    const rot = ((start + l.theta) * 180) / Math.PI + 90
    out += `<g transform="rotate(${f(rot)} ${f(x)} ${f(y)})"><path d="M ${f(x - l.s)} ${f(y)} Q ${f(x)} ${f(y - l.s * 0.8)} ${f(x + l.s)} ${f(y)} Q ${f(x)} ${f(y + l.s * 0.8)} ${f(x - l.s)} ${f(y)} Z" fill="#2f8a3a"/><path d="M ${f(x - l.s * 0.8)} ${f(y)} L ${f(x + l.s * 0.8)} ${f(y)}" stroke="#5cb85c" stroke-width="1.5"/></g>`
  }
  return out
}

function cakeSlice (i: number, count: number): string {
  const inner = R - 20
  let out = `<path d="${sector(i, count, R)}" fill="url(#ff-sponge)" stroke="#b9506f" stroke-width="3" stroke-linejoin="round"/>`
  out += `<path d="${sector(i, count, inner)}" fill="url(#ff-icing)" stroke="#f3b9cb" stroke-width="2" stroke-linejoin="round"/>`
  // copos de nata en el borde
  const a0 = (i / count) * 2 * Math.PI - Math.PI / 2
  const span = (2 * Math.PI) / count
  const dollops = Math.max(1, Math.round(span / ((2 * Math.PI) / 24)))
  const dr = Math.min(11, ((inner - 8) * span) / dollops * 0.36)
  for (let k = 0; k < dollops; k++) {
    const [x, y] = polar(inner - 8, a0 + ((k + 0.5) / dollops) * span)
    out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(dr)}" fill="#ffffff" stroke="#f2bfd0" stroke-width="2"/><circle cx="${f(x - dr * 0.3)}" cy="${f(y - dr * 0.3)}" r="${f(dr * 0.3)}" fill="#fff7fa"/>`
  }
  // fideos de colores
  const sprinkleColors = ['#ffcc33', '#4fc3f7', '#81c784', '#ba68c8', '#ff8a65']
  for (const sp of spotsInSlice(i, count, inner - 22, Math.max(2, Math.round(18 / count)), at => decoSize(count, at, 7), 13)) {
    out += `<rect x="${f(sp.x - sp.s)}" y="${f(sp.y - 1.6)}" width="${f(sp.s * 2)}" height="3.2" rx="1.6" fill="${sprinkleColors[Math.floor(sp.rot) % sprinkleColors.length]}" transform="rotate(${f(sp.rot)} ${f(sp.x)} ${f(sp.y)})"/>`
  }
  // fresa
  const at = (inner - 18) * 0.62
  const size = count === 1 ? 30 : decoSize(count, at, 22)
  const [x, y] = count === 1 ? [C, C] : polar(at, midAngle(i, count))
  out += `<ellipse cx="${f(x + 1.5)}" cy="${f(y + size * 0.25)}" rx="${f(size * 0.85)}" ry="${f(size * 0.95)}" fill="#a1203a" opacity="0.25"/>`
  out += `<path d="M ${f(x)} ${f(y + size)} C ${f(x - size * 1.15)} ${f(y + size * 0.2)} ${f(x - size * 0.9)} ${f(y - size * 0.75)} ${f(x)} ${f(y - size * 0.55)} C ${f(x + size * 0.9)} ${f(y - size * 0.75)} ${f(x + size * 1.15)} ${f(y + size * 0.2)} ${f(x)} ${f(y + size)} Z" fill="url(#ff-berry)"/>`
  for (const [dx, dy] of [[-0.35, -0.1], [0.3, -0.1], [0, 0.2], [-0.25, 0.45], [0.25, 0.45], [0, -0.25]]) {
    out += `<ellipse cx="${f(x + dx * size)}" cy="${f(y + dy * size)}" rx="${f(size * 0.06)}" ry="${f(size * 0.1)}" fill="#ffe08a"/>`
  }
  out += `<path d="M ${f(x - size * 0.6)} ${f(y - size * 0.62)} L ${f(x - size * 0.2)} ${f(y - size * 0.5)} L ${f(x)} ${f(y - size * 0.95)} L ${f(x + size * 0.2)} ${f(y - size * 0.5)} L ${f(x + size * 0.6)} ${f(y - size * 0.62)} L ${f(x + size * 0.15)} ${f(y - size * 0.35)} L ${f(x - size * 0.15)} ${f(y - size * 0.35)} Z" fill="#3f9b45" stroke="#2e7a33" stroke-width="1" stroke-linejoin="round"/>`
  out += `<ellipse cx="${f(x - size * 0.35)}" cy="${f(y - size * 0.15)}" rx="${f(size * 0.14)}" ry="${f(size * 0.28)}" fill="#ffffff" opacity="0.35" transform="rotate(20 ${f(x - size * 0.35)} ${f(y - size * 0.15)})"/>`
  return out
}

/** Degradados de los rellenos temáticos. */
function themeDefs (theme: FigureTheme): string {
  if (theme === 'pizza') {
    return '<defs>' +
      `<radialGradient id="ff-crust" cx="${C}" cy="${C}" r="${R}" gradientUnits="userSpaceOnUse"><stop offset="0.82" stop-color="#e9a54e"/><stop offset="0.93" stop-color="#d48a33"/><stop offset="1" stop-color="#b56c22"/></radialGradient>` +
      `<radialGradient id="ff-cheese" cx="${C}" cy="${C}" r="${R}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffdf6e"/><stop offset="0.85" stop-color="#ffc93c"/><stop offset="1" stop-color="#f4ad2a"/></radialGradient>` +
      '</defs>'
  }
  if (theme === 'cake') {
    return '<defs>' +
      `<radialGradient id="ff-sponge" cx="${C}" cy="${C}" r="${R}" gradientUnits="userSpaceOnUse"><stop offset="0.85" stop-color="#f6a3bd"/><stop offset="1" stop-color="#e07898"/></radialGradient>` +
      `<radialGradient id="ff-icing" cx="${C}" cy="${C}" r="${R}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff2f6"/><stop offset="1" stop-color="#ffcadb"/></radialGradient>` +
      '<linearGradient id="ff-berry" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5c6e"/><stop offset="1" stop-color="#d31f3c"/></linearGradient>' +
      '</defs>'
  }
  if (theme === 'eggs') {
    return '<defs>' +
      '<radialGradient id="ff-egg" cx="0.38" cy="0.3" r="0.75"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#fbf1e1"/><stop offset="1" stop-color="#e4cfae"/></radialGradient>' +
      '<radialGradient id="ff-cup" cx="0.5" cy="0.38" r="0.62"><stop offset="0" stop-color="#9c8458"/><stop offset="0.7" stop-color="#bba273"/><stop offset="1" stop-color="#d8c49a"/></radialGradient>' +
      '<linearGradient id="ff-carton" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6d6b4"/><stop offset="1" stop-color="#cdb88e"/></linearGradient>' +
      '</defs>'
  }
  return ''
}

// ---------- Círculo ----------

function circleCell (i: number, count: number, on: boolean, theme: FigureTheme, color: string): string {
  const empty = `<path d="${sector(i, count, R)}" fill="#f4f4f1" stroke="${STROKE}" stroke-width="4" stroke-dasharray="10 8"/>`
  if (theme === 'plain') {
    return `<path d="${sector(i, count, R)}" fill="${on ? color : EMPTY}" stroke="${STROKE}" stroke-width="6" stroke-linejoin="round"/>`
  }
  if (!on) return empty
  const a = midAngle(i, count)
  if (theme === 'pizza') return pizzaSlice(i, count)
  if (theme === 'cake') return cakeSlice(i, count)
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
  // huevera: hueco de cartón y, si está marcada, un huevo con brillo y sombra
  const cupR = m * 0.4
  let out = `<circle cx="${f(cx)}" cy="${f(cy + 2)}" r="${f(cupR + 3)}" fill="#f1e5cb"/>`
  out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(cupR)}" fill="url(#ff-cup)" stroke="#a88d5c" stroke-width="2"/>`
  if (on) {
    const ew = cupR * 0.74
    const eh = cupR * 0.92
    out += `<ellipse cx="${f(cx + cupR * 0.08)}" cy="${f(cy + cupR * 0.12)}" rx="${f(ew)}" ry="${f(eh * 0.9)}" fill="#6e5a36" opacity="0.35"/>`
    out += `<path d="M ${f(cx)} ${f(cy - eh)} C ${f(cx + ew * 0.7)} ${f(cy - eh)} ${f(cx + ew * 1.25)} ${f(cy + eh * 0.85)} ${f(cx)} ${f(cy + eh * 0.85)} C ${f(cx - ew * 1.25)} ${f(cy + eh * 0.85)} ${f(cx - ew * 0.7)} ${f(cy - eh)} ${f(cx)} ${f(cy - eh)} Z" fill="url(#ff-egg)" stroke="#d9c6a4" stroke-width="1.5"/>`
    out += `<ellipse cx="${f(cx - ew * 0.35)}" cy="${f(cy - eh * 0.45)}" rx="${f(ew * 0.18)}" ry="${f(eh * 0.22)}" fill="#ffffff" opacity="0.9" transform="rotate(-20 ${f(cx - ew * 0.35)} ${f(cy - eh * 0.45)})"/>`
  }
  return out
}

function blockBackground (width: number, height: number, theme: FigureTheme): string {
  if (theme === 'chocolate') return `<rect x="2" y="2" width="${width - 4}" height="${height - 4}" rx="16" fill="#4a230e"/>`
  if (theme === 'bonbons') return `<rect x="3" y="3" width="${width - 6}" height="${height - 6}" rx="18" fill="#b3263a" stroke="#e8c26a" stroke-width="6"/>`
  if (theme === 'eggs') return `<rect x="3" y="6" width="${width - 6}" height="${height - 6}" rx="22" fill="#b39c70"/><rect x="3" y="3" width="${width - 6}" height="${height - 8}" rx="22" fill="url(#ff-carton)" stroke="#a88d5c" stroke-width="3"/>`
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
    if (spec.theme !== 'plain') background = `<circle cx="${C}" cy="${C + 3}" r="${R + 8}" fill="#d9d9d2"/><circle cx="${C}" cy="${C}" r="${R + 8}" fill="#ffffff" stroke="#e2e2dc" stroke-width="2"/>`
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${themeDefs(spec.theme)}${background}${cells.join('')}</svg>`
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

// ---------- Texto alternativo (para poder volver a editar la figura) ----------

const THEME_NAMES: Record<FigureTheme, string> = { plain: '', pizza: 'pizza', cake: 'tarta', orange: 'naranja', chocolate: 'chocolate', bonbons: 'bombones', eggs: 'huevos' }

/** «Fracción 3/8 pizza · fig:circle.pizza.5593dd.8.2.4.11100000»: legible y con
    todo lo necesario para redibujarla (se guarda en el alt de la imagen). */
export function figureAlt (spec: FigureSpec): string {
  const total = totalCells(spec)
  const filled = Array.from({ length: total }, (_, i) => spec.filled[i] === true)
  const name = THEME_NAMES[spec.theme]
  const code = [spec.shape, spec.theme, spec.color.replace('#', ''), spec.parts, spec.rows, spec.cols, filled.map(on => on ? '1' : '0').join('')].join('.')
  return 'Fracción ' + String(filled.filter(Boolean).length) + '/' + String(total) + (name === '' ? '' : ' ' + name) + ' · fig:' + code
}

const ALT_CODE = /fig:(circle|bar|grid)\.([a-z]+)\.([0-9a-f]{3,8})\.(\d+)\.(\d+)\.(\d+)\.([01]+)/i

/** Figura guardada en un alt (null si la imagen no es una figura editable). */
export function parseFigureAlt (alt: unknown): FigureSpec | null {
  if (typeof alt !== 'string') return null
  const m = ALT_CODE.exec(alt)
  if (m === null) return null
  const shape = m[1].toLowerCase() as FigureShape
  const theme = m[2].toLowerCase() as FigureTheme
  if (!themesFor(shape).includes(theme)) return null
  const spec: FigureSpec = { shape, theme, color: '#' + m[3], parts: clampInt(Number(m[4]), 1, 24), rows: clampInt(Number(m[5]), 1, 10), cols: clampInt(Number(m[6]), 1, 10), filled: [] }
  const total = totalCells(spec)
  spec.filled = Array.from({ length: total }, (_, i) => m[7][i] === '1')
  return spec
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
