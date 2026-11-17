// Caméra et boucle d'analyse des pages smartphone (scan connecté au poste, sondage anonyme).
// Pas de store.ts/storage.ts ici : le module est tiré par les points d'entrée séparés.

/**
 * Contraintes de la caméra arrière du téléphone. Sans contrainte de taille, Chrome Android et
 * Safari iOS ouvrent la caméra en 640x480 : une carte au fond de la salle y fait moins de 10 px,
 * illisible. 1920x1080 en `ideal` seulement : jamais d'échec d'ouverture, le navigateur prend la
 * résolution la plus proche que la caméra sait faire. Pas plus : l'analyse d'une image est
 * proportionnelle à sa surface et un téléphone modeste doit suivre (cf. startDetectLoop).
 */
export function phoneCameraConstraints (): MediaStreamConstraints {
  return {
    video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false
  }
}

/** Repos minimal laissé au navigateur entre deux analyses (affichage, réseau, QR) */
export const MIN_DETECT_IDLE_MS = 50

/**
 * Délai avant l'analyse suivante, l'analyse courante ayant pris `elapsedMs` : de quoi tenir
 * l'intervalle visé, mais jamais moins que MIN_DETECT_IDLE_MS ni que la moitié de la durée de
 * l'analyse. Un téléphone lent espace donc ses analyses au lieu de les enchaîner sans répit, ce
 * qui figeait l'image (un setInterval empile ses appels dès que l'analyse dépasse l'intervalle).
 */
export function nextDetectDelay (elapsedMs: number, targetIntervalMs: number): number {
  return Math.max(targetIntervalMs - elapsedMs, MIN_DETECT_IDLE_MS, elapsedMs / 2)
}

/**
 * Appelle `tick` toutes les `targetIntervalMs` environ, la suivante n'étant programmée qu'une fois
 * la précédente terminée (cf. nextDetectDelay). Une exception de `tick` n'arrête pas la boucle.
 * Rend la fonction d'arrêt.
 */
export function startDetectLoop (tick: () => void, targetIntervalMs: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  const run = (): void => {
    if (stopped) return
    const start = Date.now()
    try {
      tick()
    } catch (e) {
      console.error(e)
    }
    if (!stopped) timer = setTimeout(run, nextDetectDelay(Date.now() - start, targetIntervalMs))
  }
  timer = setTimeout(run, targetIntervalMs)
  return () => {
    stopped = true
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** Résolution réelle du flux, « 1920×1080 », vide tant que la vidéo n'a pas d'image */
export function resolutionLabel (video: { videoWidth: number, videoHeight: number }): string {
  if (video.videoWidth === 0 || video.videoHeight === 0) return ''
  return `${video.videoWidth}×${video.videoHeight}`
}
