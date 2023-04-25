import Student from './student.js'

export default class Group {
  private _name: string
  private _students: Student[]
  private _size: number

  constructor (name: string) {
    this._name = name
    this._students = []
    this._size = 0
  }

  addStudent (name: string, markerId: number, groups: string[] = [this._name]): void {
    for (const student of this.students) {
      if (student.markerId === markerId) {
        console.log('Erreur de double')
        return
      }
    }
    this.students.push(new Student(name, groups, markerId))
    this._size++
  }

  removeStudent (id: number): void {
    if (this._students[id] !== undefined) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      this._students.splice(id, 1)
      this._size--
    }
  }

  getStudentById (markerId: number): Student | undefined {
    for (const student of this.students) {
      if (student.markerId === markerId) return student
    }
  }

  static import (textContent: string): Group[] {
    if (textContent === '') return []
    const lines = textContent.split(/[\r\n]+/g)
    const importGroup: Group = new Group('Groupe importé')
    const groups: Group[] = []
    const groupNames: string[] = []
    let markerId = 0
    let name = ''
    let groupName = 'import'
    for (const line of lines) {
      const fields = line.split(/\t/g)
      switch (fields.length) {
        case 1: { // onlyname
          name = fields[0].trim()
          markerId++
          if (name !== '') importGroup.addStudent(name, markerId, [groupName])
          break
        }
        case 2: { // markerid + name
          if (Number(fields[0]) === 0) {
            markerId = Number(fields[1])
            name = fields[0].trim()
          } else {
            markerId = Number(fields[0])
            name = fields[1].trim()
          }
          if (name !== '') importGroup.addStudent(name, markerId, [groupName])
          break
        }
        case 3: { // markerId + name + groupName
          markerId = Number(fields[0])
          name = fields[1].trim()
          groupName = fields[2].trim()
          if (!groupNames.includes(groupName)) {
            groupNames.push(groupName)
            const group = new Group(groupName)
            groups.push(group)
          }
          groups[groupNames.indexOf(groupName)].addStudent(name, markerId, [groupName])
          break
        }
      }
    }
    if (importGroup.size > 0) groups.push(importGroup)
    return groups
  }

  static remake (groups: Group[]): Group[] {
    const remakeGroups = []
    for (const group of groups) {
      const newGroup = new Group(group._name)
      newGroup.students = Student.remake(group._students)
      newGroup.size = group._size
      remakeGroups.push(newGroup)
    }
    return remakeGroups
  }

  static getGroupByName (name: string, groups: Group[]): Group | undefined {
    for (const group of groups) {
      if (group._name === name) return group
    }
  }

  get name (): string {
    return this._name
  }

  set name (name) {
    this._name = name
  }

  get students (): Student[] {
    return this._students
  }

  set students (students) {
    this._students = students
  }

  get size (): number {
    return this._size
  }

  set size (size) {
    this._size = size
  }
}
