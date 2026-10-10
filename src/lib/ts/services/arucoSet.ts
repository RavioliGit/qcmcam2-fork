// Jeu de cartes ArUco utilisé pour générer et détecter les marqueurs : celui de
// QCMCam, ou celui du projet live-quiz (forge.apps.education.fr). Le choix est
// mémorisé dans le navigateur en localStorage brut, pas dans le store `config` +
// Dexie : toutes les pages (enseignant, anonyme, scan smartphone) chargent
// markerdetection.ts, et les points d'entrée séparés ne doivent tirer ni
// storage.ts ni store.ts (cf. anonymeSettings.ts). Le localStorage étant partagé
// par origine, la page anonyme du poste suit le réglage de l'appli enseignant ;
// un smartphone, autre navigateur, le reçoit via le message `session`.

export type ArucoSet = 'qcmcam' | 'livequiz'

export const ARUCO_SETS: ArucoSet[] = ['qcmcam', 'livequiz']
export const ARUCO_SET_DEFAULT: ArucoSet = 'qcmcam'
export const ARUCO_SET_KEY = 'qcmcam2-aruco-set'

/** Noms propres des deux jeux, affichables tels quels (non traduits) */
export const ARUCO_SET_NAMES: Record<ArucoSet, string> = {
  qcmcam: 'QCMCam',
  livequiz: 'Live-quiz'
}

/** Nom du dictionnaire de aruco.js pour chaque jeu */
export const ARUCO_DICTIONARY_NAMES: Record<ArucoSet, string> = {
  qcmcam: 'QCMCAM_4X4_157h3',
  livequiz: 'LIVEQUIZ_4X4_50'
}

/**
 * Nombre de bits d'erreur tolérés (distance < valeur). 157h3 : distance min 3
 * entre codes, 2 reste sans ambiguïté. Live-quiz : distance min 4 toutes
 * rotations confondues, 2 aussi.
 */
export const ARUCO_MAX_HAMMING: Record<ArucoSet, number> = {
  qcmcam: 2,
  livequiz: 2
}

export function isArucoSet (value: unknown): value is ArucoSet {
  return typeof value === 'string' && (ARUCO_SETS as string[]).includes(value)
}

export function getArucoSet (): ArucoSet {
  try {
    const raw = localStorage.getItem(ARUCO_SET_KEY)
    if (isArucoSet(raw)) return raw
  } catch (e) {
    // Stockage indisponible (navigation privée verrouillée) : jeu par défaut
  }
  return ARUCO_SET_DEFAULT
}

export function setArucoSet (set: ArucoSet): void {
  try {
    localStorage.setItem(ARUCO_SET_KEY, set)
  } catch (e) {
    // Pas de persistance possible : le réglage vaut pour la page courante seulement
  }
}
