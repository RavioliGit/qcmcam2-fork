import type Question from './question'

export default class Votes {
  private _markerAnswers: Record<number, Record<number, voteRecord>>
  private readonly _minVues: number
  private readonly _simpleInterval: number
  private readonly _multiInterval: number
  private _questionNumber: number
  private _question: Question | undefined

  constructor () {
    this._markerAnswers = {}
    this._minVues = 4
    this._simpleInterval = 1000
    this._multiInterval = 3500
    this._questionNumber = 0
  }

  setQuestion (questionNumber: number, question: Question): void {
    this._questionNumber = questionNumber
    this._question = question
  }

  analyseAnswers (answers: Record<number, string>): Record<number, Record<number, voteRecord>> {
    for (const id in answers) {
      this.setAnswer(Number(id), answers[id])
    }
    return this._markerAnswers
  }

  addMarker (id: number): void {
    if (this._markerAnswers[id] === undefined) {
      this._markerAnswers[id] = {}
    }
  }

  addMarkerAnswerOfQuestion (id: number, value: string, timestamp: number): boolean {
    if (this._markerAnswers[id][this._questionNumber] === undefined) {
      this._markerAnswers[id][this._questionNumber] = {
        value: [],
        nbvotes: 0,
        timestamp,
        newvalue: false,
        temporaryValue: value,
        vues: 1,
        history: []
      }
      return true
    } return false
  }

  // todo : gérer les réponses multiples
  setAnswer (id: number, value: string): void {
    const timestamp = Date.now()
    this.addMarker(id)
    const markerAnswers = this._markerAnswers[id][this._questionNumber]
    if (this.addMarkerAnswerOfQuestion(id, value, timestamp)) {
      // do nothing
    } else if (markerAnswers.temporaryValue !== value) {
      // valeur différente, mise à jour de la valeur et remise à zéro du compteur de vues.
      markerAnswers.temporaryValue = value
      markerAnswers.vues = 1
      markerAnswers.timestamp = timestamp
    } else {
      // on vient de voir la même valeur, on ajoute une vue.
      markerAnswers.vues++
      if (markerAnswers.vues > this._minVues && this._question !== undefined) {
        // le nombre de vues est suffisant, on valide la réponse.
        if (!this._question.multipleAnswerMode && !markerAnswers.value.includes(value)) {
          if (markerAnswers.nbvotes === 0) {
            markerAnswers.value.push(value)
            markerAnswers.history.push([ value, '+' ])
            markerAnswers.nbvotes++
          } else if (markerAnswers.timestamp + this._simpleInterval < timestamp) {
            markerAnswers.value[0] = value
            markerAnswers.nbvotes++
            markerAnswers.timestamp = timestamp
            markerAnswers.newvalue = true
            markerAnswers.history.push([ value, '+' ])
          }
        } else if (this._question.multipleAnswerMode) {
          // pas encore assez de votes, on comptabilise le nombre de vues dans le temps
          if (markerAnswers.nbvotes === 0) {
            markerAnswers.value.push(value)
            markerAnswers.newvalue = true
            markerAnswers.nbvotes++
            markerAnswers.timestamp = timestamp
            markerAnswers.history.push([ value, '+' ])
          } else if (markerAnswers.timestamp + this._multiInterval < timestamp) {
            markerAnswers.vues = 1
            markerAnswers.nbvotes++
            markerAnswers.timestamp = timestamp
            if (!markerAnswers.value.includes(value)) {
              markerAnswers.value.push(value)
              markerAnswers.newvalue = true
              markerAnswers.history.push([ value, '+' ])
            } else {
              markerAnswers.value = markerAnswers.value.filter(o => o !== value)
              markerAnswers.newvalue = false
              markerAnswers.history.push([ value, '-' ])
            }
          }
        }
      }
    }
  }

  getAnswersOfQuestion (id: number): Record<string, number> {
    const records: Record<string, number> = {}
    for (const markerId in this._markerAnswers) {
      if (this._markerAnswers[markerId][id] !== undefined) {
        const answers = this._markerAnswers[markerId][id].value
        for (const letter of answers) {
          if (records[letter] === undefined) {
            records[letter] = 1
          } else {
            records[letter]++
          }
        }
      }
    }
    return records
  }

  static remake (voteObject: any): any {
    const votes = new Votes()
    votes._markerAnswers = voteObject._markerAnswers
    votes._questionNumber = voteObject._questionNumber
    return votes
  }

  get markersAnswers (): Record<number, Record<number, voteRecord>> {
    return this._markerAnswers
  }
}

interface voteRecord {
  value: string[]
  nbvotes: number
  timestamp: number
  newvalue: boolean
  temporaryValue: string
  vues: number
  history: Array<[string, string]>
}
