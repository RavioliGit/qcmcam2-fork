import { describe, it, expect, vi, beforeEach } from 'vitest'
import AR from '../../js/aruco.js'
import { answerFromCorners } from './markerdetection'
import {
  ARUCO_DICTIONARY_NAMES, ARUCO_MAX_HAMMING, ARUCO_SETS, ARUCO_SET_KEY, ARUCO_SET_NAMES,
  generationSet, getArucoSet, isArucoSet, setArucoSet, type ArucoSet
} from './arucoSet'
import { isScanMessage } from './scanProtocol'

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

describe('jeu QCMCam 1 (première version)', () => {
  // Motifs de ligne de l'ancien générateur (qcmcam/generateur/markers4x4.js, 0 = noir) ;
  // le numéro de carte en base 4 (4 chiffres) choisit le motif de chaque ligne.
  const ROW_PATTERNS = [[0, 0, 1, 0], [0, 0, 1, 1], [1, 1, 1, 0], [1, 0, 1, 1]]
  // carte -> code de l'ancien lecteur (detector-aruco.js, correspondances.p4)
  const OLD_CODES: Array<[number, number]> = [[1, 106], [8, 127], [16, 142], [45, 251], [47, 43], [91, 38], [125, 228]]

  function oldInner (code: number): boolean[][] {
    return [0, 1, 2, 3].map(row => ROW_PATTERNS[(code >> (6 - 2 * row)) & 3].map(bit => bit === 1))
  }

  it('contient 125 codes distincts', () => {
    const dictionary = new AR.Dictionary('QCMCAM1_4X4_125')
    expect(dictionary.codeList).toHaveLength(125)
    expect(new Set(dictionary.codeList).size).toBe(125)
  })

  it.each(OLD_CODES)('lit la carte %i (code %i de l’ancien lecteur) et son orientation', (card, code) => {
    const expected = ['A', 'D', 'C', 'B']
    for (let turns = 0; turns < 4; turns++) {
      const markers = detect('qcmcam1', oldInner(code).map(row => row.map(white => !white)), turns)
      expect(markers, `carte ${card} tours ${turns}`).toHaveLength(1)
      expect(markers[0].id).toBe(card - 1)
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

/** Un quart de tour horaire d'un code de 25 bits lu comme une grille 5x5 ligne par ligne */
function rotateGrid5 (code: string): string {
  let rotated = ''
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) rotated += code[(4 - j) * 5 + i]
  }
  return rotated
}

function hamming (a: string, b: string): number {
  let distance = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) distance++
  return distance
}

describe('jeu 5x5 sans bordure', () => {
  const dictionary = new AR.Dictionary('GRID5X5_63')

  it('contient 63 codes de 25 bits distincts', () => {
    expect(dictionary.codeList).toHaveLength(63)
    expect(new Set(dictionary.codeList).size).toBe(63)
    for (const code of dictionary.codeList) expect(code).toHaveLength(25)
  })

  it('deux cartes diffèrent d’au moins 2 bits, rotations comprises', () => {
    for (let a = 0; a < 63; a++) {
      let rotated = dictionary.codeList[a]
      for (let k = 0; k < 4; k++) {
        for (let b = 0; b < 63; b++) {
          if (a === b && k === 0) continue
          expect(hamming(dictionary.codeList[b], rotated), `cartes ${a}/${b} tour ${k}`).toBeGreaterThanOrEqual(k > 0 && a === b ? 4 : 2)
        }
        rotated = rotateGrid5(rotated)
      }
    }
  })

  it('n’a pas de bordure et ne se génère pas', () => {
    expect(dictionary.border).toBe(false)
    expect(dictionary.markSize).toBe(5)
    expect(() => dictionary.generateCANVAS(0)).toThrow()
    expect(() => dictionary.generateSVG(0)).toThrow()
  })

  it('jeu valide, mémorisable, accepté partout', () => {
    expect(isArucoSet('grid5')).toBe(true)
    expect(ARUCO_MAX_HAMMING.grid5).toBe(1)
    expect(ARUCO_SET_NAMES.grid5).toBe('5×5 (63 cartes)')
    const data = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v) }
    })
    setArucoSet('grid5')
    expect(getArucoSet()).toBe('grid5')
    vi.unstubAllGlobals()
    expect(isScanMessage({ v: 1, type: 'session', expectedIds: [1], question: 0, multipleAnswerMode: false, changeOpinion: true, arucoSet: 'grid5' })).toBe(true)
    expect(() => new AR.Detector({ dictionaryName: ARUCO_DICTIONARY_NAMES.grid5, maxHammingDistance: ARUCO_MAX_HAMMING.grid5 })).not.toThrow()
  })

  /**
   * Image RGBA d'une carte 5x5 (bit 1 = blanc), marge blanche de `margin` cellules, tournée de
   * `quarterTurns` quarts de tour horaires ; `flip` inverse la cellule d'indice donné.
   */
  function renderGrid5 (
    code: string,
    quarterTurns: number,
    options: { cell?: number, margin?: number, flip?: number } = {}
  ): { width: number, height: number, data: Uint8ClampedArray } {
    const cell = options.cell ?? 12
    const margin = options.margin ?? 1
    let bits = code
    if (options.flip !== undefined) {
      bits = bits.slice(0, options.flip) + (bits[options.flip] === '1' ? '0' : '1') + bits.slice(options.flip + 1)
    }
    for (let r = 0; r < quarterTurns; r++) bits = rotateGrid5(bits)
    const size = (5 + 2 * margin) * cell
    const data = new Uint8ClampedArray(size * size * 4).fill(255)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gy = Math.floor(y / cell) - margin
        const gx = Math.floor(x / cell) - margin
        if (gy < 0 || gx < 0 || gy >= 5 || gx >= 5) continue
        if (bits[gy * 5 + gx] === '0') {
          const o = (y * size + x) * 4
          data[o] = data[o + 1] = data[o + 2] = 0
        }
      }
    }
    return { width: size, height: size, data }
  }

  const newGrid5Detector = () => new AR.Detector({ dictionaryName: ARUCO_DICTIONARY_NAMES.grid5, maxHammingDistance: ARUCO_MAX_HAMMING.grid5 })

  it('lit les 63 cartes aux 4 orientations', () => {
    const detector = newGrid5Detector()
    const expected = ['A', 'D', 'C', 'B'] // quarterTurns horaires 0..3, même convention que les autres jeux
    for (let id = 0; id < 63; id++) {
      for (let turns = 0; turns < 4; turns++) {
        const markers = detector.detect(renderGrid5(dictionary.codeList[id], turns))
        expect(markers, `carte ${id} tours ${turns}`).toHaveLength(1)
        expect(markers[0].id).toBe(id)
        expect(markers[0].hammingDistance).toBe(0)
        expect(answerFromCorners(markers[0].corners)).toBe(expected[turns])
      }
    }
  })

  it('lit une carte de 40 px de côté', () => {
    const detector = newGrid5Detector()
    for (const id of [0, 31, 62]) {
      for (let turns = 0; turns < 4; turns++) {
        const markers = detector.detect(renderGrid5(dictionary.codeList[id], turns, { cell: 8 }))
        expect(markers, `carte ${id} tours ${turns}`).toHaveLength(1)
        expect(markers[0].id).toBe(id)
      }
    }
  })

  // Casse détectée (1) : une cellule de bord inversée coupe un coin de la tache noire (la carte 29
  // avec la cellule 1 inversée) ; l'enveloppe se décale, le redressement lit une grille décalée et
  // l'ensemble tombe pile sur le code d'une autre carte (la 25), distance 0.
  // Casse détectée (2), à la revue finale : même effet pour un coin masqué ou une rangée du bas
  // blanche, aux rotations 1 à 3 seulement (la carte 8, cellule 20 inversée, tournée d'un quart de
  // tour, lue comme la 7 sans que l'écart à l'enveloppe la distingue d'une carte inclinée).
  it('ne lit jamais une carte à une cellule fausse comme une autre carte, aux 4 orientations', () => {
    const detector = newGrid5Detector()
    for (const cell of [8, 12, 20]) {
      for (let id = 0; id < 63; id++) {
        for (let flip = 0; flip < 25; flip++) {
          for (let turns = 0; turns < 4; turns++) {
            const markers = detector.detect(renderGrid5(dictionary.codeList[id], turns, { flip, cell }))
            for (const marker of markers) expect(marker.id, `carte ${id} cellule ${flip} tours ${turns} côté ${5 * cell}`).toBe(id)
          }
        }
      }
    }
  }, 120000)

  it('refuse toute carte dont une seule cellule est fausse (côté 60 px)', () => {
    const detector = newGrid5Detector()
    for (let id = 0; id < 63; id++) {
      for (let flip = 0; flip < 25; flip++) {
        expect(detector.detect(renderGrid5(dictionary.codeList[id], 0, { flip })), `carte ${id} cellule ${flip}`).toHaveLength(0)
      }
    }
  })

  /** Matrice 4x4 (true = noir) du code d'une carte d'un jeu à bordure */
  function blackInner (name: string, id: number): boolean[][] {
    const code = new AR.Dictionary(name).codeList[id]
    return [0, 1, 2, 3].map(i => [...code.slice(i * 4, i * 4 + 4)].map(bit => bit === '0'))
  }
  const BORDERED: ArucoSet[] = ['qcmcam', 'qcmcam1', 'livequiz']

  it('ne lit pas les cartes des trois jeux à bordure', () => {
    const detector = newGrid5Detector()
    for (const set of BORDERED) {
      for (const id of [0, 1, 7, 20, 49]) {
        const image = renderMarker(withBorder(blackInner(ARUCO_DICTIONARY_NAMES[set], id)), 0)
        expect(detector.detect(image), `${set} carte ${id}`).toHaveLength(0)
      }
    }
  })

  it('les cartes grid5 ne sont lues par aucun des trois jeux à bordure', () => {
    for (const set of BORDERED) {
      const detector = new AR.Detector({ dictionaryName: ARUCO_DICTIONARY_NAMES[set], maxHammingDistance: ARUCO_MAX_HAMMING[set] })
      for (const id of [0, 1, 7, 20, 62]) {
        expect(detector.detect(renderGrid5(dictionary.codeList[id], 0)), `${set} carte ${id}`).toHaveLength(0)
      }
    }
  })

  it('image vide, entièrement noire ou bruitée : aucun marqueur', () => {
    const detector = newGrid5Detector()
    const size = 120
    const blank = new Uint8ClampedArray(size * size * 4).fill(255)
    const black = new Uint8ClampedArray(size * size * 4).fill(0)
    for (let i = 3; i < black.length; i += 4) black[i] = 255
    const noise = new Uint8ClampedArray(size * size * 4).fill(255)
    let seed = 12345
    for (let i = 0; i < size * size; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      const value = (seed >> 16) & 1 ? 255 : 0
      noise[i * 4] = noise[i * 4 + 1] = noise[i * 4 + 2] = value
    }
    for (const data of [blank, black, noise]) {
      expect(detector.detect({ width: size, height: size, data })).toHaveLength(0)
    }
  })
})

describe('génération des cartes', () => {
  it('les vues de génération proposent les cartes QCMCam pour grid5', () => {
    expect(generationSet('grid5')).toBe('qcmcam')
    for (const set of ['qcmcam', 'qcmcam1', 'livequiz'] as ArucoSet[]) expect(generationSet(set)).toBe(set)
    expect(new AR.Dictionary(ARUCO_DICTIONARY_NAMES[generationSet('grid5')]).codeList).toHaveLength(157)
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
