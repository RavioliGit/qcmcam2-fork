import Qcm from './qcm.js'
import storage from '../services/storage.js'
import Question from './question.js'

type entry = [string, string, Question]

export default class QcmList {
  private _list: entry[]

  constructor () {
    this._list = []
  }

  save (): void {
    if (storage.isAvailable()) {
      storage.db.put('store_data', { uid: 'QCMCamQcms', data: this })
    }
  }

  importQcm (content: string, name: string): Qcm | undefined {
    const qcm = Qcm.import(content, name)
    if (qcm !== undefined) {
      qcm.save()
      this._list.push([ qcm.id, qcm.name, qcm.questions[0] ])
      return qcm
    } else return undefined
  }

  removeQcmReference (id: number): boolean {
    if (this._list[id] !== undefined) {
      this._list.splice(id, 1)
      this.save()
      return true
    } else return false
  }

  deleteQcmById (qcmId: string): boolean {
    for (const [ key, qcm ] of this._list.entries()) {
      if (qcm[0] === qcmId) {
        this._list.splice(key, 1)
        if (storage.isAvailable()) {
          storage.db.remove('store_qcms', qcmId)
        }
      }
    }
    return false
  }

  getQcmIndex (qcmId: string): number | undefined {
    for (const [ key, qcm ] of this._list.entries()) {
      if (qcm[0] === qcmId) return key
    }
  }

  static remake (qcms: QcmList): entry[] {
    const newQcms = new QcmList()
    for (const qcm of qcms._list) {
      newQcms._list.push(qcm)
      if (qcm[2] !== undefined) {
        const arrayOfOnequestion = Question.remake([qcm[2]])
        newQcms._list[newQcms._list.length - 1][2] = arrayOfOnequestion[0]
      }
    }
    return newQcms.list
  }

  get list (): entry[] {
    return this._list
  }

  set list (qcms: entry[]) {
    this._list = qcms
  }
}
