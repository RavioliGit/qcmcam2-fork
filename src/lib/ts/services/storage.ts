import Dexie, { type Table } from 'dexie'
import type Question from '../models/question'
import type Qcm from '../models/qcm'
import type { Config } from '../models/config'
import type Session from '../models/session'
import type Student from '../models/student'
import type Section from '../models/section'

export interface SerializableGroup {
  _name: string;
  _id: number;
  _size: number;
  _subgroups: number[][];
}

export interface StoreData {
  uid: string
  data: string
}

export interface StoreQuestions {
  uid?: number
  data: Question
}

export interface StoreQcms {
  uid?: number
  data: Qcm
}

export interface StoreSettings {
  uid: string
  data: Config
}

export interface StoreSessions {
  uid?: number
  data: Session
}

export interface StoreStudents {
  uid?: number
  data: Student
}

export interface StoreGroups {
  uid?: number
  data: SerializableGroup
}

export interface LinksGroupsStudents {
  uid?: number
  groupid: number
  studentid: number
}

export interface StoreSections {
  uid?: number
  data: Section
}

class MyDatabase extends Dexie {
  store_data!: Table<StoreData, string>
  store_questions!: Table<StoreQuestions, number>
  store_qcms!: Table<StoreQcms, number>
  store_settings!: Table<StoreSettings, string>
  store_sessions!: Table<StoreSessions, number>
  store_students!: Table<StoreStudents, number>
  store_groups!: Table<StoreGroups, number>
  links_groups_students!: Table<LinksGroupsStudents, number>
  store_sections!: Table<StoreSections, number>

  constructor () {
    super('db_qcmcam2')
    this.version(4).stores({
      store_data: 'uid,data',
      store_questions: '++uid,data',
      store_qcms: '++uid,data',
      store_settings: 'uid,data',
      store_sessions: '++uid,data',
      store_students: '++uid,data',
      store_groups: '++uid,data',
      links_groups_students: '++uid,groupid,studentid'
    })
    this.version(5).stores({
      store_data: 'uid,data',
      store_questions: '++uid,data',
      store_qcms: '++uid,data',
      store_settings: 'uid,data',
      store_sessions: '++uid,data',
      store_students: '++uid,data',
      store_groups: '++uid,data',
      links_groups_students: '++uid,groupid,studentid',
      store_sections: '++uid,data'
    })
  }
}

const db = new MyDatabase()

// Rattrapage d'un vieux schéma local incompatible : le commit d521503 (oct. 2024) a
// changé la clé primaire de store_questions/store_qcms ('uid' simple → '++uid' auto-
// incrémenté) SANS jamais incrémenter le numéro de version Dexie (resté 4) — or
// IndexedDB/Dexie ne sait pas migrer un changement de clé primaire au sein d'une même
// version ("UpgradeError: Not yet support for changing primary key"). Tout navigateur
// ayant déjà ouvert l'appli avec l'ancien schéma (avant ce commit) reste bloqué à
// l'ouverture pour toujours, la base étant inaccessible aussi bien à l'ancien qu'au
// nouveau code. Symptôme observé en pratique sur GitLab Pages : cette page a longtemps
// servi un très vieux build (pipeline de déploiement cassée, corrigée séparément), donc
// des navigateurs de test y avaient déjà créé une base avec l'ancien schéma. Comme ces
// données sont de toute façon déjà 100% inaccessibles via l'appli dans cet état, le seul
// rattrapage possible est de repartir d'une base vide plutôt que de planter en boucle —
// une seule tentative par onglet (drapeau sessionStorage) pour éviter une boucle de
// rechargement si la suppression elle-même échouait pour une autre raison. Selon le
// point où l'erreur est observée, Dexie la présente sous deux formes différentes
// (confirmé par test) : l'échec de db.open() lui-même est la UpgradeError brute ; toute
// requête ultérieure sur la base (désormais fermée) reçoit une DatabaseClosedError dont
// `.inner` est cette même UpgradeError d'origine — d'où la vérification sur les deux
// niveaux plutôt que sur un seul.
function isUnsupportedPrimaryKeyChangeError (error: unknown): boolean {
  const err = error as { name?: string, message?: string, inner?: { name?: string, message?: string } } | undefined
  for (const candidate of [err, err?.inner]) {
    if (candidate?.name === 'UpgradeError' && typeof candidate.message === 'string' && candidate.message.includes('primary key')) {
      return true
    }
  }
  return false
}

const DB_RECOVERY_FLAG = 'QCMCamDbRecoveryAttempted'
db.open().catch((error: unknown) => {
  if (!isUnsupportedPrimaryKeyChangeError(error)) {
    console.error('Erreur d’ouverture de la base de données locale', error)
    return
  }
  if (sessionStorage.getItem(DB_RECOVERY_FLAG) === '1') {
    console.error('Base de données locale incompatible : la réinitialisation automatique a déjà été tentée sans succès', error)
    return
  }
  sessionStorage.setItem(DB_RECOVERY_FLAG, '1')
  void Dexie.delete('db_qcmcam2').then(() => { window.location.reload() })
})

export const storage = {
  isAvailable (): boolean {
    if (this.db === null) return false
    return true
  },
  db,
  session: {
    get (key: string) {
      const value = sessionStorage.getItem(key)
      if (value !== null) return value
    },
    set (key: string, value: string) {
      sessionStorage.setItem(key, value)
    }
  }
}

export default storage
