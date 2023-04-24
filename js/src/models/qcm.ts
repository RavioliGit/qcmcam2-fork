import type Question from './question.js'

function uuidv4 (): string {
  return (String([1e7]) + String(-1e3) + String(-4e3) + String(-8e3) + String(-1e11)).replace(/[018]/g, c => (Number(c) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(c) / 4).toString(16)
  )
}

export default class Qcm {
  private _name: string
  private _type: string
  private readonly _questions: Question[]
  private _code: string
  private readonly _id: string

  constructor (name: string, type: string) {
    this._name = name
    this._type = type
    this._code = ''
    this._id = uuidv4()
    this._questions = []
  }

  removeQuestion (id: number): Question[] {
    if (this._questions[id] !== undefined) this._questions.splice(id, 1)
    return this._questions
  }

  addQuestion (question: Question): void {
    this._questions.push(question)
  }

  moveQuestionUp (id: number): Question[] {
    if (this._questions[id] !== undefined || id > 0) {
      const question = this._questions[id]
      this._questions.splice(id, 1).splice(id - 1, 0, question)
    }
    return this._questions
  }

  moveQuestionDown (id: number): Question[] {
    if (this._questions[id] !== undefined || id < this._questions.length - 1) {
      const question = this._questions[id]
      this._questions.splice(id, 1).splice(id + 1, 0, question)
    }
    return this._questions
  }

  moveQuestionOnTop (id: number): Question[] {
    if (this._questions[id] !== undefined || id > 0) {
      const question = this._questions[id]
      this._questions.splice(id, 1).splice(0, 0, question)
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

  get name (): string {
    return this._name
  }

  set name (name) {
    this._name = name
  }

  get type (): string {
    return this._type
  }

  set type (type) {
    this._type = type
  }

  get code (): string {
    return this._code
  }

  set code (code) {
    this._code = code
  }

  get id (): string {
    return this._id
  }

  get questions (): Question[] {
    return this._questions
  }
}
