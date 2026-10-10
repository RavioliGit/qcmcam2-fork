import { describe, it, expect } from 'vitest'
import AR from '../../js/aruco.js'

// Détecteur ArUco réel (aruco.js + cv.js), sur des images synthétiques nettes.

const CELL = 12 // pixels par cellule de la grille 6x6
const MARGIN = 1 // cellules blanches autour du carré noir

interface TestImage { width: number, height: number, data: Uint8ClampedArray }

/**
 * Image RGBA d'une carte : marge blanche, bordure noire, 4x4 bits du code (1 = blanc).
 * `inner` remplace les 16 cellules de données (1 = blanc, 0 = noir) quand on veut un motif
 * qui n'est pas un code du dictionnaire (panneau, carte avec une cellule fausse).
 * `partial` peint seulement la fraction `blackFraction` (côté gauche) d'une cellule de données
 * en noir : une cellule floue, ni franchement blanche ni franchement noire.
 */
function renderCard (
  inner: number[],
  options: { partial?: { cell: number, blackFraction: number }, cell?: number, margin?: number } = {}
): TestImage {
  const cell = options.cell ?? CELL
  const margin = options.margin ?? MARGIN
  const size = (6 + 2 * margin) * cell
  const data = new Uint8ClampedArray(size * size * 4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gy = Math.floor(y / cell) - margin
      const gx = Math.floor(x / cell) - margin
      if (gy < 0 || gx < 0 || gy >= 6 || gx >= 6) continue
      let white = false
      if (gy >= 1 && gy <= 4 && gx >= 1 && gx <= 4) {
        const index = (gy - 1) * 4 + (gx - 1)
        white = inner[index] === 1
        if (options.partial?.cell === index) {
          white = (x % cell) / cell >= options.partial.blackFraction
        }
      }
      if (!white) {
        const o = (y * size + x) * 4
        data[o] = data[o + 1] = data[o + 2] = 0
      }
    }
  }
  return { width: size, height: size, data }
}

/** Bits (1 = blanc) du code d'une carte du jeu QCMCam, id 0-based */
function codeBits (id: number): number[] {
  return [...new AR.Dictionary('QCMCAM_4X4_157h3').codeList[id]].map(Number)
}

function newDetector () {
  return new AR.Detector({ dictionaryName: 'QCMCAM_4X4_157h3', maxHammingDistance: 2 })
}

describe('correction d’un bit d’erreur', () => {
  // Garde-fou : la carte 1 elle-même (deux cellules sombres exactes) doit rester lisible.
  it('lit la vraie carte 1 en lecture exacte', () => {
    const markers = newDetector().detect(renderCard(codeBits(0)))
    expect(markers).toHaveLength(1)
    expect(markers[0].id).toBe(0)
    expect(markers[0].hammingDistance).toBe(0)
  })

  // Casse détectée : le faux « carte 1 » vu en salle. Fenêtre, tableau, écran ou affiche =
  // bordure sombre, intérieur clair ; une seule tache sombre contre le bord suffit pour être
  // à 1 bit du code de la carte 1 (14 cellules blanches sur 16).
  it('ne lit pas comme la carte 1 un panneau clair à bordure sombre avec une tache contre le bord', () => {
    const panel = Array<number>(16).fill(1)
    panel[1] = 0 // cellule noire contre le bord haut, à côté du coin
    expect(newDetector().detect(renderCard(panel))).toEqual([])
  })

  // Casse détectée : la règle ne protège que la carte 1. Ici une autre carte (n°5) dont
  // une cellule est nettement fausse : à 1 bit du code, mais aucune cellule ambiguë.
  it('ne corrige pas un bit sur une cellule nette, quelle que soit la carte', () => {
    const bits = codeBits(4)
    bits[5] = 1 - bits[5]
    expect(newDetector().detect(renderCard(bits))).toEqual([])
  })

  // Garde-fou contre un rejet excessif : une carte lointaine et floue a justement une cellule
  // ni noire ni blanche, et c'est celle qu'il faut pouvoir corriger.
  it('corrige un bit quand la cellule fautive est ambiguë', () => {
    const bits = codeBits(4)
    const white = bits.indexOf(1)
    const markers = newDetector().detect(renderCard(bits, { partial: { cell: white, blackFraction: 0.6 } }))
    expect(markers).toHaveLength(1)
    expect(markers[0].id).toBe(4)
    expect(markers[0].hammingDistance).toBe(1)
  })
})

