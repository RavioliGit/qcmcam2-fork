// Réglages persistés des pages « QCMCam anonyme » (anonyme.html et
// anonyme-scan.html). Volontairement en localStorage brut plutôt que dans le
// store `config` + Dexie de l'appli enseignant : ces pages sont des points
// d'entrée séparés (cf. vite.config.ts) qui ne doivent tirer ni storage.ts ni
// store.ts dans leur bundle — même contrainte que la page élève, qui persiste
// déjà sa langue de la même façon (EleveApp.svelte).
//
// Une clé par réglage, préfixée `qcmcam2-anonyme-` : lisible et inspectable
// dans les devtools, et pas de migration à écrire quand un réglage s'ajoute.
// Toute lecture passe par une garde (jamais de `as` sur du localStorage : son
// contenu est de la saisie utilisateur comme une autre).
import { LOCALES, detectLocale, type Locale } from './i18n'

export interface AnonymeSettings {
  locale: Locale
  /** true : les numéros de carte ne sont affichés ni dans la grille ni sur l'image */
  anonymous: boolean
  participants: number
  /** 0 : les résultats sont oubliés à chaque question (pas d'historique) */
  questionCount: number
  /** '' = aucune caméra choisie pour l'instant */
  cameraDeviceId: string
  /** 'max' ou 'LARGEURxHAUTEUR' (cf. RESOLUTION_PRESETS, camera.ts) */
  cameraResolution: string
}

export const PARTICIPANTS_MIN = 1
export const PARTICIPANTS_MAX = 200
export const QUESTIONS_MIN = 0
export const QUESTIONS_MAX = 100

const KEYS: Record<keyof AnonymeSettings, string> = {
  locale: 'qcmcam2-anonyme-locale',
  anonymous: 'qcmcam2-anonyme-anonymous',
  participants: 'qcmcam2-anonyme-participants',
  questionCount: 'qcmcam2-anonyme-questions',
  cameraDeviceId: 'qcmcam2-anonyme-camera-device',
  cameraResolution: 'qcmcam2-anonyme-camera-resolution'
}

/** Astuce « ajouter à l'écran d'accueil » de la page smartphone, déjà refusée une fois */
export const SHORTCUT_HINT_DISMISSED_KEY = 'qcmcam2-anonyme-scan-hint-dismissed'
/** Posé après le premier getUserMedia réussi : sert de repli à navigator.permissions */
export const CAMERA_GRANTED_KEY = 'qcmcam2-anonyme-camera-granted'

export const ANONYME_DEFAULTS: AnonymeSettings = {
  locale: 'fr',
  anonymous: false,
  participants: 30,
  questionCount: 1,
  cameraDeviceId: '',
  cameraResolution: 'max'
}

function readRaw (key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch (e) {
    // Navigation privée verrouillée / stockage désactivé : on tourne sans
    // persistance plutôt que de planter au chargement.
    return null
  }
}

function writeRaw (key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (e) { /* cf. readRaw */ }
}

function readLocale (): Locale {
  const raw = readRaw(KEYS.locale)
  const match = LOCALES.find((l) => l.code === raw)
  // Pas de langue mémorisée : celle du navigateur, comme au premier lancement
  // de l'appli enseignant (App.svelte).
  return match?.code ?? detectLocale()
}

function readBounded (key: string, fallback: number, min: number, max: number): number {
  const raw = readRaw(key)
  // Rien de mémorisé : surtout pas Number(null), qui vaut 0 et passe le test
  // Number.isFinite — la valeur par défaut serait alors écrasée par la borne
  // basse (1 participant, 0 question).
  if (raw === null || raw.trim() === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function loadAnonymeSettings (): AnonymeSettings {
  return {
    locale: readLocale(),
    anonymous: readRaw(KEYS.anonymous) === '1',
    participants: readBounded(KEYS.participants, ANONYME_DEFAULTS.participants, PARTICIPANTS_MIN, PARTICIPANTS_MAX),
    questionCount: readBounded(KEYS.questionCount, ANONYME_DEFAULTS.questionCount, QUESTIONS_MIN, QUESTIONS_MAX),
    cameraDeviceId: readRaw(KEYS.cameraDeviceId) ?? ANONYME_DEFAULTS.cameraDeviceId,
    cameraResolution: readRaw(KEYS.cameraResolution) ?? ANONYME_DEFAULTS.cameraResolution
  }
}

export function saveAnonymeSetting<K extends keyof AnonymeSettings> (key: K, value: AnonymeSettings[K]): void {
  if (typeof value === 'boolean') writeRaw(KEYS[key], value ? '1' : '0')
  else writeRaw(KEYS[key], String(value))
}

export function readFlag (key: string): boolean {
  return readRaw(key) === '1'
}

export function writeFlag (key: string, value: boolean): void {
  writeRaw(key, value ? '1' : '0')
}
