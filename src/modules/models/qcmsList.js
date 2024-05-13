import Qcm from './qcm.js';
import storage from '../services/storage.js';
import Question from './question.js';
export default class QcmList {
    constructor() {
        this._list = [];
    }
    save() {
        if (storage.isAvailable()) {
            storage.db.put('store_data', { uid: 'QCMCamQcms', data: this });
        }
    }
    importQcm(content, name) {
        const qcm = Qcm.import(content, name);
        if (qcm !== undefined) {
            qcm.save();
            this._list.push([qcm.id, qcm.name, qcm.questionsList[0]]);
            return qcm;
        }
        else
            return undefined;
    }
    importQcmList(textContent, filename) {
        if (textContent === '')
            return false;
        try {
            const json = JSON.parse(textContent);
            console.log(json);
            if (json.uid === 'QCMCamQcms') {
                for (const entry of json.data._list) {
                    // entrée déjà dans la liste
                    if (this.list.filter(o => o[1] === entry[0]).length === 1)
                        continue;
                    this._list.push(entry);
                }
                this.save();
                for (const qcm of json.qcms) {
                    Qcm.import(qcm, qcm._name);
                }
                return true;
            }
            else
                return false;
        }
        catch (e) {
            console.warn('Erreur d\'import de la liste des qcms de ' + filename);
            return false;
        }
    }
    removeQcmReference(id) {
        if (this._list[id] !== undefined) {
            this._list.splice(id, 1);
            this.save();
            return true;
        }
        else
            return false;
    }
    /** à revoir car il faut supprimer les questions aussi */
    async deleteQcmById(qcmId) {
        let retour = true;
        for (const [key, qcm] of this._list.entries()) {
            if (qcm[0] === qcmId) {
                this._list.splice(key, 1);
                retour = await Qcm.delete(qcmId);
                break;
            }
        }
        return retour;
    }
    getQcmIndex(qcmId) {
        for (const [key, qcm] of this._list.entries()) {
            if (qcm[0] === qcmId)
                return key;
        }
    }
    async getMiniatures() {
        const miniatures = [];
        for (const [index, datas] of this._list.entries()) {
            await Question.load(datas[2]).then(question => { miniatures.push(question); }).catch(err => {
                console.error('Erreur de récupération de vignette', err);
                // correction de l'erreur par suppression de la référence.
                this._list.splice(index, 1);
                this.save();
            });
        }
        return miniatures;
    }
    updateQcm(qcm) {
        for (const [index, qcmEntry] of this.list.entries()) {
            if (qcm.id === qcmEntry[0]) {
                this.list[index] = [qcm.id, qcm.name, qcm.questionsList[0]];
                this.save();
                break;
            }
        }
    }
    static remake(qcms) {
        const newQcms = new QcmList();
        for (const qcmData of qcms._list) {
            newQcms._list.push(qcmData);
        }
        return newQcms.list;
    }
    async export() {
        const content = { uid: 'QCMCamQcms', data: this, qcms: [] };
        for (const qcm of this.list) {
            const theQcm = await Qcm.load(qcm[0]);
            content.qcms.push(await theQcm.export());
        }
        const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
        return blob;
    }
    get list() {
        return this._list;
    }
    set list(qcms) {
        this._list = qcms;
    }
}
