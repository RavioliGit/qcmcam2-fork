// [fork Primaria] Temporizador de las preguntas: número de segundos visible sobre
// la barra y una música de cuenta atrás «de concurso» generada con Web Audio (sin
// archivos ni servicios externos) que se acelera a los 15 s y otra vez a los 5 s.
// Hay varios estilos (ver TimerMusicStyle).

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

// Estilos de música (Ajustes ⚙ → Diapositivas). Todos se aceleran a los 15 s y
// otra vez a los 5 s. Sonidos suaves (seno/triángulo con ataque corto) y un
// filtro paso bajo común para que nada resulte estridente.
export type TimerMusicStyle = 'calm' | 'musicbox' | 'adventure' | 'clock' | 'show'
export const TIMER_MUSIC_STYLES: TimerMusicStyle[] = ['calm', 'musicbox', 'adventure', 'clock', 'show']
export function isTimerMusicStyle (value: unknown): value is TimerMusicStyle {
  return typeof value === 'string' && (TIMER_MUSIC_STYLES as string[]).includes(value)
}

let ctx: AudioContext | null = null
let master: AudioNode | null = null
let timer: number | null = null
let step = 0
let endAt = 0
let style: TimerMusicStyle = 'calm'

function midiToHz (note: number): number { return 440 * Math.pow(2, (note - 69) / 12) }

function output (): AudioNode | null {
  if (ctx === null) return null
  if (master === null) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 3800
    const gain = ctx.createGain()
    gain.gain.value = 0.9
    filter.connect(gain).connect(ctx.destination)
    master = filter
  }
  return master
}

function blip (frequency: number, when: number, length: number, type: OscillatorType, volume: number, attack = 0.006): void {
  const out = output()
  if (ctx === null || out === null) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = frequency
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.linearRampToValueAtTime(volume, when + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(attack + 0.02, length))
  osc.connect(gain).connect(out)
  osc.start(when)
  osc.stop(when + length + 0.05)
}

/** Duración de un paso según el tiempo que queda. */
const tempo = (left: number, slow: number, mid: number, fast: number): number => left <= 5 ? fast : left <= 15 ? mid : slow

type Pattern = (i: number, left: number, now: number) => number

// Tranquila: arpegio pentatónico de marimba con un bajo suave cada cuatro pasos
const CALM = [60, 64, 67, 72, 69, 67, 64, 62]
const calm: Pattern = (i, left, now) => {
  const beat = tempo(left, 0.42, 0.32, 0.23)
  const note = CALM[i % CALM.length]
  blip(midiToHz(note), now, beat * 2.2, 'sine', 0.07)
  blip(midiToHz(note + 12), now, beat * 0.8, 'sine', 0.012)
  if (i % 4 === 0) blip(midiToHz(i % 8 === 0 ? 48 : 43), now, beat * 3.5, 'sine', 0.06, 0.02)
  if (left <= 5 && i % 2 === 0) blip(midiToHz(84), now, 0.15, 'sine', 0.025)
  return beat
}

// Caja de música: melodía original aguda con notas largas
const MUSICBOX = [76, 79, 84, 83, 79, 76, 74, 72, 74, 76, 79, 76, 72, 74, 72, 67]
const musicbox: Pattern = (i, left, now) => {
  const beat = tempo(left, 0.36, 0.28, 0.2)
  const note = MUSICBOX[i % MUSICBOX.length]
  blip(midiToHz(note), now, 1.3, 'sine', 0.06, 0.003)
  blip(midiToHz(note + 12), now, 0.45, 'sine', 0.014, 0.003)
  if (i % 8 === 0) blip(midiToHz(note - 24), now, 1.6, 'sine', 0.04, 0.01)
  return beat
}

