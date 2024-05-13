import storage from '../services/storage.js';
import Answer from './answer.js';
function uuidv4() {
    return (String([1e7]) + String(-1e3) + String(-4e3) + String(-8e3) + String(-1e11)).replace(/[018]/g, c => (Number(c) ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> Number(c) / 4).toString(16));
}
/* eslint-disable @typescript-eslint/space-before-blocks */
export default class Question {
    constructor(content, id) {
        this._id = id === undefined ? uuidv4() : id;
        this._content = content;
        this._source = '';
        this._answers = [];
        this._type = 'text';
        this._ordered = true;
        this._displayMode = 'classic';
        this._shuffleMode = false;
        this._multipleAnswerMode = false;
        this._timedMode = false;
        this._duration = 0;
        this._textSize = 1;
    }
    addAnwser(answer) {
        if (this._answers.length > 3)
            alert('Attention, il y a déjà 4 réponses enregistrées\nPenser à supprimer !');
        const theAnswer = new Answer(answer);
        if (!this._answers.includes(theAnswer)) {
            this._answers.push(theAnswer);
        }
        return theAnswer;
    }
    removeAnswer(id) {
        if (this._answers[id] !== undefined)
            this._answers.splice(id, 1);
    }
    moveAnswerToTop(id) {
        this.moveAnswer(id, 'top');
    }
    moveAnswerToBottom(id) {
        this.moveAnswer(id, 'bottom');
    }
    moveAnswerUp(id) {
        this.moveAnswer(id, 'moveup');
    }
    moveAnswerDown(id) {
        this.moveAnswer(id, 'movedown');
    }
    getGoodAnswer() {
        const goodAnswers = [];
        for (let i = 0; i < this._answers.length; i++) {
            if (this._answers[i].isCorrect)
                goodAnswers.push(i);
        }
        return goodAnswers;
    }
    export() {
        return {
            content: this._content,
            type: this._type,
            ordered: this._ordered,
            answers: this.exportAnswers()
        };
    }
    save() {
        if (storage.isAvailable()) {
            storage.db.put('store_questions', { data: this, uid: this._id });
        }
    }
    static delete(uid) {
        if (storage.isAvailable()) {
            storage.db.delete('store_questions', uid);
            return true;
        }
        else
            return false;
    }
    static async load(uid) {
        if (storage.isAvailable()) {
            const result = await storage.db.get('store_questions', uid);
            if (result !== undefined) {
                return this.remake(result.data);
            }
            else
                return new Question('Nouvelle question');
        }
        else
            return new Question('Nouvelle question');
    }
    copy() {
        const newQuestion = new Question(this.content);
        newQuestion.source = this.source;
        newQuestion.answers = this.answers;
        newQuestion.type = this.type;
        newQuestion.ordered = this.ordered;
        newQuestion.displayMode = this.displayMode;
        newQuestion.shuffleMode = this.shuffleMode;
        newQuestion.multipleAnswerMode = this.multipleAnswerMode;
        newQuestion.timedMode = this.timedMode;
        newQuestion.duration = this.duration;
        newQuestion.textSize = this.textSize;
        return newQuestion;
    }
    zoomIn() {
        if (isNaN(this._textSize))
            this.textSize = 1;
        let coeff = 1.1;
        if (this._textSize > 2)
            coeff = 1.2;
        else if (this._textSize < 0.5)
            coeff = 1.05;
        this._textSize = Math.round(this._textSize * coeff * 1000) / 1000;
        if (Math.abs(this.textSize - 1) < 0.05)
            this.textSize = 1;
    }
    zoomOut() {
        if (isNaN(this._textSize))
            this.textSize = 1;
        let coeff = 0.9;
        if (this._textSize > 2)
            coeff = 0.8;
        else if (this._textSize < 0.5)
            coeff = 0.95;
        this._textSize = Math.round(this._textSize * coeff * 1000) / 1000;
        if (Math.abs(this.textSize - 1) < 0.05)
            this.textSize = 1;
    }
    static importQcmV1(json) {
        let question;
        const exactAnswers = [];
        let questionHTML;
        if (typeof json.reponse === 'string') {
            const answers = json.reponse.split(',');
            if (answers.includes('A'))
                exactAnswers[0] = true;
            if (answers.includes('B'))
                exactAnswers[1] = true;
            if (answers.includes('C'))
                exactAnswers[2] = true;
            if (answers.includes('D'))
                exactAnswers[3] = true;
        }
        if (json.question !== undefined) {
            question = new Question('');
            questionHTML = document.createElement('div');
            questionHTML.innerHTML = json.question;
            questionHTML.querySelectorAll('li').forEach(el => {
                question.addAnwser(el.innerHTML);
            });
            questionHTML.querySelectorAll('ol').forEach(el => {
                var _a;
                (_a = el.parentNode) === null || _a === void 0 ? void 0 : _a.removeChild(el);
            });
            question.content = questionHTML.innerHTML;
            for (let i = 0; i < 4; i++) {
                if (exactAnswers[i])
                    question._answers[i].isCorrect = true;
            }
            question.save();
            return question;
        }
        return undefined;
    }
    static remake(question) {
        const newQuestion = new Question(question._content, question._id);
        newQuestion.answers = Answer.remake(question._answers);
        newQuestion.type = question._type;
        newQuestion.ordered = question._ordered;
        newQuestion.shuffleMode = question._shuffleMode;
        newQuestion.displayMode = question._displayMode;
        newQuestion.multipleAnswerMode = question._multipleAnswerMode;
        newQuestion.duration = question._duration;
        newQuestion.textSize = question._textSize;
        return newQuestion;
    }
    exportAnswers() {
        const answers = [];
        for (const answer of this._answers) {
            answers.push({ content: answer.content, correct: answer.isCorrect });
        }
        return answers;
    }
    moveAnswer(id, direction) {
        if (this._answers[id] !== undefined) {
            const answer = this._answers[id];
            this._answers.splice(id, 1);
            if (direction === 'moveup' && id > 0) {
                this._answers.splice(id - 1, 0, answer);
            }
            else if (direction === 'movedown' && id < this._answers.length - 1) {
                this._answers.splice(id + 1, 0, answer);
            }
            else if (direction === 'top') {
                this._answers.splice(0, 0, answer);
            }
            else if (direction === 'bottom') {
                this._answers.push(answer);
            }
        }
    }
    get id() {
        return this._id;
    }
    get answers() {
        return this._answers;
    }
    set answers(answers) {
        this._answers = answers;
    }
    get source() {
        return this._source;
    }
    set source(source) {
        this._source = source;
    }
    get content() {
        return this._content;
    }
    set content(content) {
        this._content = content;
    }
    get type() {
        return this._type;
    }
    set type(type) {
        this._type = type;
    }
    set ordered(ordered) {
        this._ordered = ordered;
    }
    get ordered() {
        return this._ordered;
    }
    set displayMode(displayMode) {
        this._displayMode = displayMode;
    }
    get displayMode() {
        return this._displayMode;
    }
    set shuffleMode(shuffle) {
        this._shuffleMode = shuffle;
    }
    get shuffleMode() {
        return this._shuffleMode;
    }
    set multipleAnswerMode(simpleAnswer) {
        this._multipleAnswerMode = simpleAnswer;
    }
    get multipleAnswerMode() {
        return this._multipleAnswerMode;
    }
    set duration(duration) {
        this._duration = duration;
    }
    get duration() {
        return this._duration;
    }
    set timedMode(timed) {
        this._timedMode = timed;
    }
    get timedMode() {
        return this._timedMode;
    }
    get textSize() {
        return this._textSize;
    }
    set textSize(size) {
        this._textSize = size;
    }
}
