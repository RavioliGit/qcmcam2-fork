import { describe, it, expect, vi, beforeEach } from 'vitest'
import AR from '../../js/aruco.js'
import { answerFromCorners } from './markerdetection'
import {
  ARUCO_DICTIONARY_NAMES, ARUCO_MAX_HAMMING, ARUCO_SETS, ARUCO_SET_KEY,
  getArucoSet, isArucoSet, setArucoSet, type ArucoSet
} from './arucoSet'

// Matrices d'origine du projet live-quiz (assets/js/aruco-gen.js, 1 = noir), ids 0, 1, 2, 40, 49
const LIVEQUIZ_SAMPLES: Array<[number, number[][]]> = [
  [0, [[0, 0, 0, 0], [1, 0, 1, 1], [1, 1, 1, 0], [0, 0, 0, 0]]],
  [1, [[0, 0, 0, 0], [1, 1, 1, 0], [1, 0, 1, 1], [0, 0, 0, 0]]],
  [2, [[0, 0, 0, 1], [0, 0, 0, 1], [1, 1, 1, 1], [0, 0, 0, 0]]],
  [40, [[1, 1, 0, 1], [0, 0, 1, 0], [1, 0, 1, 1], [0, 1, 0, 0]]],
  [49, [[1, 1, 1, 1], [0, 1, 1, 0], [0, 0, 1, 0], [0, 0, 0, 1]]]
]

const CELL = 12
const GRID = 8 // bord blanc + bord noir + 4x4 de données + bord noir + bord blanc

/** Image RGBA d'un marqueur (true = cellule noire) dont la matrice 6x6 (bord noir compris) est donnée, tournée de quarterTurns quarts de tour horaires */
function renderMarker (black: boolean[][], quarterTurns: number): { width: number, height: number, data: Uint8ClampedArray } {
  let grid = black
  for (let r = 0; r < quarterTurns; r++) {
    const n = grid.length
    grid = grid.map((row, i) => row.map((_, j) => grid[n - 1 - j][i]))
  }
  const size = GRID * CELL
  const data = new Uint8ClampedArray(size * size * 4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gy = Math.floor(y / CELL) - 1
      const gx = Math.floor(x / CELL) - 1
      if (gy < 0 || gx < 0 || gy >= 6 || gx >= 6) continue
      if (grid[gy][gx]) {
        const o = (y * size + x) * 4
        data[o] = data[o + 1] = data[o + 2] = 0
      }
    }
  }
  return { width: size, height: size, data }
}

function withBorder (inner: boolean[][]): boolean[][] {
  return Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) =>
    i === 0 || j === 0 || i === 5 || j === 5 ? true : inner[i - 1][j - 1]))
}

function detect (set: ArucoSet, inner: boolean[][], quarterTurns: number) {
  const detector = new AR.Detector({ dictionaryName: ARUCO_DICTIONARY_NAMES[set], maxHammingDistance: ARUCO_MAX_HAMMING[set] })
  const img = renderMarker(withBorder(inner), quarterTurns)
  return detector.detect(img)
}

describe('jeu live-quiz', () => {
  it('contient 50 codes distincts', () => {
    const dictionary = new AR.Dictionary('LIVEQUIZ_4X4_50')
    expect(dictionary.codeList).toHaveLength(50)
    expect(new Set(dictionary.codeList).size).toBe(50)
  })

  it.each(LIVEQUIZ_SAMPLES)('lit le marqueur %i et son orientation A/B/C/D', (id, matrix) => {
    const inner = matrix.map(row => row.map(bit => bit === 1))
    // carte tenue droite : A en haut ; B à droite = carte tournée d'un quart de tour anti-horaire
    const expected = ['A', 'D', 'C', 'B'] // quarterTurns horaires 0..3
    for (let turns = 0; turns < 4; turns++) {
      const markers = detect('livequiz', inner, turns)
      expect(markers, `id ${id} tours ${turns}`).toHaveLength(1)
      expect(markers[0].id).toBe(id)
      expect(answerFromCorners(markers[0].corners)).toBe(expected[turns])
    }
  })
})

describe('jeu QCMCam (référence)', () => {
  it('même convention d’orientation que le jeu live-quiz', () => {
    const dictionary = new AR.Dictionary('QCMCAM_4X4_157h3')
    const inner: boolean[][] = []
    for (let i = 0; i < 4; i++) {
      inner.push([...dictionary.codeList[0].slice(i * 4, i * 4 + 4)].map(bit => bit === '0'))
    }
    const expected = ['A', 'D', 'C', 'B']
    for (let turns = 0; turns < 4; turns++) {
      const markers = detect('qcmcam', inner, turns)
      expect(markers).toHaveLength(1)
      expect(markers[0].id).toBe(0)
      expect(answerFromCorners(markers[0].corners)).toBe(expected[turns])
    }
  })
})

describe('arucoSet', () => {
  beforeEach(() => { vi.unstubAllGlobals() })

  function stubStorage (initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial))
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v) }
    })
    return data
  }

  it('reconnaît les jeux valides seulement', () => {
    for (const set of ARUCO_SETS) expect(isArucoSet(set)).toBe(true)
    expect(isArucoSet('autre')).toBe(false)
    expect(isArucoSet(undefined)).toBe(false)
  })

  it('défaut qcmcam si rien ou valeur corrompue', () => {
    stubStorage()
    expect(getArucoSet()).toBe('qcmcam')
    stubStorage({ [ARUCO_SET_KEY]: 'n’importe quoi' })
    expect(getArucoSet()).toBe('qcmcam')
  })

  it('mémorise et relit le choix', () => {
    const data = stubStorage()
    setArucoSet('livequiz')
    expect(data.get(ARUCO_SET_KEY)).toBe('livequiz')
    expect(getArucoSet()).toBe('livequiz')
  })

  it('ne plante pas sans localStorage', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('bloqué') }, setItem: () => { throw new Error('bloqué') } })
    expect(getArucoSet()).toBe('qcmcam')
    expect(() => setArucoSet('livequiz')).not.toThrow()
  })
})