// Aventura: acordes de fondo (La m – Fa – Do – Sol) con un bajo que camina
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]
const adventure: Pattern = (i, left, now) => {
  const beat = tempo(left, 0.34, 0.26, 0.18)
  const chord = CHORDS[Math.floor(i / 8) % CHORDS.length]
  if (i % 8 === 0) for (const n of chord) blip(midiToHz(n), now, beat * 8, 'sine', 0.022, 0.35)
  const bass = chord[0] - 12 + (i % 2 === 1 ? 7 : 0)
  blip(midiToHz(bass), now, beat * 0.85, 'triangle', 0.08, 0.01)
  if (i % 4 === 2) blip(midiToHz(chord[2] + 12), now, beat * 1.5, 'sine', 0.03)
  if (left <= 5) blip(midiToHz(chord[0] + 24), now, 0.12, 'sine', 0.025)
  return beat
}

// Reloj: tic-tac de bloque de madera
const clock: Pattern = (i, left, now) => {
  const beat = tempo(left, 0.5, 0.5, 0.25)
  const hurry = left <= 5 ? 1.25 : 1
  blip((i % 2 === 0 ? 1250 : 940) * hurry, now, 0.045, 'triangle', left <= 15 ? 0.09 : 0.07, 0.002)
  blip((i % 2 === 0 ? 2500 : 1880) * hurry, now, 0.02, 'sine', 0.02, 0.001)
  return beat
}

// Concurso: el estilo original, más suave (triángulo en lugar de onda cuadrada)
const BASS = [45, 45, 52, 52, 48, 48, 50, 52]
const LEAD = [69, 72, 76, 72, 67, 71, 74, 76]
const show: Pattern = (i, left, now) => {
  const beat = tempo(left, 0.27, 0.19, 0.13)
  const k = i % BASS.length
  blip(midiToHz(BASS[k]), now, beat * 0.9, 'triangle', 0.11)
  blip(midiToHz(LEAD[k] + (left <= 5 ? 12 : 0)), now, beat * 0.6, 'triangle', 0.035)
  if (left <= 5 && k % 2 === 0) blip(1500, now, 0.03, 'sine', 0.02)
  return beat
}

const PATTERNS: Record<TimerMusicStyle, Pattern> = { calm, musicbox, adventure, clock, show }

function tick (): void {
  if (ctx === null) return
  const left = (endAt - Date.now()) / 1000
  if (left <= 0) { stopTimerMusic(); return }
  const beat = PATTERNS[style](step, left, ctx.currentTime + 0.01)
  step++
  timer = window.setTimeout(tick, beat * 1000)
}

/** Empieza la música para una pregunta de `seconds` segundos. */
export function startTimerMusic (seconds: number, musicStyle: TimerMusicStyle = 'calm'): void {
  stopTimerMusic()
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { ctx = null; return }
  style = isTimerMusicStyle(musicStyle) ? musicStyle : 'calm'
  endAt = Date.now() + seconds * 1000
  step = 0
  tick()
}

/** Muestra de un estilo en Ajustes: 9 s que pasan por las tres velocidades. */
export function previewTimerMusic (musicStyle: TimerMusicStyle): void {
  startTimerMusic(9, musicStyle)
  window.setTimeout(() => { if (timer === null) playTimeUp(musicStyle) }, 9100)
}

export function stopTimerMusic (): void {
  if (timer !== null) { clearTimeout(timer); timer = null }
}

/** Sonido corto de «¡tiempo!». */
export function playTimeUp (musicStyle: TimerMusicStyle = style): void {
  if (ctx === null) return
  const now = ctx.currentTime + 0.01
  if (musicStyle === 'clock') {
    for (let k = 0; k < 3; k++) blip(1760, now + k * 0.16, 0.12, 'sine', 0.06)
    return
  }
  const wave: OscillatorType = musicStyle === 'show' ? 'triangle' : 'sine'
  blip(midiToHz(81), now, 0.25, wave, 0.07)
  blip(midiToHz(76), now + 0.18, 0.25, wave, 0.07)
  blip(midiToHz(72), now + 0.36, 0.6, wave, 0.07)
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
