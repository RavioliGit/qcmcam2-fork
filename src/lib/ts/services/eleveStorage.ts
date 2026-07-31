// Historique local des passages du lecteur autonome élève — base Dexie
// dédiée et isolée (nom distinct de db_qcmcam2), volontairement découplée de
// storage.ts/Session (pensés pour l'enseignant, couplés à Group/Student
// réels). Anonyme par construction : aucune identité stockée, seulement le
// QCM, la date et le score.
import Dexie, { type Table } from 'dexie'
import type { EleveLink } from '../models/eleveLink'

export type EleveQcmFormat = 'qcmcam2' | 'qcmcam1' | 'markdown' | 'aiken'

export interface EleveAttempt {
  uid?: number
  qcmKey: string // instance::token::path, voir eleveLink.ts#eleveLinkKey
  qcmName: string
  link: EleveLink
  date: number // Date.now()
  score: number
  total: number
  // Contenu brut mis en cache à chaque tentative : permet de "refaire" même
  // si le partage a changé/disparu entretemps, avec un score toujours
  // cohérent avec ce qui a réellement été passé (voir EleveHistory.svelte).
  rawContent: string
  format: EleveQcmFormat
}

class EleveDatabase extends Dexie {
  attempts!: Table<EleveAttempt, number>
  constructor () {
    super('db_qcmcam2_eleve')
    this.version(1).stores({
      attempts: '++uid,qcmKey,date'
    })
  }
}

const db = new EleveDatabase()

export async function saveAttempt (attempt: Omit<EleveAttempt, 'uid'>): Promise<void> {
  await db.attempts.add(attempt)
}

export async function listAttempts (): Promise<EleveAttempt[]> {
  return await db.attempts.orderBy('date').reverse().toArray()
}

export async function latestAttemptFor (qcmKey: string): Promise<EleveAttempt | undefined> {
  return await db.attempts.where('qcmKey').equals(qcmKey).last()
}

export async function deleteAttemptsForQcm (qcmKey: string): Promise<void> {
  await db.attempts.where('qcmKey').equals(qcmKey).delete()
}

export async function clearAllAttempts (): Promise<void> {
  await db.attempts.clear()
}
