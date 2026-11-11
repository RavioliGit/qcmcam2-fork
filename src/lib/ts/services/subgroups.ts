// Traduction des sous-groupes d'un groupe importé : un fichier de groupes
// (groupes.json) référence ses élèves par leurs identifiants sur le poste
// d'origine, alors que l'import recrée chaque élève avec un identifiant neuf.
// Sans cette traduction, les sous-groupes pointent vers des élèves absents
// (ou, pire, vers des élèves sans rapport ayant ces identifiants ici).

export interface RemappedSubgroups {
  subgroups: number[][]
  missing: number[]
}

export function remapSubgroups (subgroups: number[][] | undefined, idMap: Map<number, number>): RemappedSubgroups {
  if (!Array.isArray(subgroups)) return { subgroups: [[], []], missing: [] }
  const missing: number[] = []
  const remapped = subgroups.map((subgroup) => {
    const ids: number[] = []
    for (const oldId of subgroup) {
      const newId = idMap.get(Number(oldId))
      if (newId === undefined) missing.push(Number(oldId))
      else ids.push(newId)
    }
    return ids
  })
  return { subgroups: remapped, missing }
}
