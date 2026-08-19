import storage from '../services/storage.js'

// une section permet de ranger les qcm par thème/matière/niveau pour les retrouver plus facilement.
// Une section peut être rangée dans une autre (sous-section) via _parentId ; 0 = section racine.
// L'arborescence est manipulée par services/sections.ts, qui est aussi le seul endroit à savoir
// la traduire en chemin de dossiers pour le stockage Nextcloud.
export default class Section {
  private _id: number
  private _name: string
  private _parentId: number

  constructor (name: string, id?: number, parentId?: number) {
    this._id = id ?? 0
    this._name = name
    this._parentId = parentId ?? 0
  }

  async init (): Promise<number> {
    if (this._id === 0) await this.save()
    return this._id
  }

  async save (): Promise<number> {
    if (storage.isAvailable()) {
      if (this._id === 0) {
        // cf. Qcm.save() : add() fige _id = 0 dans l'enregistrement, il faut le réécrire
        this._id = Number(await storage.db.store_sections.add({ data: this }))
        await storage.db.store_sections.put({ data: this, uid: this._id })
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
    // _parentId absent des sections créées avant les sous-sections : racine par défaut
    return new Section(section._name, uid ?? section._id, section._parentId ?? 0)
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

  get parentId (): number {
    return this._parentId
  }

  set parentId (parentId: number) {
    this._parentId = parentId
  }
}
