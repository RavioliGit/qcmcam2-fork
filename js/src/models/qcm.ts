import Question from './question.js'
import storage from '../services/storage.js'

// un qcm est un ensemble de questions
// qcmType indique la façon dont est édité/enregistré le qcm (code)
// qcmcam1 devra être converti en questionnaire qcmcam2
type qcmType = 'qcmcam1' | 'markdown' | 'qcmcam2'

function uuidv4 (): string {
  return (String([1e7]) + String(-1e3) + String(-4e3) + String(-8e3) + String(-1e11)).replace(/[018]/g, c => (Number(c) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(c) / 4).toString(16)
  )
}

export default class Qcm {
  private _name: string
  private _type: qcmType
  private _questions: Question[]
  private readonly _id: string
  private _coloredAnswers: boolean
  private _colors: string[]
  private _vignette: string

  constructor (name: string, type: qcmType, id?: string) {
    this._name = name
    this._type = type
    this._id = id === undefined ? uuidv4() : id
    this._questions = []
    this._coloredAnswers = false
    this._colors = [ '', '', '', '' ]
    this._vignette = ''
  }

  addQuestion (question: Question): void {
    this._questions.push(question)
  }

  createQuestion (text: string): void {
    const question = new Question(text)
    this._questions.push(question)
  }

  removeQuestion (id: number): Question[] {
    if (this._questions[id] !== undefined) this._questions.splice(id, 1)
    return this._questions
  }

  moveQuestionUp (id: number): Question[] {
    if (this._questions[id] !== undefined || id > 0) {
      const question = this._questions[id]
      this._questions.splice(id, 1)
      this._questions.splice(id - 1, 0, question)
    }
    return this._questions
  }

  moveQuestionDown (id: number): Question[] {
    if (this._questions[id] !== undefined || id < this._questions.length - 1) {
      const question = this._questions[id]
      this._questions.splice(id, 1)
      this._questions.splice(id + 1, 0, question)
    }
    return this._questions
  }

  moveQuestionOnTop (id: number): Question[] {
    if (this._questions[id] !== undefined || id > 0) {
      const question = this._questions[id]
      this._questions.splice(id, 1)
      this._questions.splice(0, 0, question)
    }
    return this._questions
  }

  moveQuestionToBottom (id: number): Question[] {
    if (this._questions[id] !== undefined || id < this._questions.length - 1) {
      const question = this._questions[id]
      this._questions.splice(id, 1)
      this._questions.push(question)
    }
    return this._questions
  }

  getQuestion (id: number): Question {
    return this._questions[id]
  }

  save (): void {
    if (storage.isAvailable()) {
      storage.db.put('store_qcms', { data: this, uid: this._id })
    }
  }

  copy (): Qcm {
    const newQcm = new Qcm('Copie de ' + this.name, this.type)
    newQcm.questions = this.questions
    newQcm.coloredAnswers = this.coloredAnswers
    newQcm.colors = this.colors
    newQcm.vignette = this.vignette
    return newQcm
  }

  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  static async load (id: string) {
    const result = await storage.db.get('store_qcms', id)
    if (result !== undefined) return Qcm.remake(result.data)
    else return undefined
  }

  static getById (qcms: Qcm[], id: string): Qcm | undefined {
    for (const qcm of qcms) {
      if (qcm.id === id) return qcm
    }
    return undefined
  }

  static import (textContent: string, filename: string | undefined): Qcm | undefined {
    if (textContent === '') return undefined
    try {
      const json = JSON.parse(textContent)
      if (json !== null) {
        if (json._type === 'qcmcam2') { // qcm v2 found
          return Qcm.remake(json)
        } else if (json[0] !== undefined && filename !== undefined) { // qcm v1 found
          let count = 0
          const qcm = new Qcm(filename.split('.').slice(0, -1).join('.'), 'qcmcam2')
          while (json[count] !== undefined) {
            const question = Question.importQcmV1(json[count])
            if (question !== undefined) qcm.addQuestion(question)
            count++
          }
          return qcm
        }
      } else return undefined
    } catch (e) {
      alert('Fichier non pris en charge')
      console.log('Parsing error', e)
      return undefined
    }
  }

  static remake (qcm: Qcm): Qcm {
    const newQcm = new Qcm(qcm._name, qcm._type, qcm._id)
    newQcm.coloredAnswers = qcm._coloredAnswers
    newQcm.colors = qcm._colors
    newQcm.vignette = qcm._vignette
    newQcm.questions = Question.remake(qcm._questions)
    return newQcm
  }

  export (): string {
    return JSON.stringify(this)
  }

  get name (): string {
    return this._name
  }

  set name (name) {
    this._name = name
  }

  get type (): qcmType {
    return this._type
  }

  set type (type: qcmType) {
    this._type = type
  }

  get id (): string {
    return this._id
  }

  get questions (): Question[] {
    return this._questions
  }

  set questions (questions: Question[]) {
    this._questions = questions
  }

  get coloredAnswers (): boolean {
    return this._coloredAnswers
  }

  set coloredAnswers (truefalse: boolean) {
    this._coloredAnswers = truefalse
  }

  get colors (): string[] {
    return this._colors
  }

  set colors (arrayOfFourColors: string[]) {
    this._colors = arrayOfFourColors
  }

  get vignette (): string {
    return this._vignette
  }

  set vignette (base64Image: string) {
    this._vignette = base64Image
  }
}
