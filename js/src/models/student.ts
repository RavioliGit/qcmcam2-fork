
export default class Student {
  private _name: string
  private readonly _groups: string[]
  private _marker: number

  constructor (name: string, group: string, markerId: number) {
    this._name = name
    this._groups = [group]
    this._marker = markerId > 0 ? markerId : 0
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
}
