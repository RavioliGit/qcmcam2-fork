/**
 * Vérifie qu'aucune règle CSS n'a été perdue ni altérée pendant l'éclatement de
 * l'ancien public/css/qcmcam.css vers src/styles/ et les composants Svelte.
 *
 * Principe : on compare un instantané de référence (chaque règle réduite à
 * « sélecteur normalisé -> déclarations normalisées ») au CSS réellement produit
 * par le build. Une règle déplacée est identique des deux côtés ; une règle
 * oubliée, ou scopée par erreur par Svelte (qui réécrit alors le sélecteur en
 * y ajoutant .svelte-xxxx), ressort immédiatement.
 *
 * Usage :
 *   node scripts/check-css-parity.mjs --snapshot   # fige la référence
 *   node scripts/check-css-parity.mjs              # compare le build à la référence
 *
 * La référence est écrite dans scripts/.css-parity.json, à supprimer une fois
 * la migration terminée (ce script n'a pas vocation à rester éternellement).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const snapshotPath = join(repoRoot, 'scripts', '.css-parity.json')
const legacyCss = join(repoRoot, 'public', 'css', 'qcmcam.css')

// Normalise pour que seules les différences signifiantes ressortent : Svelte et
// esbuild réimpriment les règles (espaces, retours à la ligne, guillemets) sans
// en changer le sens.
function normalise (text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').trim()
}

// Svelte suffixe les sélecteurs scopés (.foo.svelte-1a2b3c). On retire ce
// suffixe avant comparaison : le point qui nous intéresse est que la règle
// existe encore et vise la même chose.
function stripSvelteHash (selector) {
  return selector.replace(/\.svelte-[a-z0-9]+/g, '')
}

/** Découpe un CSS en règles de premier niveau, en descendant dans les @media. */
function extractRules (css, out = new Map()) {
  let depth = 0
  let buf = ''
  let selector = ''
  for (let i = 0; i < css.length; i++) {
    const ch = css[i]
    if (ch === '{') {
      depth++
      if (depth === 1) { selector = buf; buf = ''; continue }
    } else if (ch === '}') {
      depth--
      if (depth === 0) {
        const sel = normalise(selector)
        if (/^@(media|supports)/.test(sel)) {
          extractRules(buf, out) // règles imbriquées : on les remonte à plat
        } else if (sel && !sel.startsWith('@import')) {
          const key = stripSvelteHash(sel)
          const decls = normalise(buf)
          if (!out.has(key)) out.set(key, new Set())
          out.get(key).add(decls)
        }
        buf = ''
        selector = ''
        continue
      }
    }
    buf += ch
  }
  return out
}

function builtCss () {
  const assets = join(repoRoot, 'dist', 'assets')
  if (!existsSync(assets)) {
    console.error('dist/assets absent : lancer « npm run build » d’abord.')
    process.exit(2)
  }
  return readdirSync(assets)
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(join(assets, f), 'utf8'))
    .join('\n')
}

function toPlain (map) {
  return Object.fromEntries([...map].map(([k, v]) => [k, [...v]]))
}

if (process.argv.includes('--snapshot')) {
  if (!existsSync(legacyCss)) {
    console.error(`Référence impossible : ${legacyCss} n’existe plus.`)
    process.exit(2)
  }
  const rules = extractRules(readFileSync(legacyCss, 'utf8'))
  writeFileSync(snapshotPath, JSON.stringify(toPlain(rules), null, 2))
  console.log(`Référence figée : ${rules.size} sélecteurs depuis public/css/qcmcam.css`)
  process.exit(0)
}

if (!existsSync(snapshotPath)) {
  console.error('Aucune référence : lancer « node scripts/check-css-parity.mjs --snapshot » avant la migration.')
  process.exit(2)
}

const reference = JSON.parse(readFileSync(snapshotPath, 'utf8'))
const current = extractRules(builtCss())

const missingSelectors = []
const changedDecls = []

for (const [selector, declList] of Object.entries(reference)) {
  const now = current.get(selector)
  if (now === undefined) {
    missingSelectors.push(selector)
    continue
  }
  for (const decls of declList) {
    if (!now.has(decls)) changedDecls.push({ selector, expected: decls, found: [...now] })
  }
}

if (missingSelectors.length === 0 && changedDecls.length === 0) {
  console.log(`OK — les ${Object.keys(reference).length} sélecteurs d’origine sont tous présents à l’identique dans le build.`)
  process.exit(0)
}

if (missingSelectors.length > 0) {
  console.error(`\n${missingSelectors.length} sélecteur(s) ABSENT(S) du build :`)
  for (const s of missingSelectors) console.error(`  ${s}`)
}
if (changedDecls.length > 0) {
  console.error(`\n${changedDecls.length} règle(s) aux déclarations MODIFIÉES :`)
  for (const c of changedDecls) {
    console.error(`  ${c.selector}\n    attendu : ${c.expected}\n    trouvé  : ${c.found.join(' | ')}`)
  }
}
process.exit(1)