/** Générateur pseudo-aléatoire congruentiel (déterministe : le bruit des images de test ne change jamais) */
function lcg (seed: number): () => number {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

/**
 * Image carrée (`size` px) d'une carte : carré noir de `blackSide` px tourné de `angle` degrés,
 * centre à une fraction de pixel, fond sombre, anticrénelage 4x4, flou gaussien `sigma`,
 * bruit de capteur `noise` (niveaux de gris).
 */
function renderFarCard (bits: number[], blackSide: number, angle: number, sigma: number, noise: number, random: () => number, size = 96): TestImage {
  const unit = blackSide / 6
  const cos = Math.cos(angle * Math.PI / 180)
  const sin = Math.sin(angle * Math.PI / 180)
  const supersampling = 4
  const sharp = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0
      for (let sy = 0; sy < supersampling; sy++) {
        for (let sx = 0; sx < supersampling; sx++) {
          const px = x + (sx + 0.5) / supersampling - size / 2 - 0.37
          const py = y + (sy + 0.5) / supersampling - size / 2 - 0.61
          const u = (cos * px + sin * py) / unit
          const v = (-sin * px + cos * py) / unit
          let level = 80 // fond sombre hors de la carte
          if (Math.abs(u) <= 4 && Math.abs(v) <= 4) {
            level = 235 // papier
            if (Math.abs(u) <= 3 && Math.abs(v) <= 3) {
              level = 25
              const cx = Math.floor(u + 2)
              const cy = Math.floor(v + 2)
              if (cx >= 0 && cx < 4 && cy >= 0 && cy < 4 && bits[cy * 4 + cx] === 1) level = 235
            }
          }
          sum += level
        }
      }
      sharp[y * size + x] = sum / (supersampling * supersampling)
    }
  }
  const radius = Math.ceil(sigma * 3)
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)))
  const total = kernel.reduce((a, b) => a + b, 0)
  const clamp = (n: number): number => Math.min(size - 1, Math.max(0, n))
  const horizontal = new Float32Array(size * size)
  const blurred = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0
      for (let i = -radius; i <= radius; i++) sum += kernel[i + radius] * sharp[y * size + clamp(x + i)]
      horizontal[y * size + x] = sum / total
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sum = 0
      for (let i = -radius; i <= radius; i++) sum += kernel[i + radius] * horizontal[clamp(y + i) * size + x]
      blurred[y * size + x] = sum / total
    }
  }
  const data = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const gaussian = Math.sqrt(-2 * Math.log(random() + 1e-12)) * Math.cos(2 * Math.PI * random())
    data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = blurred[i] + gaussian * noise
    data[4 * i + 3] = 255
  }
  return { width: size, height: size, data }
}

/** Cartes 1 à 50 réparties : distance de Hamming ≥ 4 entre elles, donc aucune confusion légitime possible */
function spreadIds (count: number): number[] {
  return Array.from({ length: count }, (_, k) => Math.floor(k * 49 / (count - 1)))
}

/** Passe chaque carte dans les quatre orientations A/B/C/D : nombre de cartes lues juste et de lectures fausses */
function readAll (ids: number[], render: (bits: number[], angle: number, random: () => number) => TestImage, seed: number): { read: number, wrong: number } {
  const random = lcg(seed)
  const detector = newDetector()
  let read = 0
  let wrong = 0
  for (const id of ids) {
    for (const angle of [12, 102, 207, 308]) {
      const markers = detector.detect(render(codeBits(id), angle, random))
      if (markers.some(marker => marker.id === id)) read++
      else if (markers.length > 0) wrong++
    }
  }
  return { read, wrong }
}

