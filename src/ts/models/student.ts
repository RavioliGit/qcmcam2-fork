
export default class Student {
  private _name: string
  private _firstname: string
  private _groups: string[]
  private _markerId: number
  private _present: boolean

  constructor (name: string, firstname: string, groups: string[], markerId: number) {
    this._name = name
    this._firstname = firstname
    this._groups = groups
    this._markerId = markerId > 0 ? markerId : 0
    this._present = false
  }

  addToGroup (group: string): boolean {
    if (!this._groups.includes(group)) {
      this._groups.push(group)
      return true
    } else return false
  }

  removeFromGroup (group: string): boolean {
    const groupid = this._groups.indexOf(group)
    if (groupid > -1) {
      this._groups.splice(groupid, 1)
      return true
    } else return false
  }

  static remake (students: Student[]): Student[] {
    const newStudents = []
    for (const student of students) {
      newStudents.push(new Student(student._name, student._firstname, student._groups, student._markerId))
    }
    return newStudents
  }

  get name (): string {
    return this._name
  }

  set name (name) {
    this._name = name
  }

  get firstname (): string {
    return this._firstname
  }

  set firstname (firstname) {
    this._firstname = firstname
  }

  get groups (): string[] {
    return this._groups
  }

  set groups (groups: string[]) {
    this._groups = groups
  }

  get markerId (): number {
    return this._markerId
  }

  set markerId (id) {
    this._markerId = id
  }

  get present (): boolean {
    return this._present
  }

  set present (present) {
    this._present = present
  }
}
