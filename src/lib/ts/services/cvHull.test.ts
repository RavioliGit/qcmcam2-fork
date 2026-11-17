import { describe, it, expect } from 'vitest'
import CV from '../../js/cv.js'

// Enveloppe convexe de cv.js, utilisée pour les cartes sans bordure dont le contour est encoché.

interface Point { x: number, y: number }

function sortedKey (points: Point[]): string[] {
  return points.map(p => `${p.x},${p.y}`).sort()
}

describe('CV.convexHull', () => {
  it('rend les 4 coins d’un carré encoché', () => {
    // contour d'un carré de 50 px dont chaque bord a une encoche de 10 px de profondeur
    const contour: Point[] = []
    for (let x = 0; x <= 50; x += 5) contour.push({ x, y: (x >= 20 && x <= 30) ? 10 : 0 })
    for (let y = 5; y <= 50; y += 5) contour.push({ x: (y >= 20 && y <= 30) ? 40 : 50, y })
    for (let x = 45; x >= 0; x -= 5) contour.push({ x, y: (x >= 20 && x <= 30) ? 40 : 50 })
    for (let y = 45; y > 0; y -= 5) contour.push({ x: (y >= 20 && y <= 30) ? 10 : 0, y })

    expect(sortedKey(CV.convexHull(contour))).toEqual(['0,0', '0,50', '50,0', '50,50'])
  })

  it('ignore les doublons et les points alignés', () => {
    const points: Point[] = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 3 }, { x: 0, y: 0 }]
    expect(CV.convexHull(points).length).toBeLessThanOrEqual(2)
  })

  it('entrée vide, d’un point, de deux points : pas d’exception', () => {
    expect(CV.convexHull([])).toHaveLength(0)
    expect(CV.convexHull([{ x: 4, y: 4 }])).toHaveLength(1)
    expect(CV.convexHull([{ x: 4, y: 4 }, { x: 4, y: 4 }])).toHaveLength(1)
    expect(CV.convexHull([{ x: 0, y: 0 }, { x: 5, y: 5 }])).toHaveLength(2)
  })

  it('un polygone déjà convexe est rendu tel quel', () => {
    const triangle: Point[] = [{ x: 10, y: 0 }, { x: 0, y: 10 }, { x: 20, y: 20 }]
    expect(sortedKey(CV.convexHull(triangle))).toEqual(sortedKey(triangle))
  })

  it('rend les mêmes objets que ceux de l’entrée', () => {
    const points: Point[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 5, y: 5 }, { x: 0, y: 10 }]
    for (const vertex of CV.convexHull(points)) expect(points).toContain(vertex)
  })
})