describe('cartes lointaines', () => {
  // Casses détectées : (1) lire les cellules en entier au lieu de leur centre, qui déborde sur
  // les voisines quand la carte est petite et floue (101 lues sur 128 au lieu de 117) ;
  // (2) accepter n'importe quelle correction d'un bit (7 lectures fausses, une autre carte lue).
  it('lit les cartes de 18 px floues, bruitées et tournées, sans aucune lecture fausse', () => {
    const { read, wrong } = readAll(spreadIds(32), (bits, angle, random) => renderFarCard(bits, 18, angle, 1.2, 3, random), 12345)
    expect(read).toBeGreaterThanOrEqual(110) // sur 128
    expect(wrong).toBe(0)
  })
})

describe('cartes que le seuillage à pleine résolution ne remplit pas', () => {
  // Casse détectée : se passer du 2e passage (image réduite de moitié, noyau 3). Le seuillage
  // adaptatif compare chaque pixel à sa voisine de 5x5 : sur une grosse carte floue, aucun pixel de
  // la bordure noire n'est assez plus sombre que son voisinage, aucun contour n'est trouvé (0 lecture
  // sur 128 avec un seul passage).
  it('lit les cartes de 80 px floues et bruitées', () => {
    const { read, wrong } = readAll(spreadIds(8), (bits, angle, random) => renderFarCard(bits, 80, angle, 2, 6, random, 180), 777)
    expect(read).toBe(32)
    expect(wrong).toBe(0)
  })

  // Casses détectées : (1) se passer du 2e passage (78 lues sur 128 avec un seul passage) ;
  // (2) l'avoir sans coins au sous-pixel : les coins de l'image réduite sont faux de 1 px
  // en pleine résolution, la grille de lecture est décalée (100 lues sur 128).
  it('lit les cartes nettes de 28 px', () => {
    const { read, wrong } = readAll(spreadIds(32), (bits, angle, random) => renderFarCard(bits, 28, angle, 1, 3, random), 777)
    expect(read).toBeGreaterThanOrEqual(124) // sur 128
    expect(wrong).toBe(0)
  })
})

describe('tampons de détection', () => {
  // Casse détectée : revenir aux tableaux JS ordinaires de CV.Image (30 % plus lent, mesuré en
  // 1080p : 26 ms contre 18 ms) ou réallouer 2 millions de cases à chaque image.
  it('réutilise des tampons typés d’une image à l’autre', () => {
    const detector = newDetector()
    const card = renderCard(codeBits(4))
    detector.detect(card)
    const buffers = () => [detector.grey.data, detector.thres.data, detector.binary, detector.half.data, detector.halfThres.data, detector.halfBinary]
    const [grey, thres, binary, half, halfThres, halfBinary] = buffers()
    expect(grey).toBeInstanceOf(Uint8Array)
    expect(thres).toBeInstanceOf(Uint8Array)
    expect(binary).toBeInstanceOf(Int32Array)
    expect(half).toBeInstanceOf(Uint8Array)
    expect(halfThres).toBeInstanceOf(Uint8Array)
    expect(halfBinary).toBeInstanceOf(Int32Array)
    detector.detect(card)
    buffers().forEach((buffer, i) => expect(buffer).toBe([grey, thres, binary, half, halfThres, halfBinary][i]))
  })

  // Casse détectée : tampons dimensionnés une seule fois, donc faux dès qu'on change de caméra
  // ou de résolution (le détecteur est conservé d'une session à l'autre).
  it('lit encore la carte après un changement de résolution', () => {
    const detector = newDetector()
    const small = renderCard(codeBits(4), { cell: 10 })
    const large = renderCard(codeBits(4), { cell: 16, margin: 3 })
    for (const image of [small, large, small]) {
      const markers = detector.detect(image)
      expect(markers).toHaveLength(1)
      expect(markers[0].id).toBe(4)
    }
  })

  // Casse détectée : tampons conservés dès que le nombre de pixels est le même (téléphone qui passe
  // du portrait au paysage) : le tableau des contours et l'image réduite gardent l'ancienne forme.
  it('redimensionne les tampons quand l’image change de forme à nombre de pixels égal', () => {
    const detector = newDetector()
    const blank = (width: number, height: number): TestImage => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) })
    detector.detect(blank(120, 40))
    detector.detect(blank(80, 60))
    expect(detector.binary.length).toBe((80 + 2) * (60 + 2))
    expect([detector.half.width, detector.half.height]).toEqual([40, 30])
  })
})

