import Question from './question.js';
import storage from '../services/storage.js';
function uuidv4() {
    return (String([1e7]) + String(-1e3) + String(-4e3) + String(-8e3) + String(-1e11)).replace(/[018]/g, c => (Number(c) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(c) / 4).toString(16));
}
export default class Qcm {
    constructor(name, type, id) {
        this._name = name;
        this._type = type;
        this._id = id === undefined ? uuidv4() : id;
        this._questionsList = [];
        this._coloredAnswers = false;
        this._colors = ['', '', '', ''];
        this._vignette = '';
    }
    addQuestion(question) {
        this._questionsList.push(question.id);
    }
    createQuestion(text) {
        const question = new Question(text);
        this._questionsList.push(question.id);
        return question;
    }
    removeQuestion(id) {
        if (this._questionsList[id] !== undefined) {
            Question.delete(this._questionsList[id]);
            this._questionsList.splice(id, 1);
            // supression de la question dans la base de données
        }
        return this._questionsList;
    }
    moveQuestionUp(id) {
        if (this._questionsList[id] !== undefined || id > 0) {
            const question = this._questionsList[id];
            this._questionsList.splice(id, 1);
            this._questionsList.splice(id - 1, 0, question);
        }
        return this._questionsList;
    }
    moveQuestionDown(id) {
        if (this._questionsList[id] !== undefined || id < this._questionsList.length - 1) {
            const question = this._questionsList[id];
            this._questionsList.splice(id, 1);
            this._questionsList.splice(id + 1, 0, question);
        }
        return this._questionsList;
    }
    moveQuestionOnTop(id) {
        if (this._questionsList[id] !== undefined || id > 0) {
            const question = this._questionsList[id];
            this._questionsList.splice(id, 1);
            this._questionsList.splice(0, 0, question);
        }
        return this._questionsList;
    }
    moveQuestionToBottom(id) {
        if (this._questionsList[id] !== undefined || id < this._questionsList.length - 1) {
            const question = this._questionsList[id];
            this._questionsList.splice(id, 1);
            this._questionsList.push(question);
        }
        return this._questionsList;
    }
    getQuestion(id) {
        Question.load(this._questionsList[id]).then(question => { return question; }).catch(err => { console.warn('Erreur de lecture de question', err); });
    }
    save() {
        if (storage.isAvailable()) {
            storage.db.put('store_qcms', { data: this, uid: this._id });
        }
    }
    async copy() {
        const newQcm = new Qcm('Copie de ' + this.name, this.type);
        // copie des questions
        for (const qid of this.questionsList) {
            await Question.load(qid).then(question => { const newQuestion = question.copy(); newQuestion.save(); return newQuestion; }).then(questionCopy => { newQcm.questionsList.push(questionCopy.id); }).catch(error => { console.error(error); });
        }
        newQcm.coloredAnswers = this.coloredAnswers;
        newQcm.colors = this.colors;
        newQcm.vignette = this.vignette;
        return newQcm;
    }
    static async load(id) {
        const result = await storage.db.get('store_qcms', id);
        if (result !== undefined)
            return Qcm.remake(result.data);
        else
            return new Qcm('Qcm vide', 'qcmcam2');
    }
    static getById(qcms, id) {
        for (const qcm of qcms) {
            if (qcm.id === id)
                return qcm;
        }
        return undefined;
    }
    // delete the qcm from database
    static async delete(id) {
        // delete all questions
        const retour = await Qcm.load(id).then(qcm => {
            for (const qid of qcm.questionsList) {
                storage.db.delete('store_questions', qid);
            }
            storage.db.delete('store_qcms', id);
            return true;
        }).catch(err => { console.error('Erreur en supprimant le QCM', err); return false; });
        return retour;
    }
    async loadQuestions() {
        const questions = [];
        for (const id of this.questionsList) {
            const question = await Question.load(id);
            questions.push(question);
        }
        return questions;
    }
    static import(thingToImport, filename) {
        if (thingToImport === '')
            return new Qcm('Qcm Vide', 'qcmcam2');
        try {
            if (typeof thingToImport === 'object') {
                if (thingToImport.type === 'qcmcam2') {
                    Qcm.remake(thingToImport.qcm).save();
                    for (const question of thingToImport.questions) {
                        Question.remake(question).save();
                    }
                }
            }
            else {
                const json = JSON.parse(thingToImport);
                if (json !== null) {
                    if (json.type === 'qcmcam2') {
                        const qcm = Qcm.remake(json.qcm);
                        qcm.save();
                        for (const question of json.questions) {
                            Question.remake(question).save();
                        }
                        return qcm;
                    }
                    else if (json[0] !== undefined && filename !== undefined) { // qcm v1 found
                        let count = 0;
                        const qcm = new Qcm(filename.split('.').slice(0, -1).join('.'), 'qcmcam2');
                        while (json[count] !== undefined) {
                            const question = Question.importQcmV1(json[count]);
                            if (question !== undefined)
                                qcm.addQuestion(question);
                            count++;
                        }
                        return qcm;
                    }
                }
            }
        }
        catch (e) {
            console.warn('Fichier non pris en charge');
            console.log('Parsing error', e);
            return new Qcm('Qcm Vide', 'qcmcam2');
        }
        return new Qcm('Qcm Vide', 'qcmcam2');
    }
    static remake(qcm) {
        const newQcm = new Qcm(qcm._name, qcm._type, qcm._id);
        newQcm.coloredAnswers = qcm._coloredAnswers;
        newQcm.colors = qcm._colors;
        newQcm.vignette = qcm._vignette;
        newQcm.questionsList = qcm._questionsList;
        return newQcm;
    }
    async export() {
        const questions = await this.loadQuestions();
        const returnObj = { qcm: this, type: 'qcmcam2', questions };
        return returnObj;
    }
    get name() {
        return this._name;
    }
    set name(name) {
        this._name = name;
    }
    get type() {
        return this._type;
    }
    set type(type) {
        this._type = type;
    }
    get id() {
        return this._id;
    }
    get questionsList() {
        return this._questionsList;
    }
    set questionsList(questions) {
        this._questionsList = questions;
    }
    get coloredAnswers() {
        return this._coloredAnswers;
    }
    set coloredAnswers(truefalse) {
        this._coloredAnswers = truefalse;
    }
    get colors() {
        return this._colors;
    }
    set colors(arrayOfFourColors) {
        this._colors = arrayOfFourColors;
    }
    get vignette() {
        return this._vignette;
    }
    set vignette(base64Image) {
        this._vignette = base64Image;
    }
}
