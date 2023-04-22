import Student from './student.js'

export default class Group {
  private readonly _name: string
  private _elements: Record<number, Student>
  private _size: number

  constructor (name: string) {
    this._name = name
    this._elements = {}
    this._size = 0
  }

  addElement (name: string, markerId: number): void {
    const student = new Student(name, this._name, markerId)
    if (this._elements[markerId] === undefined) { this._elements[markerId] = student } else { console.log('Erreur de double') }
    this._size++
  }

  removeElement (id: number): void {
    if (this._elements[id] !== undefined) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete this._elements[id]
      this._size--
    }
  }

  getStudentById (id: number): Student {
    if (this._elements[id] !== undefined) return this._elements[id]
    else return new Student('', '', 0)
  }

  static import (textContent: string): Record<string, Group> {
    if (textContent === '') return { none: new Group('') }
    const listOfLines = textContent.split(/[\r\n]+/g)
        type obj = Record<string, Group>
        const groupsList: obj = {}
        const markerIds = { import: 1 }
        for (const line of listOfLines) {
          const fields = line.split(/\t/g)
          if (fields.length === 1 && fields[0].trim() !== '') {
            // onlyname
            if (groupsList.import === undefined) {
              groupsList.import = new Group('import')
            }
            groupsList.import.addElement(fields[0].trim(), markerIds.import++)
          } else if (fields.length === 2 && fields[0].trim() !== '') {
            // markerid + name
            if (groupsList.import === undefined) {
              groupsList.import = new Group('import')
            }
            let markerId = fields[0]; let name = fields[1].trim()
            if (Number(fields[0]) === 0) {
              markerId = fields[1]
              name = fields[0].trim()
            }
            groupsList.import.addElement(name, Number(markerId))
          } else if (fields.length === 3) {
            // markerId + name + groupName
            const markerId = Number(fields[0]); const name = fields[1].trim(); const groupName = fields[2].trim()
            if (groupsList[groupName] === undefined) {
              groupsList[groupName] = new Group(groupName)
            }
            groupsList[groupName].addElement(name, markerId)
          }
        }
        return groupsList
  }

  get name (): string {
    return this._name
  }

  get elements (): Record<number, Student> {
    return this._elements
  }

  get size (): number {
    return this._size
  }
}
