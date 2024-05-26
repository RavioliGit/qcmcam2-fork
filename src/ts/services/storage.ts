import Dexie from '../libs/dexie.js'

const db = new Dexie('db_qcmcam2')
db.version(1).stores({
  store_data: 'uid,data',
  store_questions: 'uid,data',
  store_qcms: 'uid,data',
  store_settings: 'uid,data'
})
export const storage = {
  isAvailable (): boolean {
    if (this.db === null) return false
    return true
  },
  db,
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
