/* eslint-disable @typescript-eslint/space-before-blocks */
export default class Question {
  private _content: string
  private readonly _answers: string[]
  private readonly _goodAnswers: number[]

  constructor (content: string) {
    this._content = content
    this._answers = []
    this._goodAnswers = []
  }

  get answers (): string[] {
    return this._answers
  }

  get content (): string {
    return this._content
  }

  set content (content: string){
    this._content = content
  }

  addAnwser (anwser: string): void {
    if (this._answers.includes(anwser)) {
      this._answers.push(anwser)
    }
  }

  removeAnswer (id: number): string[] {
    if (this._answers[id] !== undefined) this._answers.splice(id, 1)
    return this._answers
  }

  addGoodAnswer (id: number): number[] {
    if (!this._goodAnswers.includes(id)) this._goodAnswers.push(id)
    return this._goodAnswers
  }

  removeGoodAnswer (id: number): number[] {
    if (this._goodAnswers.includes(id)) this._goodAnswers.splice(this._goodAnswers.indexOf(id), 1)
    return this._goodAnswers
  }

  moveAnswerToTop (id: number): string[] {
    return this.moveAnswer(id, 'top')
  }

  moveAnswerToBottom (id: number): string[] {
    return this.moveAnswer(id, 'bottom')
  }

  moveAnswerUp (id: number): string[] {
    return this.moveAnswer(id, 'moveup')
  }

  moveAnswerDown (id: number): string[] {
    return this.moveAnswer(id, 'movedown')
  }

  moveAnswer (id: number, direction: string): string[] {
    if (this._answers[id] !== undefined) {
      const answer = this._answers[id]
      this._answers.splice(id, 1)
      if (direction === 'moveup' && id > 0) {
        this._answers.splice(id - 1, 0, answer)
      } else if (direction === 'movedown' && id < this._answers.length - 1) {
        this._answers.splice(id + 1, 0, answer)
      } else if (direction === 'top') {
        this._answers.splice(0, 0, answer)
      } else if (direction === 'bottom') {
        this.answers.push(answer)
      }
    }
    return this._answers
  }
}
