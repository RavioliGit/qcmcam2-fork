/**
 * Outil de migration jetable : extrait des plages de lignes de
 * public/css/qcmcam.css vers un autre fichier, en emportant les commentaires
 * qui précèdent immédiatement chaque plage (ils documentent la règle et ne
 * doivent pas rester orphelins derrière elle).
 *
 * Usage :
 *   node scripts/css-extract.mjs <destination> <debut-fin> [<debut-fin> ...]
 *
 * Les lignes sont celles du fichier AVANT extraction : l'outil retire toutes
 * les plages en une passe, donc les numéros restent ceux du fichier d'origine
 * pour un même appel. À supprimer une fois la migration terminée.
 */
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(repoRoot, 'public', 'css', 'qcmcam.css')

const [dest, ...rangeArgs] = process.argv.slice(2)
if (!dest || rangeArgs.length === 0) {
  console.error('Usage : node scripts/css-extract.mjs <destination> <debut-fin> [...]')
  process.exit(2)
}

const lines = readFileSync(source, 'utf8').split('\n')
const taken = new Set()
const blocks = []

for (const arg of rangeArgs) {
  const [a, b] = arg.split('-').map(Number)
  if (!a || !b || b < a) { console.error(`Plage invalide : ${arg}`); process.exit(2) }
  // Remonte sur les commentaires et les lignes vides qui précèdent la règle.
  let start = a - 1 // index 0
  while (start > 0) {
    const prev = lines[start - 1].trim()
    if (prev.startsWith('/*') || prev.startsWith('*') || prev.endsWith('*/') || prev === '') {
      if (prev === '' && !lines[start - 2]?.trim().endsWith('*/')) break
      start--
    } else break
  }
  const block = []
  for (let i = start; i <= b - 1; i++) {
    if (!taken.has(i)) { taken.add(i); block.push(lines[i]) }
  }
  blocks.push(block.join('\n').replace(/^\n+|\n+$/g, ''))
}

const header = existsSync(join(repoRoot, dest)) ? '\n\n' : ''
appendFileSync(join(repoRoot, dest), header + blocks.join('\n\n') + '\n')

const remaining = lines.filter((_, i) => !taken.has(i)).join('\n').replace(/\n{3,}/g, '\n\n')
writeFileSync(source, remaining)

console.log(`${blocks.length} bloc(s) déplacé(s) vers ${dest} — ${taken.size} lignes retirées de qcmcam.css`)
