import { openDB, type DBSchema, deleteDB, wrap, unwrap } from '../../libs/idb7.1.1.js'
import type Question from '../models/question.js'
import type Qcm from '../models/qcm.js'

interface MyDB extends DBSchema {
  'questionItem': {
    uid: string
    data: Question
  }
  'qcmItem': {
    uid: string
    data: Qcm
  }
  'listsItem': {
    uid: string
    data: any
  }
}

export const storage = {
  isAvailable (): boolean {
    if (this.db === null) return false
    return true
  },
  db: await openDB<MyDB>('db_qcmcam', 3, {
    upgrade (db) {
      console.log(db.objectStoreNames)
      if (!db.objectStoreNames.contains('store_data')) db.createObjectStore('store_data', { keyPath: 'uid' })
      if (!db.objectStoreNames.contains('store_questions'))db.createObjectStore('store_questions', { keyPath: 'uid' })
      if (!db.objectStoreNames.contains('store_qcms'))db.createObjectStore('store_qcms', { keyPath: 'uid' })
    }
  }),
  session: {
    get (key: sessionValueName) {
      const value = sessionStorage.getItem(key)
      if (value !== null) return value
    },
    set (key: string, value: string) {
      sessionStorage.setItem(key, value)
    }
  }
}

type sessionValueName = string
export default storage
