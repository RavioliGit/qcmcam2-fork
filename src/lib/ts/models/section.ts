import storage from '../services/storage.js'

// une section permet de ranger les qcm par thème/matière/niveau pour les retrouver plus facilement
export default class Section {
  private _id: number
  private _name: string

  constructor (name: string, id?: number) {
    this._id = id ?? 0
    this._name = name
  }

  async init (): Promise<number> {
    if (this._id === 0) await this.save()
    return this._id
  }

  async save (): Promise<number> {
    if (storage.isAvailable()) {
      if (this._id === 0) {
        this._id = Number(await storage.db.store_sections.add({ data: this }))
      } else {
        await storage.db.store_sections.put({ data: this, uid: this._id })
      }
    }
    return this._id
  }

  static async loadAll (): Promise<Section[]> {
    const sections: Section[] = []
    if (storage.isAvailable()) {
      const results = await storage.db.store_sections.toArray()
      for (const result of results) {
        sections.push(Section.remake(result.data, result.uid))
      }
    }
    return sections
  }

  static async delete (id: number): Promise<void> {
    if (storage.isAvailable()) {
      await storage.db.store_sections.delete(id)
    }
  }

  static remake (section: Section, uid?: number): Section {
    return new Section(section._name, uid ?? section._id)
  }

  get id (): number {
    return this._id
  }

  get name (): string {
    return this._name
  }

  set name (name: string) {
    this._name = name
  }
}
