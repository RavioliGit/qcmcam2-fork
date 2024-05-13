export default class Answer {
    constructor(text) {
        this._content = text;
        this._isCorrect = false;
        this._color = '';
    }
    static remake(answers) {
        const remakeAnswers = [];
        for (const answer of answers) {
            const newAnswer = new Answer(answer._content);
            newAnswer.isCorrect = answer._isCorrect;
            newAnswer.color = answer._color;
            remakeAnswers.push(newAnswer);
        }
        return remakeAnswers;
    }
    set isCorrect(isCorrect) {
        this._isCorrect = isCorrect;
    }
    get isCorrect() {
        return this._isCorrect;
    }
    set content(text) {
        this._content = text;
    }
    get content() {
        return this._content;
    }
    set color(color) {
        this._color = color;
    }
    get color() {
        return this._color;
    }
}
