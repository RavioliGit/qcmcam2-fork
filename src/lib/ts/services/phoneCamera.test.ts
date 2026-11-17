import { describe, it, expect, vi, afterEach } from 'vitest'
import { phoneCameraConstraints, nextDetectDelay, startDetectLoop, resolutionLabel, MIN_DETECT_IDLE_MS } from './phoneCamera'

describe('phoneCameraConstraints', () => {
  // Casse constatée : sans contrainte de taille, Chrome Android et Safari iOS ouvrent la
  // caméra en 640x480 et les cartes du fond de la salle font moins de 10 px à l'image.
  it('demande la caméra arrière en 1920x1080, sans jamais l’exiger', () => {
    const constraints = phoneCameraConstraints()
    expect(constraints.audio).toBe(false)
    const video = constraints.video as MediaTrackConstraints
    expect(video.facingMode).toBe('environment')
    expect(video.width).toEqual({ ideal: 1920 })
    expect(video.height).toEqual({ ideal: 1080 })
  })
})

describe('nextDetectDelay', () => {
  it('complète l’intervalle visé quand l’analyse est rapide', () => {
    expect(nextDetectDelay(0, 150)).toBe(150)
    expect(nextDetectDelay(20, 150)).toBe(130)
  })

  it('laisse toujours un temps de repos au navigateur', () => {
    expect(nextDetectDelay(40, 60)).toBe(MIN_DETECT_IDLE_MS)
    expect(nextDetectDelay(140, 150)).toBe(70)
    expect(nextDetectDelay(150, 150)).toBe(75)
  })

  it('espace les analyses quand elles sont plus longues que l’intervalle', () => {
    expect(nextDetectDelay(300, 150)).toBe(150)
    expect(nextDetectDelay(600, 150)).toBe(300)
  })
})

describe('startDetectLoop', () => {
  afterEach(() => { vi.useRealTimers() })

  it('appelle l’analyse à intervalle régulier puis s’arrête', () => {
    vi.useFakeTimers()
    const tick = vi.fn()
    const stop = startDetectLoop(tick, 150)
    vi.advanceTimersByTime(150)
    expect(tick).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(300)
    expect(tick).toHaveBeenCalledTimes(3)
    stop()
    vi.advanceTimersByTime(1000)
    expect(tick).toHaveBeenCalledTimes(3)
  })

  it('attend la fin d’une analyse lente avant de programmer la suivante', () => {
    vi.useFakeTimers()
    // chaque analyse prend 400 ms : la suivante vient 200 ms après (repos = moitié), pas 150 ms après le début
    const tick = vi.fn(() => { vi.setSystemTime(Date.now() + 400) })
    const stop = startDetectLoop(tick, 150)
    vi.advanceTimersByTime(150)
    expect(tick).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(199)
    expect(tick).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1)
    expect(tick).toHaveBeenCalledTimes(2)
    stop()
  })

  it('continue après une analyse qui lève une exception', () => {
    vi.useFakeTimers()
    const tick = vi.fn(() => { throw new Error('image illisible') })
    const stop = startDetectLoop(tick, 150)
    vi.advanceTimersByTime(150 + 150)
    expect(tick).toHaveBeenCalledTimes(2)
    stop()
  })
})

describe('resolutionLabel', () => {
  it('affiche la résolution réelle du flux', () => {
    expect(resolutionLabel({ videoWidth: 1920, videoHeight: 1080 })).toBe('1920×1080')
    expect(resolutionLabel({ videoWidth: 0, videoHeight: 0 })).toBe('')
  })
})