describe('coins au sous-pixel', () => {
  interface Point { x: number, y: number }

  /**
   * Contour en pixels (arrondis) d'un carré tourné dont on connaît les vrais coins, et le polygone
   * à quatre sommets tel qu'approxPolyDP le rend : les coins arrondis au pixel.
   */
  function roundedSquare (centerX: number, centerY: number, side: number, angle: number): { truth: Point[], contour: Point[], poly: Point[] } {
    const rad = angle * Math.PI / 180
    const truth = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({
      x: centerX + (u * Math.cos(rad) - v * Math.sin(rad)) * side / 2,
      y: centerY + (u * Math.sin(rad) + v * Math.cos(rad)) * side / 2
    }))
    const contour: Point[] = []
    for (let k = 0; k < 4; k++) {
      const from = truth[k]
      const to = truth[(k + 1) % 4]
      for (let t = 0; t < side; t++) {
        const point = { x: Math.round(from.x + (to.x - from.x) * t / side), y: Math.round(from.y + (to.y - from.y) * t / side) }
        const last = contour[contour.length - 1]
        if (last === undefined || last.x !== point.x || last.y !== point.y) contour.push(point)
      }
    }
    return { truth, contour, poly: truth.map(corner => ({ x: Math.round(corner.x), y: Math.round(corner.y) })) }
  }

  const worstError = (corners: Point[], truth: Point[]): number =>
    Math.max(...corners.map((corner, i) => Math.hypot(corner.x - truth[i].x, corner.y - truth[i].y)))

  // Casse détectée : garder les coins arrondis au pixel d'approxPolyDP (faux de 0,6 px ici). Sur une
  // carte de 28 px, cela décale la grille de lecture d'un huitième de cellule.
  it('place les coins à moins de 0,3 px de leur vraie position', () => {
    const { truth, contour, poly } = roundedSquare(50.37, 50.61, 40, 17)
    expect(worstError(poly, truth)).toBeGreaterThan(0.5)
    expect(worstError(newDetector().refineCorners(contour, poly), truth)).toBeLessThan(0.3)
  })

  // Casse détectée : se fier à l'ajustement quand un côté du contour est décalé (une bosse, un doigt
  // sur le bord) : le coin partirait à 14 px de là.
  it('garde les coins d’origine quand l’ajustement en déplace un de plus de 3 px', () => {
    const { contour, poly } = roundedSquare(50.37, 50.61, 40, 17)
    const lastCorner = contour.findIndex(point => point.x === poly[3].x && point.y === poly[3].y)
    const bumped = contour.map((point, i) => i > lastCorner ? { x: point.x + 14, y: point.y } : point)
    expect(newDetector().refineCorners(bumped, poly)).toBe(poly)
  })
})

describe('un carré lu par les deux passages', () => {
  const square = (x: number, y: number, side: number) => [{ x, y }, { x: x + side, y }, { x: x + side, y: y + side }, { x, y: y + side }]

  // Casse détectée : renvoyer chaque carte deux fois (une fois par passage), ou garder la lecture
  // corrigée quand l'autre passage a lu la carte sans correction.
  it('garde une seule lecture par carré, la meilleure, et laisse les cartes voisines', () => {
    const corrected = new AR.Marker(7, square(100, 100, 40), 1)
    const exact = new AR.Marker(7, square(101, 100.5, 40.5), 0) // la même carte, vue par l'autre passage
    const neighbour = new AR.Marker(9, square(160, 100, 40), 0) // une autre carte, tout près
    expect(newDetector().mergeMarkers([corrected, exact, neighbour])).toEqual([exact, neighbour])
  })
})

