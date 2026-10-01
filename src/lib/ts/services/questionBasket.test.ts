import { describe, it, expect, vi, beforeEach } from 'vitest'
import { get } from 'svelte/store'

// sessionStorage factice : le module le lit dès son import, d'où le
// resetModules + import dynamique à chaque test.
function fakeSessionStorage (initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v) },
    removeItem: (k: string) => { data.delete(k) },
    data
  }
}

async function load (initial: Record<string, string> = {}) {
  const storage = fakeSessionStorage(initial)
  vi.stubGlobal('sessionStorage', storage)
  vi.resetModules()
  const basket = await import('./questionBasket')
  return { storage, ...basket }
}

describe('questionBasket', () => {
  beforeEach(() => { vi.unstubAllGlobals() })

  it('dépose un instantané indépendant de l’objet d’origine', async () => {
    const { questionBasket, addToBasket } = await load()
    const question = { _content: 'Q1', _answers: [{ _content: 'A', _isCorrect: true }] }
    addToBasket(question, 'Q1')
    question._content = 'modifiée'
    const items = get(questionBasket)
    expect(items).toHaveLength(1)
    expect(items[0].data._content).toBe('Q1')
    expect(items[0].label).toBe('Q1')
  })

  it('persiste en sessionStorage et se relit au chargement', async () => {
    const first = await load()
    first.addToBasket({ _content: 'Q1' }, 'Q1')
    first.addToBasket({ _content: 'Q2' }, 'Q2')
    const saved = Object.fromEntries(first.storage.data)
    const second = await load(saved)
    expect(get(second.questionBasket).map(item => item.label)).toEqual(['Q1', 'Q2'])
  })

  it('retire un élément et se vide', async () => {
    const { questionBasket, addToBasket, removeFromBasket, emptyBasket, getBasketItem, storage } = await load()
    addToBasket({ _content: 'Q1' }, 'Q1')
    addToBasket({ _content: 'Q2' }, 'Q2')
    const [a, b] = get(questionBasket)
    expect(a.key).not.toBe(b.key)
    removeFromBasket(a.key)
    expect(get(questionBasket).map(item => item.label)).toEqual(['Q2'])
    expect(getBasketItem(b.key)?.label).toBe('Q2')
    emptyBasket()
    expect(get(questionBasket)).toEqual([])
    expect(storage.data.size).toBe(0)
  })

  it('ignore un contenu stocké illisible', async () => {
    const { questionBasket } = await load({ 'qcmcam2-question-basket': '{pas du json' })
    expect(get(questionBasket)).toEqual([])
  })
})
