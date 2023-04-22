class Group {
  name: string
  elements: Record<number, Student>
  _size: number
  constructor (name: string) {
    this.name = name
    this.elements = {}
    this._size = 0
  }

  get size (): number {
    return this._size
  }

  addElement (name: string, markerId: number): void {
    const student = new Student(name, this.name, markerId)
    if (this.elements[markerId] === undefined) { this.elements[markerId] = student } else { console.log('Erreur de double') }
    this._size++
  }

  removeElement (id: number): void {
    if (this.elements[id] !== undefined) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete this.elements[id]
      this._size--
    }
  }

  getStudentById (id: number): Student {
    if (this.elements[id] !== undefined) {
      return this.elements[id]
    } else return new Student('', '', 0)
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
}

class Student {
  _name: string
  groups: [group:string]
  _marker: number
  /**
     *
     * @param {String} name
     * @param {String} group
     * @param {Integer} markerId
     */
  constructor (name: string, group: string, markerId: number) {
    this._name = name
    this.groups = [group]
    this._marker = markerId > 0 ? markerId : 0
  }

  get name (): string {
    return this._name
  }

  set name (name) {
    this._name = name
  }

  get marker (): number {
    return this._marker
  }

  set marker (id) {
    this._marker = id
  }

  addToGroup (group: string): boolean {
    if (!this.groups.includes(group)) {
      this.groups.push(group)
      return true
    } else return false
  }

  removeFromGroup (group: string): boolean {
    const groupid = this.groups.indexOf(group)
    if (groupid > -1) {
      this.groups.splice(groupid, 1)
      return true
    } else return false
  }
}

export { Group as default, Student }
