/* eslint-disable @typescript-eslint/space-before-blocks */
import Question from './question.js'
import utils from '../services/utils.js'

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

  constructor (name: string, type: qcmType) {
    this._name = name
    this._type = type
    this._id = uuidv4()
    this._questions = []
  }

  addQuestion (question: Question): void {
    this._questions.push(question)
  }

  removeQuestion (id: number): Question[] {
    if (this._questions[id] !== undefined) this._questions.splice(id, 1)
    return this._questions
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

  getQuestion (id: number): Question {
    return this._questions[id]
  }

  static getById (qcms: Qcm[], id: string): Qcm | undefined {
    for (const qcm of qcms){
      if (qcm.id === id) return qcm
    }
    return undefined
  }

  getHTML (): HTMLElement {
    const container = utils.DOM.create('div', { class: 'container' })
    for (const question of this._questions) {
      const questionContainer = utils.DOM.create('div', { class: 'question' })
      const questionContent = utils.DOM.create('header', { class: 'question-content ' + question.type })
      questionContent.innerHTML = question.content
      questionContainer.appendChild(questionContent)
      const answersContainer = utils.DOM.create('ol', { class: 'answers ' + question.type })
      answersContainer.type = 'A'
      for (const answer of question.answers){
        const answerContent = utils.DOM.create('li', { class: 'answer ' + question.type })
        answerContent.innerHTML = answer.content
        if (answer.isCorrect) answerContent.classList.add('is-correct')
        answersContainer.appendChild(answerContent)
      }
      container.appendChild(questionContainer)
      container.appendChild(answersContainer)
      container.appendChild(document.createElement('hr'))
    }
    return container
  }

  static import (textContent: string, filename: string | undefined): Qcm | undefined {
    if (textContent === '') return undefined
    const json = JSON.parse(textContent)
    if (json !== null) {
      if (json.name !== undefined) { // qcm v2 found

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
  }

  static remake (qcms: Qcm[]): Qcm[] {
    const remakeQcms = []
    for (const qcm of qcms) {
      const newQcm = new Qcm(qcm._name, qcm._type)
      newQcm.questions = Question.remake(qcm._questions)
      remakeQcms.push(newQcm)
    }
    return remakeQcms
  }

  export (): string {
    const questions = []
    for (const question of this._questions) {
      questions.push(question.export())
    }
    return JSON.stringify({ id: this._id, name: this._name, type: this._type, questions })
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
}
