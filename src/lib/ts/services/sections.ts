// Arborescence des sections de la vue QCM (sections et sous-sections, profondeur libre)
// et sa traduction en chemin de dossiers Nextcloud — voir
// docs/specs/nextcloud-user-storage-extensions.md, point 3.
//
// Une section pointe son parent par id (0 = racine). Toutes les fonctions ici sont
// tolérantes aux données incohérentes : un parentId qui ne correspond à aucune section
// (section supprimée hors de l'appli, sauvegarde partielle) est traité comme racine, et
// un cycle éventuel est coupé — sans quoi une section deviendrait invisible dans la vue
// ou ferait boucler l'affichage.
import Section from '../models/section'
import { slugify } from './nextcloudUserStorage'

export const NO_SECTION = 0
// Garde-fou de profondeur : borne les parcours ascendants/descendants même si les
// données décrivaient un cycle.
const MAX_DEPTH = 20

export interface SectionNode {
  section: Section
  depth: number
  hasChildren: boolean
}

function byName (a: Section, b: Section): number {
  return a.name.localeCompare(b.name)
}

// parentId inexistant = racine (cf. en-tête), pour ne jamais perdre une section
function effectiveParentId (sections: Section[], section: Section): number {
  if (section.parentId === NO_SECTION) return NO_SECTION
  return sections.some((s) => s.id === section.parentId) ? section.parentId : NO_SECTION
}

export function childrenOf (sections: Section[], parentId: number): Section[] {
  return sections.filter((s) => effectiveParentId(sections, s) === parentId).sort(byName)
}

// Parcours préfixe de l'arbre : chaque section suivie de ses descendants, triés par nom
// à chaque niveau. `collapsed` contient les id des sections repliées : leurs descendants
// sont omis de la liste (donc non rendus), la section elle-même reste présente.
export function flattenSections (sections: Section[], collapsed: Set<number> = new Set()): SectionNode[] {
  const result: SectionNode[] = []
  const visited = new Set<number>()
  const walk = (parentId: number, depth: number): void => {
    if (depth > MAX_DEPTH) return
    for (const section of childrenOf(sections, parentId)) {
      if (visited.has(section.id)) continue
      visited.add(section.id)
      const children = childrenOf(sections, section.id)
      result.push({ section, depth, hasChildren: children.length > 0 })
      if (!collapsed.has(section.id)) walk(section.id, depth + 1)
    }
  }
  walk(NO_SECTION, 0)
  return result
}

// Chaîne racine → section demandée (incluse). Tableau vide si l'id est inconnu ou 0.
export function ancestorsPath (sections: Section[], sectionId: number): Section[] {
  const path: Section[] = []
  const seen = new Set<number>()
  let current = sections.find((s) => s.id === sectionId)
  while (current !== undefined && !seen.has(current.id) && path.length <= MAX_DEPTH) {
    seen.add(current.id)
    path.unshift(current)
    const parentId = effectiveParentId(sections, current)
    current = parentId === NO_SECTION ? undefined : sections.find((s) => s.id === parentId)
  }
  return path
}

// Libellé hiérarchique pour les sélecteurs (« Maths / 6e / Fractions »)
export function sectionLabel (sections: Section[], sectionId: number, separator = ' / '): string {
  return ancestorsPath(sections, sectionId).map((s) => s.name).join(separator)
}

// Chemin de dossiers Nextcloud correspondant : un dossier par niveau de section, ce qui
// fait que le stockage distant reflète exactement l'arborescence locale. Vide pour un QCM
// sans section (= racine du dossier de sauvegarde).
export function sectionFolderPath (sections: Section[], sectionId: number): string {
  return ancestorsPath(sections, sectionId).map((s) => slugify(s.name)).join('/')
}

// Descendants d'une section (elle exclue), utilisé pour la suppression en cascade.
export function descendantIds (sections: Section[], sectionId: number): number[] {
  const result: number[] = []
  const walk = (parentId: number, depth: number): void => {
    if (depth > MAX_DEPTH) return
    for (const child of childrenOf(sections, parentId)) {
      if (result.includes(child.id)) continue
      result.push(child.id)
      walk(child.id, depth + 1)
    }
  }
  walk(sectionId, 0)
  return result
}

// Interdit de ranger une section sous elle-même ou sous un de ses descendants
export function canMoveSection (sections: Section[], sectionId: number, newParentId: number): boolean {
  if (sectionId === newParentId) return false
  return !descendantIds(sections, sectionId).includes(newParentId)
}

// Retrouve — ou crée — la chaîne de sections correspondant à une suite de noms de
// dossiers (import depuis le nuage : les sous-répertoires deviennent des sous-sections).
// La comparaison se fait sur le slug, pas sur le nom brut : c'est ce qui a servi à
// nommer le dossier distant, donc « Maths 6e » et « maths-6e » désignent bien le même
// dossier et ne doivent pas créer deux sections. Retourne l'id de la section la plus
// profonde (0 si la liste est vide) et la liste des sections mise à jour.
export async function ensureSectionPath (
  sections: Section[], folderNames: string[]
): Promise<{ sectionId: number, sections: Section[] }> {
  let updated = [...sections]
  let parentId = NO_SECTION
  for (const folderName of folderNames) {
    const wanted = slugify(folderName)
    if (wanted === '') continue
    const existing = childrenOf(updated, parentId).find((s) => slugify(s.name) === wanted)
    if (existing !== undefined) {
      parentId = existing.id
      continue
    }
    const section = new Section(folderName, 0, parentId)
    await section.init()
    updated = [...updated, section]
    parentId = section.id
  }
  return { sectionId: parentId, sections: updated }
}
