import { writable, get } from 'svelte/store'

// Panier de questions de l'éditeur classique : on y dépose des copies de
// questions pour les coller dans un autre QCM. Chaque élément est un instantané
// (données brutes de Question, champs privés `_content`, `_answers`…) et non un
// identifiant Dexie : la question d'origine peut être modifiée ou supprimée
// sans altérer ce qui a été copié. Le collage réhydrate via Question.remake().
// Rangé en sessionStorage : le panier survit à un rechargement mais disparaît
// avec la session de navigateur.

export interface BasketItem {
  key: string
  label: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any
}

const STORAGE_KEY = 'qcmcam2-question-basket'

function readStorage (): BasketItem[] {
  try {
    const raw = globalThis.sessionStorage?.getItem(STORAGE_KEY)
    if (raw === null || raw === undefined) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as BasketItem[] : []
  } catch {
    return []
  }
}

function writeStorage (items: BasketItem[]): void {
  try {
    if (items.length === 0) globalThis.sessionStorage?.removeItem(STORAGE_KEY)
    else globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    // quota dépassé ou stockage bloqué : le panier reste en mémoire pour l'onglet
  }
}

export const questionBasket = writable<BasketItem[]>(readStorage())
questionBasket.subscribe(writeStorage)

let counter = 0

/** Dépose une copie figée de la question (objet sérialisable) dans le panier. */
export function addToBasket (question: object, label: string): void {
  const data: unknown = JSON.parse(JSON.stringify(question))
  counter++
  const key = String(Date.now()) + '-' + String(counter)
  questionBasket.update(items => [...items, { key, label, data }])
}

export function removeFromBasket (key: string): void {
  questionBasket.update(items => items.filter(item => item.key !== key))
}

export function emptyBasket (): void {
  questionBasket.set([])
}

export function getBasketItem (key: string): BasketItem | undefined {
  return get(questionBasket).find(item => item.key === key)
}
