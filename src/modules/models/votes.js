export default class Votes {
    constructor() {
        this._markerAnswers = {};
        this._minVues = 4;
        this._simpleInterval = 1000;
        this._multiInterval = 3500;
        this._questionNumber = 0;
    }
    setQuestion(questionNumber, question) {
        this._questionNumber = questionNumber;
        this._question = question;
    }
    analyseAnswers(answers) {
        for (const id in answers) {
            this.setAnswer(Number(id), answers[id]);
        }
        return this._markerAnswers;
    }
    addMarker(id) {
        if (this._markerAnswers[id] === undefined) {
            this._markerAnswers[id] = {};
        }
    }
    addMarkerAnswerOfQuestion(id, value, timestamp) {
        if (this._markerAnswers[id][this._questionNumber] === undefined) {
            this._markerAnswers[id][this._questionNumber] = {
                value: [],
                timestamp,
                temporaryValue: value,
                vues: 1,
                history: []
            };
            return true;
        }
        return false;
    }
    // todo : gérer les réponses multiples
    setAnswer(id, value) {
        const timestamp = Date.now();
        this.addMarker(id);
        const markerAnswers = this._markerAnswers[id][this._questionNumber];
        if (this.addMarkerAnswerOfQuestion(id, value, timestamp)) {
            // do nothing
        }
        else if (markerAnswers.temporaryValue !== value) {
            // valeur différente, mise à jour de la valeur et remise à zéro du compteur de vues.
            markerAnswers.temporaryValue = value;
            markerAnswers.vues = 1;
            markerAnswers.timestamp = timestamp;
        }
        else {
            // on vient de voir la même valeur, on ajoute une vue.
            markerAnswers.vues++;
            if (markerAnswers.vues > this._minVues && this._question !== undefined) {
                // le nombre de vues est suffisant, on valide la réponse.
                if (!this._question.multipleAnswerMode && !markerAnswers.value.includes(value)) {
                    if (markerAnswers.history.length === 0) {
                        // vote non encore pris en compte, on l'ajoute
                        markerAnswers.value.push(value);
                        markerAnswers.history.push([value, '+']);
                    }
                    else if (markerAnswers.timestamp + this._simpleInterval < timestamp) {
                        // un vote existait, on le remplace et on annonce que c'est un nouveau vote (historique +)
                        markerAnswers.value[0] = value;
                        markerAnswers.timestamp = timestamp;
                        markerAnswers.history.push([value, '+']);
                    }
                }
                else if (this._question.multipleAnswerMode) { // qcm à réponse multiple uniquement
                    if (markerAnswers.history.length === 0) {
                        markerAnswers.value.push(value);
                        markerAnswers.timestamp = timestamp;
                        markerAnswers.history.push([value, '+']);
                    }
                    else if (markerAnswers.timestamp + this._multiInterval < timestamp) {
                        markerAnswers.vues = 1;
                        markerAnswers.timestamp = timestamp;
                        if (!markerAnswers.value.includes(value)) {
                            markerAnswers.value.push(value);
                            markerAnswers.history.push([value, '+']);
                        }
                        else {
                            markerAnswers.value = markerAnswers.value.filter(o => o !== value);
                            markerAnswers.history.push([value, '-']);
                        }
                    }
                }
            }
        }
    }
    getAnswersOfQuestion(id) {
        const records = {};
        for (const markerId in this._markerAnswers) {
            if (this._markerAnswers[markerId][id] !== undefined) {
                const answers = this._markerAnswers[markerId][id].value;
                for (const letter of answers) {
                    if (records[letter] === undefined) {
                        records[letter] = 1;
                    }
                    else {
                        records[letter]++;
                    }
                }
            }
        }
        return records;
    }
    static remake(voteObject) {
        const votes = new Votes();
        votes._markerAnswers = voteObject._markerAnswers;
        votes._questionNumber = voteObject._questionNumber;
        return votes;
    }
    get markersAnswers() {
        return this._markerAnswers;
    }
}
