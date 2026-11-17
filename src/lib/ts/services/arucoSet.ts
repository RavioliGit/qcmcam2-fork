// Jeu de cartes ArUco utilisé pour générer et détecter les marqueurs : celui de
// QCMCam, celui de la première version de QCMCam, celui du projet live-quiz
// (forge.apps.education.fr), ou un jeu de 63 cartes 5x5 sans bordure noire
// (`grid5`, jamais généré par l'appli). Le choix est
// mémorisé dans le navigateur en localStorage brut, pas dans le store `config` +
// Dexie : toutes les pages (enseignant, anonyme, scan smartphone) chargent
// markerdetection.ts, et les points d'entrée séparés ne doivent tirer ni
// storage.ts ni store.ts (cf. anonymeSettings.ts). Le localStorage étant partagé
// par origine, la page anonyme du poste suit le réglage de l'appli enseignant ;
// un smartphone, autre navigateur, le reçoit via le message `session`.

export type ArucoSet = 'qcmcam' | 'qcmcam1' | 'livequiz' | 'grid5'

export const ARUCO_SETS: ArucoSet[] = ['qcmcam', 'qcmcam1', 'livequiz', 'grid5']
export const ARUCO_SET_DEFAULT: ArucoSet = 'qcmcam'
export const ARUCO_SET_KEY = 'qcmcam2-aruco-set'

/** Noms propres des jeux, affichables tels quels (non traduits) */
export const ARUCO_SET_NAMES: Record<ArucoSet, string> = {
  qcmcam: 'QCMCam',
  qcmcam1: 'QCMCam 1',
  livequiz: 'Live-quiz',
  grid5: '5×5 (63 cartes)'
}

/** Nom du dictionnaire de aruco.js pour chaque jeu */
export const ARUCO_DICTIONARY_NAMES: Record<ArucoSet, string> = {
  qcmcam: 'QCMCAM_4X4_157h3',
  qcmcam1: 'QCMCAM1_4X4_125',
  livequiz: 'LIVEQUIZ_4X4_50',
  grid5: 'GRID5X5_63'
}

/**
 * Nombre de bits d'erreur tolérés (distance < valeur). 157h3 : distance min 3
 * entre codes, 2 reste sans ambiguïté. QCMCam 1 : deux codes (rotations
 * comprises) ne diffèrent que d'un bit, donc lecture exacte seulement (1). Live-quiz : distance min 4 toutes
 * rotations confondues, 2 aussi. grid5 : distance min 2 rotations comprises, une erreur
 * se détecte mais ne se corrige pas, donc lecture exacte seulement (1).
 */
export const ARUCO_MAX_HAMMING: Record<ArucoSet, number> = {
  qcmcam: 2,
  qcmcam1: 1,
  livequiz: 2,
  grid5: 1
}

/**
 * Jeu dont l'appli génère (et propose au téléchargement) les cartes : seuls les jeux imprimables
 * par l'appli, donc jamais `grid5`, dont les cartes sont celles de l'utilisateur. Avec `grid5`
 * choisi, les vues de génération proposent les cartes QCMCam.
 */
export function generationSet (set: ArucoSet): ArucoSet {
  return set === 'grid5' ? 'qcmcam' : set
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
