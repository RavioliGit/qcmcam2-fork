// Couche fine au-dessus de camera.ts pour la page anonyme : rend persistants
// deux réglages que le service d'origine ne conserve pas (ou mal).
//
//   - Caméra : camera.ts mémorise un INDEX dans la liste renvoyée par
//     enumerateDevices() (localStorage.camera, cf. getVideoDevices) — or cet
//     ordre change dès qu'on branche ou débranche une webcam USB, et le choix
//     restauré désigne alors une autre caméra. On mémorise donc le deviceId,
//     qu'on retraduit en index après chaque detect().
//   - Résolution : preferredResolution est une simple variable de module de
//     camera.ts, perdue à chaque rechargement de page.
//
// Effet de bord assumé : camera.setSource() réécrit aussi localStorage.camera,
// clé partagée avec l'appli enseignant. Sans conséquence en pratique (même
// machine, même caméra physique), mais à savoir.
import camera, { RESOLUTION_PRESETS } from './camera'
import { saveAnonymeSetting } from './anonymeSettings'

/** Valeur du select correspondant à « résolution native maximale » */
export const RESOLUTION_MAX = 'max'

let devices: Array<[string, string, number]> = []

function resolutionValue (width: number, height: number): string {
  return String(width) + 'x' + String(height)
}

/** 'LARGEURxHAUTEUR' -> dimensions, undefined pour 'max' ou une valeur inconnue */
function parseResolution (value: string): { width: number, height: number } | undefined {
  const [width, height] = value.split('x').map(Number)
  if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined
  return { width, height }
}

/**
 * Liste les caméras et sélectionne celle mémorisée si elle est toujours là.
 * Renvoie la liste (deviceId, libellé, index) telle que produite par camera.ts,
 * ou un tableau vide si la détection a échoué.
 *
 * Note : camera.detect() affiche une alert() bloquante s'il ne trouve aucune
 * caméra (camera.ts, getVideoDevices) — comportement hérité, pas contourné ici
 * pour ne pas diverger de l'appli enseignant.
 */
export async function initAnonymeCamera (deviceId: string): Promise<Array<[string, string, number]>> {
  const detected = await camera.detect()
  devices = typeof detected === 'string' ? [] : detected
  if (deviceId !== '') selectCamera(deviceId)
  return devices
}

/** Sélectionne une caméra par son deviceId et mémorise ce choix. */
export function selectCamera (deviceId: string): void {
  const found = devices.find(([id]) => id === deviceId)
  if (found === undefined) return
  camera.setSource(found[2])
  saveAnonymeSetting('cameraDeviceId', deviceId)
}

/** deviceId de la caméra actuellement sélectionnée dans camera.ts, '' si aucune. */
export function currentDeviceId (): string {
  const saved = Number(localStorage?.camera)
  if (!Number.isFinite(saved)) return devices[0]?.[0] ?? ''
  return devices[saved]?.[0] ?? devices[0]?.[0] ?? ''
}

/**
 * Applique et mémorise une résolution. À appeler AVANT camera.start() : passé
 * ce point, c'est maximizeResolution() qui impose la résolution native maximale
 * (camera.ts, start).
 */
export function selectResolution (value: string): void {
  const parsed = value === RESOLUTION_MAX ? undefined : parseResolution(value)
  if (parsed === undefined) camera.useMaxResolution()
  else camera.setPreferredResolution(parsed.width, parsed.height)
  saveAnonymeSetting('cameraResolution', parsed === undefined ? RESOLUTION_MAX : value)
}

/** Valeur de select correspondant à la résolution actuellement demandée. */
export function currentResolutionValue (): string {
  const preferred = camera.getPreferredResolution()
  if (preferred === null) return RESOLUTION_MAX
  return resolutionValue(preferred.width, preferred.height)
}

export interface ResolutionChoice {
  value: string
  label: string
}

/**
 * Choix proposés dans le select : « maximale » plus les presets réellement
 * supportés par la caméra ouverte (camera.testResolutions). Avant tout test,
 * seule l'option maximale est proposée.
 */
export function resolutionChoices (maxLabel: string): ResolutionChoice[] {
  const choices: ResolutionChoice[] = [{ value: RESOLUTION_MAX, label: maxLabel }]
  const tested = camera.resolutionTestResults
  const presets = tested.length > 0 ? tested.filter((r) => r.supported) : []
  for (const preset of presets.length > 0 ? presets : []) {
    choices.push({ value: resolutionValue(preset.width, preset.height), label: preset.label })
  }
  // Aucun test encore effectué : proposer quand même les presets standards
  // plutôt qu'un select à une seule ligne (un choix non supporté retombe de
  // toute façon sur le plus proche possible, cf. applyResolution).
  if (tested.length === 0) {
    for (const preset of RESOLUTION_PRESETS) {
      choices.push({ value: resolutionValue(preset.width, preset.height), label: preset.label })
    }
  }
  return choices
}
