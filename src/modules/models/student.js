export default class Student {
    constructor(name, firstname, groups, markerId) {
        this._name = name;
        this._firstname = firstname;
        this._groups = groups;
        this._markerId = markerId > 0 ? markerId : 0;
    }
    addToGroup(group) {
        if (!this._groups.includes(group)) {
            this._groups.push(group);
            return true;
        }
        else
            return false;
    }
    removeFromGroup(group) {
        const groupid = this._groups.indexOf(group);
        if (groupid > -1) {
            this._groups.splice(groupid, 1);
            return true;
        }
        else
            return false;
    }
    static remake(students) {
        const newStudents = [];
        for (const student of students) {
            newStudents.push(new Student(student._name, student._firstname, student._groups, student._markerId));
        }
        return newStudents;
    }
    get name() {
        return this._name;
    }
    set name(name) {
        this._name = name;
    }
    get firstname() {
        return this._firstname;
    }
    set firstname(firstname) {
        this._firstname = firstname;
    }
    get groups() {
        return this._groups;
    }
    set groups(groups) {
        this._groups = groups;
    }
    get markerId() {
        return this._markerId;
    }
    set markerId(id) {
        this._markerId = id;
    }
}
