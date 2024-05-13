import Student from './student.js';
import { storage } from '../services/storage.js';
export default class Group {
    constructor(name) {
        this._name = name;
        this._students = [];
        this._size = 0;
    }
    addStudent(name, firstname, markerId, groups = [this._name]) {
        for (const student of this.students) {
            if (student.markerId === markerId) {
                console.log('Erreur de double', student, markerId);
                return;
            }
        }
        this.students.push(new Student(name, firstname, groups, markerId));
        this._size++;
    }
    removeStudent(student) {
        if (this._students.includes(student)) {
            const id = this._students.indexOf(student);
            // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
            this._students.splice(id, 1);
            this._size--;
        }
    }
    removeStudentById(id) {
        if (this._students[id] !== undefined) {
            // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
            this._students.splice(id, 1);
            this._size--;
        }
    }
    getStudentById(markerId) {
        for (const student of this.students) {
            if (student.markerId === markerId)
                return student;
        }
    }
    getListOfDisponibleMarkers() {
        let numberMax = 0;
        const freeMarkers = [];
        const existantMarkers = [];
        for (const student of this._students) {
            if (numberMax < student.markerId)
                numberMax = student.markerId;
            existantMarkers.push(student.markerId);
        }
        for (let int = 1; int <= numberMax; int++) {
            if (!existantMarkers.includes(int))
                freeMarkers.push(int);
        }
        // add possible supplementary marker
        freeMarkers.push(numberMax + 1);
        return freeMarkers.sort((a, b) => a - b);
    }
    static import(textContent, groups) {
        if (textContent === '')
            return ['', false];
        try {
            let groupsImported = JSON.parse(textContent);
            groupsImported = this.remake(groupsImported);
            if (groups.length > 1) {
                if (confirm('Ok pour ajouter les groupes\nAnnuler pour remplacer les groupes.')) {
                    // todo : faire des catégories
                    const groupsNames = [];
                    for (const group of groups) {
                        groupsNames.push(group.name);
                    }
                    for (const group of groupsImported) {
                        while (groupsNames.includes(group.name)) {
                            const newName = String(group.name) + '_1';
                            for (const aStudent of group.students) {
                                // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
                                if (aStudent.groups.includes(group.name)) {
                                    for (const [index, value] of aStudent.groups.entries()) {
                                        if (value === group.name)
                                            aStudent.groups[index] = newName;
                                    }
                                }
                            }
                            group.name = newName;
                        }
                        groups.push(group);
                    }
                }
            }
            else {
                groups = groupsImported;
            }
            this.save(groups);
            return [groupsImported, true];
        }
        catch (_a) {
            console.log('Pas groupes json');
            return [textContent, false];
        }
    }
    static save(groups) {
        if (storage.isAvailable()) {
            storage.db.put('store_data', { uid: 'QCMCamGroups', data: groups })
                .then(() => { console.log('Maj des groupes'); })
                .catch(() => { console.error('Erreur d\'enregistrement des groupes'); });
        }
    }
    static remake(groups) {
        const remakeGroups = [];
        for (const group of groups) {
            const newGroup = new Group(group._name);
            newGroup.students = Student.remake(group._students);
            newGroup.size = group._size;
            remakeGroups.push(newGroup);
        }
        return remakeGroups;
    }
    static getGroupByName(name, groups) {
        for (const group of groups) {
            if (group._name === name)
                return group;
        }
    }
    get name() {
        return this._name;
    }
    set name(name) {
        this._name = name;
    }
    get students() {
        return this._students;
    }
    set students(students) {
        this._students = students;
    }
    get size() {
        return this._size;
    }
    set size(size) {
        this._size = size;
    }
}
