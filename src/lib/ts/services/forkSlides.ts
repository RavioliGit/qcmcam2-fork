// [fork Primaria] Apariencia de las diapositivas: tema, escala de texto, fondo
// oscuro y formas junto a las letras. Solo afecta a la presentación (clases CSS
// en el contenedor, ver styles/fork-slides.css); no cambia el formato de los
// cuestionarios, que siguen siendo compatibles con la web oficial.
import type { Config } from '../models/config'
import { textToQuestionWidthFactor } from './qcm'

export const FORK_SLIDE_CLASSES = ['fork-theme-primaria', 'fork-slide-dark', 'fork-shapes'] as const

export const TEXT_SCALE_MIN = 0.7
export const TEXT_SCALE_MAX = 1.6

export function clampTextScale (value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, value))
}

export function slideThemeClasses (config: Config): string[] {
  const classes: string[] = []
  if (config.forkSlideTheme === 'primaria') {
    classes.push('fork-theme-primaria')
    if (config.forkSlideShapes) classes.push('fork-shapes')
  }
  if (config.forkSlideDark) classes.push('fork-slide-dark')
  return classes
}

/** Aplica (o retira) las clases del tema a un contenedor de diapositivas. */
export function applySlideTheme (element: Element | null, config: Config): void {
  if (element === null) return
  element.classList.remove(...FORK_SLIDE_CLASSES)
  element.classList.add(...slideThemeClasses(config))
}

/** Tamaño de letra base de una diapositiva 4:3 que cabe en la caja dada. */
export function slideFontSize (box: { width: number, height: number }, textScale: number): number {
  const width = Math.min(box.width - 40, (box.height - 60) * 4 / 3)
  return Math.max(4, width / textToQuestionWidthFactor) * clampTextScale(textScale)
}
