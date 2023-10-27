import Answer from './answer.js'

// a question has a content and a max of 4 answers
type questionType = 'text' | 'questionWithMedia' | 'answersWithMedia' | 'questionAndAnswersWithMedia'
type displayModes = 'classic' | 'imageAbove' | 'imageAside' | 'imagesInAnswers'

/* eslint-disable @typescript-eslint/space-before-blocks */
export default class Question {
  private _content: string
  private _source: string
  private _type: questionType
  private _answers: Answer[]
  private _ordered: boolean
  private _displayMode: displayModes
  private _shuffleMode: boolean
  private _mutlipleAnswerMode: boolean
  private _timedMode: boolean
  private _duration: number
  private _textSize: number

  constructor (content: string) {
    this._content = content
    this._source = ''
    this._answers = []
    this._type = 'text'
    this._ordered = true
    this._displayMode = 'classic'
    this._shuffleMode = false
    this._mutlipleAnswerMode = false
    this._timedMode = false
    this._duration = 0
    this._textSize = 1
  }

  addAnwser (answer: string): Answer {
    if (this._answers.length > 3) alert('Attention, il y a déjà 4 réponses enregistrées\nPenser à supprimer !')
    const theAnswer = new Answer(answer)
    if (!this._answers.includes(theAnswer)) {
      this._answers.push(theAnswer)
    }
    return theAnswer
  }

  removeAnswer (id: number): void {
    if (this._answers[id] !== undefined) this._answers.splice(id, 1)
  }

  moveAnswerToTop (id: number): void {
    this.moveAnswer(id, 'top')
  }

  moveAnswerToBottom (id: number): void {
    this.moveAnswer(id, 'bottom')
  }

  moveAnswerUp (id: number): void {
    this.moveAnswer(id, 'moveup')
  }

  moveAnswerDown (id: number): void {
    this.moveAnswer(id, 'movedown')
  }

  export (): object {
    return {
      content: this._content,
      type: this._type,
      ordered: this._ordered,
      answers: this.exportAnswers()
    }
  }

  zoomIn (): void {
    if (isNaN(this._textSize)) this.textSize = 1
    let coeff = 1.1
    if (this._textSize > 2) coeff = 1.2
    else if (this._textSize < 0.5) coeff = 1.05
    this._textSize = Math.round(this._textSize * coeff * 1000) / 1000
    if (Math.abs(this.textSize - 1) < 0.05) this.textSize = 1
  }

  zoomOut (): void {
    if (isNaN(this._textSize)) this.textSize = 1
    let coeff = 0.9
    if (this._textSize > 2) coeff = 0.8
    else if (this._textSize < 0.5) coeff = 0.95
    this._textSize = Math.round(this._textSize * coeff * 1000) / 1000
    if (Math.abs(this.textSize - 1) < 0.05) this.textSize = 1
  }

  static importQcmV1 (json: { question: string, reponse?: string }): Question | undefined {
    let question: Question
    const exactAnswers = []
    let questionHTML: HTMLElement
    if (typeof json.reponse === 'string') {
      const answers: string[] = json.reponse.split(',')
      if (answers.includes('A')) exactAnswers[0] = true
      if (answers.includes('B')) exactAnswers[1] = true
      if (answers.includes('C')) exactAnswers[2] = true
      if (answers.includes('D')) exactAnswers[3] = true
    }
    if (json.question !== undefined) {
      question = new Question('')
      questionHTML = document.createElement('div')
      questionHTML.innerHTML = json.question
      questionHTML.querySelectorAll('li').forEach(el => {
        question.addAnwser(el.innerHTML)
      })
      questionHTML.querySelectorAll('ol').forEach(el => {
        el.parentNode?.removeChild(el)
      })
      question.content = questionHTML.innerHTML
      for (let i = 0; i < 4; i++) {
        if (exactAnswers[i]) question._answers[i].isCorrect = true
      }
      return question
    }
    return undefined
  }

  static remake (questions: Question[]): Question[] {
    const remakeQuestions = []
    for (const question of questions){
      const newQuestion = new Question(question._content)
      newQuestion.answers = Answer.remake(question._answers)
      newQuestion.type = question._type
      newQuestion.ordered = question._ordered
      newQuestion.shuffleMode = question._shuffleMode
      newQuestion.displayMode = question._displayMode
      newQuestion.multipleAnswerMode = question._mutlipleAnswerMode
      newQuestion.duration = question._duration
      newQuestion.textSize = question._textSize
      remakeQuestions.push(newQuestion)
    }
    return remakeQuestions
  }

  private exportAnswers (): object[] {
    const answers = []
    for (const answer of this._answers){
      answers.push({ content: answer.content, correct: answer.isCorrect })
    }
    return answers
  }

  private moveAnswer (id: number, direction: string): void {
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
        this._answers.push(answer)
      }
    }
  }

  get answers (): Answer[] {
    return this._answers
  }

  set answers (answers: Answer[]){
    this._answers = answers
  }

  get source (): string {
    return this._source
  }

  set source (source: string) {
    this._source = source
  }

  get content (): string {
    return this._content
  }

  set content (content: string){
    this._content = content
  }

  get type (): questionType {
    return this._type
  }

  set type (type: questionType) {
    this._type = type
  }

  set ordered (ordered: boolean) {
    this._ordered = ordered
  }

  get ordered (): boolean {
    return this._ordered
  }

  set displayMode (displayMode: displayModes) {
    this._displayMode = displayMode
  }

  get displayMode (): displayModes {
    return this._displayMode
  }

  set shuffleMode (shuffle: boolean) {
    this._shuffleMode = shuffle
  }

  get shuffleMode (): boolean {
    return this._shuffleMode
  }

  set multipleAnswerMode (simpleAnswer: boolean) {
    this._mutlipleAnswerMode = simpleAnswer
  }

  get multipleAnswerMode (): boolean {
    return this._mutlipleAnswerMode
  }

  set duration (duration: number) {
    this._duration = duration
  }

  get duration (): number {
    return this._duration
  }

  set timedMode (timed: boolean) {
    this._timedMode = timed
  }

  get timedMode (): boolean {
    return this._timedMode
  }

  get textSize (): number {
    return this._textSize
  }

  set textSize (size: number) {
    this._textSize = size
  }
}
