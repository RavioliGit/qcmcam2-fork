import Question from './question.js'
import Answer from './answer.js'
import storage from '../services/storage.js'
import { compileMarkdownQcm, looksLikeMarkdownQcm, type ParsedQcm } from '../services/markdownQcm.js'
import { parseAikenQcm, looksLikeAiken } from '../services/aikenQcm.js'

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
  private _questionsList: number[]
  private _id: number
  private _uniqueId: string
  private _coloredAnswers: boolean
  private _colors: string[]
  private _vignette: string
  private _questions: Question[]
  private _sectionId: number
  private _markdownSource: string

  constructor (name: string, type: qcmType, id?: number) {
    this._name = name
    this._type = type
    this._id = id ?? 0
    this._uniqueId = uuidv4()
    this._questionsList = []
    this._coloredAnswers = false
    this._colors = ['', '', '', '']
    this._vignette = ''
    this._questions = []
    this._sectionId = 0
    this._markdownSource = ''
  }

  async init () {
    let id = 0
    if (this._id === 0) {
      id = await this.save()
    }
    return id
  }

  addQuestion (question: Question): void {
    this._questionsList.push(question.id)
  }

  async createQuestion (text: string): Promise<Question> {
    const question = new Question(text)
    await question.init()
    this._questionsList.push(question.id)
    return question
  }

  removeQuestion (id: number): number[] {
    if (this._questionsList[id] !== undefined) {
      Question.delete(this._questionsList[id])
      this._questionsList.splice(id, 1)
      // supression de la question dans la base de données
    }
    return this._questionsList
  }

  moveQuestionUp (id: number): number[] {
    if (this._questionsList[id] !== undefined || id > 0) {
      const question = this._questionsList[id]
      this._questionsList.splice(id, 1)
      this._questionsList.splice(id - 1, 0, question)
    }
    return this._questionsList
  }

  moveQuestionDown (id: number): number[] {
    if (this._questionsList[id] !== undefined || id < this._questionsList.length - 1) {
      const question = this._questionsList[id]
      this._questionsList.splice(id, 1)
      this._questionsList.splice(id + 1, 0, question)
    }
    return this._questionsList
  }

  moveQuestionOnTop (id: number): number[] {
    if (this._questionsList[id] !== undefined || id > 0) {
      const question = this._questionsList[id]
      this._questionsList.splice(id, 1)
      this._questionsList.splice(0, 0, question)
    }
    return this._questionsList
  }

  moveQuestionToBottom (id: number): number[] {
    if (this._questionsList[id] !== undefined || id < this._questionsList.length - 1) {
      const question = this._questionsList[id]
      this._questionsList.splice(id, 1)
      this._questionsList.push(question)
    }
    return this._questionsList
  }

  async getQuestion (id: number): Promise<Question | undefined> {
    return await Question.load(this._questionsList[id]).then(
      question => { return question }
    ).catch(err => {
      console.warn('Erreur de lecture de question', err)
      return undefined
    })
  }

  async save (): Promise<number> {
    if (storage.isAvailable()) {
      if (this._id === 0) {
        // add() clone l'objet AVANT que l'id auto-incrémenté ne soit connu : l'enregistrement
        // stocké garde donc _id = 0 alors que sa clé (uid) vaut N. Sans ce second écrit, tout
        // code lisant data._id (liste des QCM au démarrage) manipule l'id 0 et la suppression
        // porte à côté -> le QCM réapparaît au rechargement.
        this._id = Number(await storage.db.store_qcms.add({ data: this }))
        await storage.db.store_qcms.put({ data: this, uid: this._id })
      } else {
        await storage.db.store_qcms.put({ data: this, uid: this._id })
      }
    }
    return this._id
  }

  async copy (): Promise<Qcm> {
    const newQcm = new Qcm('Copie de ' + this.name, this.type)
    // copie des questions
    for (const qid of this.questionsList) {
      try {
        const question = await Question.load(qid)
        const newQuestion = question.copy()
        // il faut attendre la fin de save() avant de lire newQuestion.id : save()
        // affecte l'id auto-incrémenté de façon asynchrone (transaction Dexie),
        // le lire trop tôt (ex. detacher la promesse) laisse l'id à 0 - c'était
        // le bug qui produisait des QCM dupliqués sans aucune question valide
        await newQuestion.save()
        newQcm.questionsList.push(newQuestion.id)
      } catch (error) {
        console.error(error)
      }
    }
    newQcm.coloredAnswers = this.coloredAnswers
    newQcm.colors = this.colors
    newQcm.vignette = this.vignette
    newQcm.sectionId = this.sectionId
    newQcm.markdownSource = this.markdownSource
    return newQcm
  }

  static async load (id: number): Promise<Qcm> {
    const result = await storage.db.store_qcms.get(id)
    if (result !== undefined) return Qcm.remake(result.data, result.uid)
    else return new Qcm('Qcm vide', 'qcmcam2')
  }

  static getById (qcms: Qcm[], id: number): Qcm | undefined {
    for (const qcm of qcms) {
      if (qcm.id === id) return qcm
    }
    return undefined
  }

  // delete the qcm from database
  static async delete (id: number): Promise<boolean> {
    // delete all questions
    const retour = await Qcm.load(id).then(qcm => {
      for (const qid of qcm.questionsList) {
        storage.db.store_questions.delete(qid)
      }
      storage.db.store_qcms.delete(id)
      return true
    }).catch(err => { console.error('Erreur en supprimant le QCM', err); return false })
    return retour
  }

  async loadQuestions (): Promise<Question[]> {
    const questions: Question[] = []
    for (const id of this.questionsList) {
      const question = await Question.load(id)
      questions.push(question)
    }
    return questions
  }

  static async import (thingToImport: string | importedObject, filename: string | undefined): Promise<Qcm> {
    if (thingToImport === '') return new Qcm('Qcm Vide', 'qcmcam2')
    if (typeof thingToImport === 'object') {
      if (thingToImport.type === 'qcmcam2') {
        thingToImport.qcm._id = 0 // on fait en sorte qu'il n'y ait pas de conflit d'id
        thingToImport.qcm._questionsList = []
        const qcm = Qcm.remake(thingToImport.qcm)
        await qcm.init()
        for (const question of thingToImport.questions) {
          question._id = 0
          const questionId = await Question.remake(question).init()
          qcm.questionsList.push(questionId)
        }
        await qcm.save()
        return qcm
      }
      return new Qcm('Qcm Vide', 'qcmcam2')
    }
    // Formats JSON (qcmcam2 / qcmcam1) tentés en premier — mais un échec de
    // JSON.parse ne doit PAS faire abandonner l'import : les formats texte
    // (Markdown, Aiken, cf plus bas) ne sont volontairement pas du JSON.
    try {
      const json = JSON.parse(thingToImport)
      if (json !== null) {
        if (json.type === 'qcmcam2') {
          json.qcm._id = 0
          json.qcm._questionsList = []
          const qcm = Qcm.remake(json.qcm)
          await qcm.init()
          for (const question of json.questions) {
            question._id = 0
            const newQuestionId = await Question.remake(question).init()
            qcm.questionsList.push(newQuestionId)
          }
          await qcm.save()
          return qcm
        } else if (json[0] !== undefined && filename !== undefined) { // qcm v1 found
          let count = 0
          const qcm = new Qcm(Qcm.nameFromFilename(filename), 'qcmcam2')
          await qcm.init()
          while (json[count] !== undefined) {
            const question = await Question.importQcmV1(json[count])
            if (question !== undefined) qcm.addQuestion(question)
            count++
          }
          await qcm.save()
          return qcm
        }
      }
    } catch (e) {
      // pas du JSON valide : les formats texte ci-dessous sont tentés à leur tour
    }
    // Markdown ("QCMCam-Markdown", cf CLAUDE.md/QCMEditionMarkdown.svelte) : importé
    // en conservant le type 'markdown' + la source brute, pour se rouvrir directement
    // dans l'éditeur Markdown comme s'il y avait été écrit là, pas dans le classique.
    if (looksLikeMarkdownQcm(thingToImport)) {
      return await Qcm.fromParsed(Qcm.nameFromFilename(filename), 'markdown', compileMarkdownQcm(thingToImport), thingToImport)
    }
    // Aiken : aucun éditeur dédié dans l'appli (contrairement au Markdown) — importé
    // comme un QCM 'qcmcam2' classique, éditable ensuite via l'éditeur CKEditor habituel.
    if (looksLikeAiken(thingToImport)) {
      return await Qcm.fromParsed(Qcm.nameFromFilename(filename), 'qcmcam2', parseAikenQcm(thingToImport))
    }
    console.warn('Fichier non pris en charge')
    return new Qcm('Qcm Vide', 'qcmcam2')
  }

  // [fork Primaria] cuestionario clásico (editable con el editor habitual) a
  // partir del Markdown generado por una IA (services/forkAi.ts)
  static async fromAiMarkdown (parsed: ParsedQcm, fallbackName: string): Promise<Qcm> {
    return await Qcm.fromParsed(fallbackName, 'qcmcam2', { ...parsed, coloredAnswers: true })
  }

  private static nameFromFilename (filename: string | undefined): string {
    if (filename === undefined || filename === '') return 'QCM importé'
    return filename.includes('.') ? filename.split('.').slice(0, -1).join('.') : filename
  }

  // Construit un Qcm réel (Question/Answer persistées) à partir d'un ParsedQcm
  // générique — compileMarkdownQcm() et parseAikenQcm() partagent la même forme de
  // sortie (voir markdownQcm.ts), donc cette seule fonction sert aux deux formats.
  // markdownSource n'est renseigné que pour l'import Markdown (garde le QCM
  // ré-éditable dans l'éditeur Markdown) ; Aiken n'a pas de source à conserver
  // puisqu'il n'a pas d'éditeur dédié.
  private static async fromParsed (fallbackName: string, type: qcmType, parsed: ParsedQcm, markdownSource?: string): Promise<Qcm> {
    const name = parsed.name !== undefined && parsed.name !== '' ? parsed.name : fallbackName
    const qcm = new Qcm(name, type)
    qcm.coloredAnswers = parsed.coloredAnswers
    if (markdownSource !== undefined) qcm.markdownSource = markdownSource
    await qcm.init()
    for (const parsedQuestion of parsed.questions) {
      const question = new Question('')
      question.content = parsedQuestion.content
      question.shuffleMode = parsedQuestion.shuffleMode
      question.multipleAnswerMode = parsedQuestion.multipleAnswerMode
      question.timedMode = parsedQuestion.timedMode
      question.duration = parsedQuestion.duration
      question.displayMode = parsedQuestion.displayMode
      question.textSize = parsedQuestion.textSize
      question.answers = parsedQuestion.answers.map(parsedAnswer => {
        const answer = new Answer(parsedAnswer.content)
        answer.isCorrect = parsedAnswer.isCorrect
        return answer
      })
      await question.init()
      qcm.questionsList.push(question.id)
    }
    await qcm.save()
    return qcm
  }

  static remake (qcm: Qcm, uid?: number): Qcm {
    const newQcm = new Qcm(qcm._name, qcm._type, uid)
    newQcm.coloredAnswers = qcm._coloredAnswers
    newQcm.colors = qcm._colors
    newQcm.vignette = qcm._vignette
    newQcm.questionsList = qcm._questionsList
    newQcm.sectionId = qcm._sectionId ?? 0
    newQcm.markdownSource = qcm._markdownSource ?? ''
    return newQcm
  }

  async export (): Promise<any> {
    const questions = await this.loadQuestions()
    const returnObj = { qcm: this, type: 'qcmcam2', questions }
    return returnObj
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

  get id (): number {
    return this._id
  }

  get questionsList (): number[] {
    return this._questionsList
  }

  set questionsList (questions: number[]) {
    this._questionsList = questions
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

  get questions (): Question[] {
    return this._questions
  }

  set questions (questions: Question[]) {
    this._questions = questions
  }

  get sectionId (): number {
    return this._sectionId
  }

  set sectionId (sectionId: number) {
    this._sectionId = sectionId
  }

  get markdownSource (): string {
    return this._markdownSource
  }

  set markdownSource (markdownSource: string) {
    this._markdownSource = markdownSource
  }
}

interface importedObject {
  type: string
  qcm: Qcm
  questions: any[]
}
