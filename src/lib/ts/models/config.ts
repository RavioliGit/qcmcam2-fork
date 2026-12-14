import { isNumbers, isStrings } from '../services/types'

export const CONFIG_DEFAULT_COLORS = ['#a8f9f9', '#f9b7d8', '#c5bcf8', '#f8f596']

export interface Config {
  changeOpinion: boolean
  scanAutoStop: boolean
  defaultSlideTime: number
  startMessage: string
  language: string
  defaultColors: string[]
  isCardList: boolean
  isAlphabeticallySorted: boolean
  katexSansSerif: boolean
  // id des sections repliées dans la vue QCM (voir services/sections.ts) : une préférence
  // d'affichage, persistée comme le tri et le mode cartes/liste
  collapsedSections: number[]
  // Réglages de l'écran de démarrage du diaporama (ShowSettings.svelte) : mémorisés
  // pour que l'enseignant n'ait pas à tout reconfigurer à chaque rechargement.
  showMode: 'normal' | 'double' | 'duel'
  showStartMode: 'slider' | 'hidden' | 'appel'
  showCameraMode: 'webcam' | 'smartphone' | 'both'
  showCameraDeviceId: string
  showCameraResolution: string
  showSlidesMode: 'all' | 'extract'
  showSlidesNumber: number
  showOrderQuestions: 'ordered' | 'random'
  showOrderAnswers: 'ordered' | 'random'
  // mode double : réglages du 2e QCM (colonne de droite)
  showSlidesMode2: 'all' | 'extract'
  showSlidesNumber2: number
  showOrderQuestions2: 'ordered' | 'random'
  showOrderAnswers2: 'ordered' | 'random'
  showDuelMode: 'team' | 'relay'
  showDuelRelayDelay: number
  // [fork Primaria] apariencia (ver services/forkSlides.ts). Opcionales en
  // isConfig : une config enregistrée par la version officielle reste valide.
  forkSlideTheme: 'classic' | 'primaria'
  forkSlideTextScale: number
  forkSlideDark: boolean
  forkSlideShapes: boolean
  forkShapesV2: boolean
  forkEditorDark: boolean
  forkDark: boolean
  forkResults: boolean
  forkAutoFraction: boolean
  forkTimerMusic: boolean
  forkTimerMusicStyle: 'calm' | 'musicbox' | 'adventure' | 'clock' | 'show'
  forkTimeUpReveal: boolean
  forkVoteSound: boolean
  forkCalibration: boolean
}
export function isConfig (obj: unknown): obj is Config {
  if (obj == null || typeof obj !== 'object') return false
  return 'changeOpinion' in obj && typeof obj.changeOpinion === 'boolean' &&
    'scanAutoStop' in obj && typeof obj.scanAutoStop === 'boolean' &&
    'defaultSlideTime' in obj && typeof obj.defaultSlideTime === 'number' &&
    'startMessage' in obj && typeof obj.startMessage === 'string' &&
    'language' in obj && typeof obj.language === 'string' &&
    'defaultColors' in obj && isStrings(obj.defaultColors) &&
    'isCardList' in obj && typeof obj.isCardList === 'boolean' &&
    'isAlphabeticallySorted' in obj && typeof obj.isAlphabeticallySorted === 'boolean' &&
    'katexSansSerif' in obj && typeof obj.katexSansSerif === 'boolean' &&
    'collapsedSections' in obj && isNumbers(obj.collapsedSections) &&
    'showMode' in obj && typeof obj.showMode === 'string' &&
    'showStartMode' in obj && typeof obj.showStartMode === 'string' &&
    'showCameraMode' in obj && typeof obj.showCameraMode === 'string' &&
    'showCameraDeviceId' in obj && typeof obj.showCameraDeviceId === 'string' &&
    'showCameraResolution' in obj && typeof obj.showCameraResolution === 'string' &&
    'showSlidesMode' in obj && typeof obj.showSlidesMode === 'string' &&
    'showSlidesNumber' in obj && typeof obj.showSlidesNumber === 'number' &&
    'showOrderQuestions' in obj && typeof obj.showOrderQuestions === 'string' &&
    'showOrderAnswers' in obj && typeof obj.showOrderAnswers === 'string' &&
    'showSlidesMode2' in obj && typeof obj.showSlidesMode2 === 'string' &&
    'showSlidesNumber2' in obj && typeof obj.showSlidesNumber2 === 'number' &&
    'showOrderQuestions2' in obj && typeof obj.showOrderQuestions2 === 'string' &&
    'showOrderAnswers2' in obj && typeof obj.showOrderAnswers2 === 'string' &&
    'showDuelMode' in obj && typeof obj.showDuelMode === 'string' &&
    'showDuelRelayDelay' in obj && typeof obj.showDuelRelayDelay === 'number'
}
export function isConfigs (obj: unknown): obj is Config[] {
  if (obj == null || !Array.isArray(obj)) return false
  return obj.every(isConfig)
}
export const emptyConfig: Config = {
  changeOpinion: true,
  scanAutoStop: true,
  startMessage: '',
  language: 'fr',
  defaultSlideTime: 15,
  defaultColors: [...CONFIG_DEFAULT_COLORS],
  isCardList: true,
  isAlphabeticallySorted: false,
  katexSansSerif: false,
  collapsedSections: [],
  showMode: 'normal',
  showStartMode: 'slider',
  showCameraMode: 'webcam',
  showCameraDeviceId: '',
  showCameraResolution: 'max',
  showSlidesMode: 'all',
  showSlidesNumber: 3,
  showOrderQuestions: 'ordered',
  showOrderAnswers: 'ordered',
  showSlidesMode2: 'all',
  showSlidesNumber2: 3,
  showOrderQuestions2: 'ordered',
  showOrderAnswers2: 'ordered',
  showDuelMode: 'team',
  showDuelRelayDelay: 3,
  forkSlideTheme: 'primaria',
  forkSlideTextScale: 1,
  forkSlideDark: false,
  // [fork] formas ▲●■◆ desactivadas por defecto; forkShapesV2 marca que el valor
  // guardado ya es de después de este cambio (el antiguo «true» por defecto se ignora)
  forkSlideShapes: false,
  forkShapesV2: true,
  forkEditorDark: false,
  forkDark: false,
  forkResults: true,
  forkAutoFraction: true,
  forkTimerMusic: true,
  forkTimerMusicStyle: 'calm',
  forkTimeUpReveal: true,
  forkVoteSound: true,
  forkCalibration: true
}
