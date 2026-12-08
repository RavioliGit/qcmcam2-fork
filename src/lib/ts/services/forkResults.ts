// [fork Primaria] Resultados «estilo concurso»: gráfico de barras al revelar la
// respuesta correcta y podio final con los nombres. Solo lee los votos ya
// registrados (models/votes.ts); no toca la detección de tarjetas ni guarda nada.
import type Votes from '../models/votes'
import type Question from '../models/question'
import type Group from '../models/group'
import { t } from './i18n'

const LETTERS = ['A', 'B', 'C', 'D']
const PRIMARIA_COLORS = ['#1d5fd1', '#d9640b', '#b8237a', '#f2c200']
const CLASSIC_COLORS = ['#3e7bd6', '#e07b24', '#9b4dca', '#e3b505']

export interface Distribution {
  /** votos por letra (una persona puede marcar varias en respuesta múltiple) */
  counts: number[]
  /** personas que han respondido */
  voters: number
  /** personas cuya respuesta coincide exactamente con la correcta */
  correct: number
  good: string[]
}

function sameLetters (a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const sorted = [...b].sort()
  return [...a].sort().every((letter, i) => letter === sorted[i])
}

export function answerDistribution (votesList: Votes[], questionIndex: number, question: Question): Distribution {
  const good = question.getGoodAnswer().map(i => LETTERS[i])
  const counts = question.answers.map(() => 0)
  let voters = 0
  let correct = 0
  for (const votes of votesList) {
    for (const markerId in votes.markersAnswers) {
      const record = votes.markersAnswers[markerId][questionIndex]
      if (record === undefined || record.value.length === 0) continue
      voters++
      for (const letter of record.value) {
        const i = LETTERS.indexOf(letter)
        if (i >= 0 && i < counts.length) counts[i]++
      }
      if (good.length > 0 && sameLetters(record.value, good)) correct++
    }
  }
  return { counts, voters, correct, good }
}

export function answerColors (theme: 'primaria' | 'classic', coloredWith?: string[]): string[] {
  if (coloredWith !== undefined) return coloredWith
  return theme === 'primaria' ? PRIMARIA_COLORS : CLASSIC_COLORS
}