/** Carré redressé 49x49 tel que `getMarker` le reçoit : 6x6 cellules de 8 px, bordure noire, niveaux de gris des 16 cellules de données au choix */
function warpedCard (bits: number[], greys: Record<number, number> = {}): { width: number, height: number, data: Uint8Array } {
  const size = 49
  const data = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = Math.min(5, Math.floor(y / 8))
      const col = Math.min(5, Math.floor(x / 8))
      let level = 25
      if (row >= 1 && row <= 4 && col >= 1 && col <= 4) {
        const index = (row - 1) * 4 + (col - 1)
        level = greys[index] ?? (bits[index] === 1 ? 235 : 25)
      }
      data[y * size + x] = level
    }
  }
  return { width: size, height: size, data }
}

describe('quand croire une lecture corrigée', () => {
  const THRESHOLD = 130 // milieu du noir (25) et du blanc (235)
  const SQUARE = [{ x: 0, y: 0 }, { x: 48, y: 0 }, { x: 48, y: 48 }, { x: 0, y: 48 }]
  const ELONGATED = [{ x: 0, y: 0 }, { x: 144, y: 0 }, { x: 144, y: 48 }, { x: 0, y: 48 }] // 3 fois plus large que haut
  const bits = codeBits(4)
  const [wrong, doubtful1, doubtful2] = [0, 3, 6].map(k => bits.map((bit, i) => bit === 1 ? i : -1).filter(i => i >= 0)[k])
  // `wrong` (95) est lue noire alors qu'elle est blanche dans le code : une correction d'un bit ; sa
  // confiance est 2 x |95 - 130| / 210 = 0,33. `doubtful1` (140, confiance 0,10) et `doubtful2` (150,
  // confiance 0,19) sont lues blanches, justes, mais encore plus douteuses.

  it('corrige la cellule la plus douteuse', () => {
    const marker = newDetector().getMarker(warpedCard(bits, { [wrong]: 95 }), SQUARE, THRESHOLD)
    expect(marker?.id).toBe(4)
    expect(marker?.hammingDistance).toBe(1)
  })

  it('corrige la deuxième cellule la plus douteuse', () => {
    const marker = newDetector().getMarker(warpedCard(bits, { [wrong]: 95, [doubtful1]: 140 }), SQUARE, THRESHOLD)
    expect(marker?.id).toBe(4)
    expect(marker?.hammingDistance).toBe(1)
  })

  // Casse détectée : ne pas regarder le rang. Une vraie carte floue se trompe sur une de ses
  // cellules les plus douteuses ; un décor qui se trouve à un bit d'un code se trompe sur une
  // cellule quelconque (la lettre B de l'interface, lue « carte 85 » ; 2 mauvaises cartes validées
  // sur 300 séquences simulées).
  it('ne corrige pas une cellule qui n’est pas parmi les deux plus douteuses', () => {
    const image = warpedCard(bits, { [wrong]: 95, [doubtful1]: 140, [doubtful2]: 150 })
    expect(newDetector().getMarker(image, SQUARE, THRESHOLD)).toBeNull()
  })

  // Casse détectée : corriger un quadrilatère très allongé. Un bandeau, une étiquette ou un badge
  // (3 fois plus large que haut) n'est pas une carte vue de face, et sa lecture n'est pas fiable.
  it('ne corrige pas un quadrilatère trois fois plus large que haut', () => {
    const marker = newDetector().getMarker(warpedCard(bits, { [wrong]: 95 }), ELONGATED, THRESHOLD)
    expect(marker).toBeNull()
  })

  // Garde-fou : une carte vue de très biais reste lisible quand la lecture est exacte
  // (60 px de côté à 75° d'inclinaison : lue à 100 % avant comme après).
  it('lit sans correction un quadrilatère allongé', () => {
    const marker = newDetector().getMarker(warpedCard(bits), ELONGATED, THRESHOLD)
    expect(marker?.id).toBe(4)
    expect(marker?.hammingDistance).toBe(0)
  })
})
