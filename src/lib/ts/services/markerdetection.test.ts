import { describe, it, expect, beforeEach } from 'vitest'
import detection, { dedupeById } from './markerdetection'

// Quadrilatères dont la diagonale corners[0] vers corners[2] tombe dans le quadrant de chaque
// réponse (A : -180° à -90°, B : 90° à 180°, C : 0° à 90°, D : -90° à 0°, cf. answerFromCorners).
// Zone morte : diagonale horizontale, orientation indéterminée.
const CORNERS = {
  A: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }],
  B: [{ x: 0, y: 10 }, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }],
  C: [{ x: 10, y: 10 }, { x: 0, y: 10 }, { x: 0, y: 0 }, { x: 10, y: 0 }],
  D: [{ x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 0, y: 0 }],
  deadZone: [{ x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 0 }, { x: 0, y: 10 }]
}

type Reading = [id: number, answer: keyof typeof CORNERS, hammingDistance: number]

/** Une image du flux caméra avec les marqueurs lus (aucun : image où aucune carte n'est lue) */
function frame (...readings: Reading[]): void {
  detection._accumulate(
    readings.map(([id, answer, hammingDistance]) => ({ id, corners: CORNERS[answer], hammingDistance }))
  )
}

/** `count` images consécutives avec les mêmes lectures */
function frames (count: number, ...readings: Reading[]): void {
  for (let i = 0; i < count; i++) frame(...readings)
}

describe('un résultat par marqueur et par image', () => {
  // Casse détectée : une carte vue par deux quadrilatères (contour extérieur et intérieur)
  // compterait deux fois son poids de vote dans la même image.
  it('garde la meilleure lecture de chaque id', () => {
    const exact = { id: 7, corners: CORNERS.A, hammingDistance: 0 }
    const corrected = { id: 7, corners: CORNERS.B, hammingDistance: 1 }
    const other = { id: 9, corners: CORNERS.C, hammingDistance: 1 }
    expect(dedupeById([corrected, other, exact])).toEqual([exact, other])
  })
})

describe('validation d’une réponse', () => {
  beforeEach(() => { detection.startSession([5]) })

  // Casse détectée : valider dès la deuxième lecture exacte (ancien cumul, seuil 3 points).
  it('exige 6 points, soit trois lectures exactes', () => {
    frames(2, [5, 'A', 0])
    expect(detection.getResults()[5]).toBeUndefined()
    frame([5, 'A', 0])
    expect(detection.getResults()[5]).toBe('A')
  })

  // Casse détectée : une lecture corrigée (poids 1) comptée comme une lecture exacte.
  it('compte moins une lecture corrigée qu’une lecture exacte', () => {
    frames(5, [5, 'A', 1])
    expect(detection.getResults()[5]).toBeUndefined() // 5 lectures, 5 points sur 6
    frame([5, 'A', 1])
    expect(detection.getResults()[5]).toBe('A')
  })

  // Casse détectée : l'ancien cumul sans oubli validait un parasite qui n'apparaît qu'une image
  // sur dix, à force d'additionner les lectures sur toute la session.
  it('ne valide pas un parasite lu une image sur dix, pendant 5 minutes', () => {
    for (let cycle = 0; cycle < 150; cycle++) {
      frame([5, 'A', 0])
      frames(9)
    }
    expect(detection.getResults()[5]).toBeUndefined()
  })

  // Casse détectée : fenêtre trop large (les lectures anciennes continuent de compter) ou
  // trop étroite (une carte lue 4 fois sur 20 images, cas d'une carte lointaine, jamais validée).
  it('compte les lectures des 20 dernières images, pas celles d’avant', () => {
    frames(5, [5, 'A', 1]) // images 1 à 5 : 5 points
    frames(14) // images 6 à 19 sans lecture
    frame([5, 'A', 1]) // image 20 : 6 points dans les 20 dernières images
    expect(detection.getResults()[5]).toBe('A')

    detection.startSession([5])
    frames(5, [5, 'A', 1])
    frames(15) // images 6 à 20 sans lecture
    frame([5, 'A', 1]) // image 21 : la première lecture a plus de 20 images, 5 points seulement
    expect(detection.getResults()[5]).toBeUndefined()
  })

  // Casse détectée : le même marqueur vu deux fois dans une image (deux quadrilatères)
  // validé en moins de 4 images.
  it('compte une seule lecture par image quand le marqueur est vu deux fois', () => {
    frames(2, [5, 'A', 0], [5, 'A', 0])
    expect(detection.getResults()[5]).toBeUndefined()
  })

  // Casse détectée : réponse oubliée quand l'élève baisse sa carte, donc arrêt automatique
  // du scan (allExpectedDetected) qui ne se déclenche jamais.
  it('garde la réponse validée quand la carte est baissée', () => {
    frames(3, [5, 'A', 0])
    expect(detection.allExpectedDetected()).toBe(true)
    frames(300, [9, 'B', 0]) // 1 minute plus tard, un autre marqueur seulement
    expect(detection.getResults()[5]).toBe('A')
    expect(detection.allExpectedDetected()).toBe(true)
  })
})

describe('changement d’avis', () => {
  beforeEach(() => { detection.startSession([5]) })

  // Casse détectée : une lecture isolée d'une autre réponse (carte mal lue une image)
  // qui remplace la réponse validée.
  it('ignore une lecture isolée d’une autre réponse', () => {
    frames(3, [5, 'A', 0])
    frame([5, 'B', 0])
    frame([5, 'A', 0])
    expect(detection.getResults()[5]).toBe('A')
  })

  // Casse détectée : la réponse validée disparaît pendant le changement (le marqueur sort
  // des résultats), ce qui relance le délai de grâce de l'arrêt automatique du scan.
  it('remplace la réponse par la nouvelle après 3 lectures, sans jamais retirer le marqueur des résultats', () => {
    frames(3, [5, 'A', 0])
    for (let i = 0; i < 2; i++) {
      frame([5, 'B', 0])
      expect(detection.getResults()[5], `après ${i + 1} lecture(s) de B`).toBe('A')
    }
    frame([5, 'B', 0])
    expect(detection.getResults()[5]).toBe('B')
  })
})

describe('présence (appel)', () => {
  beforeEach(() => { detection.startSession([5]) })

  // Casse détectée : l'appel marquait présent un élève dont la carte n'avait été lue qu'une
  // seule image, donc tout parasite ponctuel.
  it('ne compte pas présent un marqueur lu une seule fois', () => {
    frame([5, 'A', 0])
    expect(detection.getSeenIds()).toEqual([])
  })

  // L'appel ne dépend pas de la lettre pointée : une carte tenue en diagonale (zone morte,
  // aucune réponse) prouve quand même la présence de l'élève.
  it('compte présent un marqueur lu 3 fois, même sans orientation exploitable', () => {
    frames(3, [5, 'deadZone', 0])
    expect(detection.getSeenIds()).toEqual([5])
    expect(detection.getResults()[5]).toBeUndefined()
  })
})

describe('session', () => {
  // Casse détectée : réponses de la session précédente conservées.
  it('startSession efface les réponses validées', () => {
    detection.startSession([5])
    frames(3, [5, 'A', 0])
    expect(detection.getResults()[5]).toBe('A')
    detection.startSession([5])
    expect(detection.getResults()).toEqual({})
    expect(detection.getMissing()).toEqual([5])
  })
})