function el<K extends keyof HTMLElementTagNameMap> (tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** Panel con el porcentaje de aciertos y una barra vertical por respuesta. */
export function buildResultsPanel (dist: Distribution, colors: string[]): HTMLElement {
  const panel = el('div', 'fork-results')
  const headline = el('div', 'fork-results-headline')
  if (dist.voters === 0) {
    headline.textContent = t('fork.results.noVotes')
  } else if (dist.good.length === 0) {
    headline.textContent = t('fork.results.voters').replace('{n}', String(dist.voters))
  } else {
    const percent = Math.round(dist.correct / dist.voters * 100)
    const big = el('span', 'fork-results-percent', String(percent) + ' %')
    headline.appendChild(big)
    headline.appendChild(document.createTextNode(' ' + t('fork.results.correct')
      .replace('{correct}', String(dist.correct))
      .replace('{n}', String(dist.voters))))
  }
  panel.appendChild(headline)

  const chart = el('div', 'fork-results-chart')
  const max = Math.max(1, ...dist.counts)
  dist.counts.forEach((count, i) => {
    const letter = LETTERS[i]
    const isGood = dist.good.includes(letter)
    const column = el('div', 'fork-results-column' + (isGood ? ' is-good' : (dist.good.length > 0 ? ' is-bad' : '')))
    column.style.setProperty('--fork-bar-color', colors[i] ?? '#888')
    const percent = dist.voters > 0 ? Math.round(count / dist.voters * 100) : 0
    column.appendChild(el('div', 'fork-results-value', String(percent) + ' %'))
    column.appendChild(el('div', 'fork-results-count', String(count)))
    const track = el('div', 'fork-results-track')
    const bar = el('div', 'fork-results-bar')
    bar.dataset.height = String(Math.max(count / max * 100, count > 0 ? 6 : 2))
    track.appendChild(bar)
    column.appendChild(track)
    column.appendChild(el('div', 'fork-results-letter', letter + (isGood ? ' ✓' : '')))
    chart.appendChild(column)
  })
  panel.appendChild(chart)
  growBars(panel)
  return panel
}

// las barras nacen a 0 y crecen (transición CSS) una vez en el DOM
function growBars (root: HTMLElement): void {
  setTimeout(() => {
    root.querySelectorAll<HTMLElement>('[data-height]').forEach(bar => {
      bar.style.height = String(bar.dataset.height) + '%'
    })
  }, 50)
}

export interface Ranked {
  name: string
  score: number
  rank: number
}

/** Nombre corto para proyectar: nombre + inicial del apellido. */
function displayName (firstname: string, name: string): string {
  const first = firstname.trim()
  const last = name.trim()
  if (first === '') return last
  return last === '' ? first : first + ' ' + last.charAt(0).toUpperCase() + '.'
}

/** Aciertos por alumno (respuesta exacta), ordenados; los empates comparten puesto. */
export function rankStudents (votes: Votes, questions: Question[], group: Group): Ranked[] {
  const goods = questions.map(q => q.getGoodAnswer().map(i => LETTERS[i]))
  const list: Array<{ name: string, score: number }> = []
  for (const markerId in votes.markersAnswers) {
    const student = group.getStudentById(Number(markerId))
    if (student === undefined) continue
    let score = 0
    let answered = false
    for (const [qIndex, record] of Object.entries(votes.markersAnswers[markerId])) {
      if (record.value.length === 0) continue
      answered = true
      const good = goods[Number(qIndex)]
      if (good !== undefined && good.length > 0 && sameLetters(record.value, good)) score++
    }
    if (answered) list.push({ name: displayName(student.firstname, student.name), score })
  }
  list.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
  const ranked: Ranked[] = []
  list.forEach((entry, i) => {
    // puestos «densos» (1, 2, 2, 3…): con empates el podio sigue teniendo 3 escalones
    const rank = i === 0 ? 1 : (entry.score === list[i - 1].score ? ranked[i - 1].rank : ranked[i - 1].rank + 1)
    ranked.push({ ...entry, rank })
  })
  return ranked
}

/** Podio de los tres primeros puestos (con empates) y la media de la clase. */
export function buildPodium (ranked: Ranked[], questionCount: number, fireworks: () => HTMLElement): HTMLElement {
  const root = el('div', 'fork-podium')
  root.appendChild(el('div', 'fork-podium-title', t('fork.results.podiumTitle')))
  if (ranked.length === 0) {
    root.appendChild(el('div', 'fork-podium-empty', t('fork.results.noVotes')))
    return root
  }
  const stage = el('div', 'fork-podium-stage')
  // orden visual clásico: 2.º · 1.º · 3.º
  for (const place of [2, 1, 3]) {
    const people = ranked.filter(r => r.rank === place)
    if (people.length === 0) continue
    const column = el('div', 'fork-podium-column fork-podium-' + String(place))
    if (place === 1) column.appendChild(el('div', 'fork-podium-crown', '👑'))
    const names = el('div', 'fork-podium-names')
    for (const person of people.slice(0, 4)) names.appendChild(el('div', 'fork-podium-name', person.name))
    if (people.length > 4) names.appendChild(el('div', 'fork-podium-name fork-podium-more', '+' + String(people.length - 4)))
    column.appendChild(names)
    column.appendChild(el('div', 'fork-podium-score', String(people[0].score) + ' / ' + String(questionCount)))
    const step = el('div', 'fork-podium-step')
    step.dataset.height = String(place === 1 ? 52 : place === 2 ? 38 : 26)
    step.appendChild(el('span', 'fork-podium-place', String(place)))
    column.appendChild(step)
    if (place === 1) column.appendChild(fireworks())
    stage.appendChild(column)
  }
  root.appendChild(stage)
  const total = ranked.reduce((sum, r) => sum + r.score, 0)
  const average = questionCount > 0 ? Math.round(total / (ranked.length * questionCount) * 100) : 0
  root.appendChild(el('div', 'fork-podium-average', t('fork.results.classAverage').replace('{p}', String(average))))
  growBars(root)
  return root
}
