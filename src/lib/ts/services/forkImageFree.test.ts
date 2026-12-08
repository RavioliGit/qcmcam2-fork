import { describe, expect, it } from 'vitest'
import { countLegacyFree, formatFree, freeStyles, parseFree, patchLegacyFree } from './forkImageFree'

describe('forkImageFree', () => {
  it('lee y escribe el formato de diapositiva y el antiguo', () => {
    expect(parseFree('s 1 2 30 20 90')).toEqual({ x: 1, y: 2, w: 30, h: 20, r: 90, s: true })
    expect(parseFree('1 2 3 4 0')).toEqual({ x: 1, y: 2, w: 3, h: 4, r: 0 })
    expect(parseFree('s 1 2 3')).toBeNull()
    expect(formatFree({ x: 1, y: 2, w: 30, h: 20, r: 450, s: true })).toBe('s 1 2 30 20 90')
    expect(freeStyles({ x: 1, y: 2, w: 30, h: 20, r: 0, s: true })['--fork-w']).toBe('30')
    expect(freeStyles({ x: 1, y: 2, w: 3, h: 4, r: 0 })['--fork-w']).toBe('3em')
  })

  it('cuenta y sustituye solo las imágenes antiguas, en orden', () => {
    const html = '<p><img data-fork-free="1 2 3 4 0" style="width:5em;--fork-x:1em;--fork-y:2em;--fork-w:3em;--fork-h:4em;--fork-r:0deg" src="a.png">' +
      '<img data-fork-free="s 1 1 10 10 0" src="b.png"><img src="c.png" data-fork-free="0 0 2 2 45"></p>'
    expect(countLegacyFree(html)).toBe(2)
    const out = patchLegacyFree(html, [{ x: 5, y: 6, w: 20, h: 15, r: 0, s: true }, { x: 0, y: 0, w: 8, h: 8, r: 45, s: true }])
    expect(countLegacyFree(out)).toBe(0)
    expect(out).toContain('data-fork-free="s 5 6 20 15 0" style="width:5em;--fork-x:5;--fork-y:6;--fork-w:20;--fork-h:15;--fork-r:0deg;" src="a.png"')
    expect(out).toContain('data-fork-free="s 1 1 10 10 0" src="b.png"')
    expect(out).toContain('<img style="--fork-x:0;--fork-y:0;--fork-w:8;--fork-h:8;--fork-r:45deg;" src="c.png" data-fork-free="s 0 0 8 8 45">')
  })
})
