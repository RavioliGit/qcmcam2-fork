// [fork Primaria] Temporizador de las preguntas: número de segundos visible sobre
// la barra y una música de cuenta atrás «de concurso» generada con Web Audio (sin
// archivos ni servicios externos) que se acelera a los 15 s y otra vez a los 5 s.

/** Coloca/actualiza el número de segundos restantes junto a la barra. */
export function updateTimerNumber (container: Element | null, secondsLeft: number): void {
  if (container === null) return
  let badge = container.querySelector(':scope > .fork-timer-number')
  if (badge === null) {
    badge = document.createElement('div')
    badge.className = 'fork-timer-number'
    container.appendChild(badge)
  }
  const value = String(Math.max(0, Math.ceil(secondsLeft)))
  if (badge.textContent !== value) badge.textContent = value
  badge.classList.toggle('is-hurry', secondsLeft <= 15)
  badge.classList.toggle('is-last', secondsLeft <= 5)
}

// Bucle de 8 pasos: bajo + arpegio en La menor, alegre y algo tenso.
const BASS = [45, 45, 52, 52, 48, 48, 50, 52]
const LEAD = [69, 72, 76, 72, 67, 71, 74, 76]

let ctx: AudioContext | null = null
let timer: number | null = null
let step = 0
let endAt = 0

function midiToHz (note: number): number { return 440 * Math.pow(2, (note - 69) / 12) }

function blip (frequency: number, when: number, length: number, type: OscillatorType, volume: number): void {
  if (ctx === null) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = frequency
  gain.gain.setValueAtTime(volume, when)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(when)
  osc.stop(when + length + 0.02)
}

function tick (): void {
  if (ctx === null) return
  const left = (endAt - Date.now()) / 1000
  if (left <= 0) { stopTimerMusic(); return }
  const beat = left <= 5 ? 0.13 : left <= 15 ? 0.19 : 0.27
  const now = ctx.currentTime + 0.01
  const i = step % BASS.length
  blip(midiToHz(BASS[i]), now, beat * 0.9, 'triangle', 0.16)
  blip(midiToHz(LEAD[i] + (left <= 5 ? 12 : 0)), now, beat * 0.6, 'square', 0.035)
  if (left <= 5 && i % 2 === 0) blip(1800, now, 0.03, 'square', 0.03)
  step++
  timer = window.setTimeout(tick, beat * 1000)
}

/** Empieza la música para una pregunta de `seconds` segundos. */
export function startTimerMusic (seconds: number): void {
  stopTimerMusic()
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { ctx = null; return }
  endAt = Date.now() + seconds * 1000
  step = 0
  tick()
}

export function stopTimerMusic (): void {
  if (timer !== null) { clearTimeout(timer); timer = null }
}

/** Sonido corto de «¡tiempo!». */
export function playTimeUp (): void {
  if (ctx === null) return
  const now = ctx.currentTime + 0.01
  blip(midiToHz(81), now, 0.18, 'square', 0.06)
  blip(midiToHz(76), now + 0.18, 0.18, 'square', 0.06)
  blip(midiToHz(69), now + 0.36, 0.45, 'square', 0.06)
}

/** [fork Primaria] «Ding» corto cuando se registra la respuesta de un alumno. */
export function playVoteSound (): void {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime + 0.01
    blip(midiToHz(84), now, 0.07, 'sine', 0.12)
    blip(midiToHz(91), now + 0.06, 0.12, 'sine', 0.1)
  } catch {
    // sin audio disponible: no pasa nada
  }
}
