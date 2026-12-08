// [fork Primaria] Miniaturas de diapositiva: la pregunta se dibuja con el mismo
// marcado y tema que en la presentación (como QuestionPreview), en un lienzo
// virtual de 800×600 que se escala al ancho disponible. Lo usan el panel de
// diapositivas del editor y las tarjetas de «Cuestionarios».
import type { Config } from '../models/config'
import { renderLatex } from './katex'
import { slideThemeClasses, slideFontSize } from './forkSlides'

export interface ThumbQuestion {
  content: string
  displayMode: string
  type: string
  textSize: number
  answers: Array<{ content: string, isCorrect: boolean }>
}

const W = 800
const H = 600
let counter = 0

export function renderSlideThumb (host: HTMLElement, question: ThumbQuestion | undefined, config: Config, colored = true): void {
  host.innerHTML = ''
  host.classList.add('fork-thumb')
  const frame = document.createElement('div')
  frame.className = ['fork-thumb-frame', 'qcm-container', ...slideThemeClasses(config), colored ? 'colored' : ''].join(' ').trim()
  frame.id = 'fork-thumb-' + String(++counter)
  const slide = document.createElement('div')
  slide.className = 'fork-thumb-slide'
  slide.style.width = W + 'px'
  slide.style.height = H + 'px'
  slide.style.fontSize = String(slideFontSize({ width: W + 40, height: H + 60 }, config.forkSlideTextScale)) + 'px'
  if (question !== undefined) {
    const q = document.createElement('div')
    q.className = 'question ' + question.displayMode
    if (!isNaN(question.textSize)) q.style.fontSize = String(question.textSize) + 'em'
    if (question.answers.length === 0) q.classList.add('info-slide')
    const header = document.createElement('header')
    header.className = 'question-content ' + question.type
    const headerDiv = document.createElement('div')
    headerDiv.innerHTML = question.content
    header.appendChild(headerDiv)
    const answers = document.createElement('ol')
    answers.className = 'answers ' + question.type
    for (const answer of question.answers) {
      const li = document.createElement('li')
      li.className = 'answer ' + question.type
      li.innerHTML = answer.content === '' ? '<p>&nbsp;</p>' : answer.content
      answers.appendChild(li)
    }
    q.append(header, answers)
    slide.appendChild(q)
  }
  frame.appendChild(slide)
  host.appendChild(frame)
  fitThumb(host)
  if (host.isConnected) renderLatex(frame.id, { sansSerif: config.katexSansSerif })
  else requestAnimationFrame(() => { renderLatex(frame.id, { sansSerif: config.katexSansSerif }) })
}

/** Ajusta la escala al ancho actual del contenedor. */
export function fitThumb (host: HTMLElement): void {
  const slide = host.querySelector<HTMLElement>('.fork-thumb-slide')
  if (slide === null) return
  const width = host.clientWidth
  if (width === 0) return
  slide.style.transform = `scale(${width / W})`
}

let observer: ResizeObserver | undefined
/** Mantiene la escala al cambiar el tamaño (una sola instancia de ResizeObserver). */
export function watchThumb (host: HTMLElement): () => void {
  if (typeof ResizeObserver === 'undefined') return () => {}
  observer ??= new ResizeObserver(entries => {
    for (const entry of entries) fitThumb(entry.target as HTMLElement)
  })
  observer.observe(host)
  return () => { observer?.unobserve(host) }
}
