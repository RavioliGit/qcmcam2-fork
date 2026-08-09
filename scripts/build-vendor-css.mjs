/**
 * Fabrique public/css/vendor.css : les feuilles tierces de l'application,
 * débarrassées de ce qu'elle n'utilise pas, concaténées en un seul fichier.
 *
 * Pourquoi c'est faisable sans risque ici : aucune classe n'est construite
 * dynamiquement dans les sources (pas un seul `'prefix-' + variable`), donc
 * tout nom de classe utilisé apparaît littéralement quelque part et PurgeCSS
 * le retrouve. Vérifié avant la première génération ; à revérifier si du code
 * se met un jour à concaténer des noms de classes.
 *
 * Deux feuilles échappent à l'élagage, volontairement :
 *   - katex.css, dont les classes sont produites à l'exécution par katex.mjs
 *     au moment de rendre une formule : elles n'existent dans aucun fichier
 *     que PurgeCSS puisse lire ;
 *   - rien d'autre.
 *
 * Usage : npm run css:vendor
 *
 * L'ordre de concaténation reproduit celui des <link> de l'ancien index.html :
 * plusieurs règles se départagent à spécificité égale, donc l'ordre compte.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PurgeCSS } from 'purgecss'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
// Les feuilles d'origine vivent HORS de public/, qui est déployé tel quel :
// y laisser 1,5 Mo de CSS non servi et 11 Mo de distribution RemixIcon
// gonflait le déploiement pour rien. Elles restent versionnées ici, comme
// matière première de la régénération.
const sourceDir = join(repoRoot, 'vendor-css')
const output = join(repoRoot, 'public', 'css', 'vendor.css')

// Ordre identique aux anciens <link> d'index.html.
const sheets = [
  { file: 'bulma.css', purge: true },
  { file: 'bulma-switch.min.css', purge: true },
  { file: 'bulma-checkradio.min.css', purge: true },
  { file: 'w3.css', purge: true },
  { file: 'katex.css', purge: false, why: 'classes générées à l’exécution par katex.mjs', woff2Only: true },
  { file: 'remixicon.css', purge: true, rebaseFonts: true }
]

// Tout ce qui peut contenir un nom de classe : gabarits, code TS (qui fabrique
// du DOM via utils.DOM.create), dictionnaires de traduction (qui contiennent
// des fragments HTML avec des attributs class), et la page hôte.
const content = [
  join(repoRoot, 'index.html'),
  join(repoRoot, 'eleve.html'),
  join(repoRoot, 'anonyme.html'),
  join(repoRoot, 'anonyme-scan.html'),
  join(repoRoot, 'src/**/*.svelte'),
  join(repoRoot, 'src/**/*.ts')
]

// Safelist volontairement vide. Un filet du genre /^is-/ paraît prudent mais
// conserverait la quasi-totalité de Bulma, qui n'est presque QUE des
// modificateurs is-*/has-* : mesuré, il ramenait le gain sur bulma.css de
// 712 Ko à 660 Ko au lieu de bien moins. Comme aucune classe n'est construite
// dynamiquement (vérifié, cf. l'en-tête), l'analyse littérale suffit.
//
// Deux familles sont néanmoins protégées, car elles ne sont écrites nulle part
// dans les sources :
//   - .is-checkradio et ses variantes, posées par bulma-checkradio sur des
//     <input> via des sélecteurs d'attribut ;
//   - html/body et les éléments nus, que PurgeCSS garde déjà d'office.
const safelist = {
  standard: [/^is-checkradio/],
  deep: [],
  greedy: []
}

// Le fichier produit vit dans public/css/, alors que remixicon.css vit dans
// public/css/fonts/ : ses url() relatives doivent être repréfixées. On ne
// garde que le woff2, seul format encore utile (les cibles de build — Chrome
// 87, Firefox 78, Safari 14, Edge 88, cf. vite.config.ts — le gèrent toutes),
// ce qui permet de supprimer les .eot/.ttf/.svg/.woff du dépôt.
// Attention : le @font-face d'origine porte DEUX déclarations src: successives
// (un repli IE9, puis la liste multi-formats). N'en réécrire qu'une laisse
// l'autre gagner, avec des chemins qui ne résolvent plus — icônes invisibles.
// Le bloc est donc réécrit en entier.
function rebaseRemixiconFonts (css) {
  const replacement = `@font-face {
  font-family: "remixicon";
  src: url('fonts/remixicon.woff2?t=1708865856766') format('woff2');
  font-display: swap;
}`
  const rewritten = css.replace(/@font-face\s*\{[^}]*\}/, replacement)
  if (!rewritten.includes("url('fonts/remixicon.woff2")) {
    throw new Error('Le @font-face de remixicon.css n’a pas pu être réécrit : vérifier le format du fichier source.')
  }
  return rewritten
}

// KaTeX déclare chaque police en woff2 + woff + ttf. Seul le woff2 est utile
// aux navigateurs visés (cf. build.target de vite.config.ts), et n'embarquer
// que lui divise par trois le poids de public/css/katexfonts/.
function keepWoff2Only (css) {
  return css.replace(/src:\s*([^;]+);/g, (whole, list) => {
    const woff2 = list.split(',').find((u) => u.includes('.woff2'))
    return woff2 === undefined ? whole : `src:${woff2.trim()};`
  })
}

const purgeResults = await new PurgeCSS().purge({
  content,
  css: sheets.filter((s) => s.purge).map((s) => join(sourceDir, s.file)),
  safelist,
  // Défauts conservés pour @font-face et @keyframes : aucun extracteur ne
  // saurait les relier de façon fiable à leur utilisation.
  //
  // variables:true en revanche, car Bulma 1.x déclare près de 4000 propriétés
  // personnalisées dans ses :root (127 Ko à lui seul) dont l'application
  // n'utilise qu'une poignée. Sans danger ici : le CSS de l'appli
  // (src/styles/, <style> des composants) ne référence aucune --bulma-*, et
  // rien dans le code ne lit ni n'écrit ces variables (les seuls
  // setProperty() portent sur --dx/--dy, définies par l'appli elle-même).
  variables: true
})

const byFile = new Map(purgeResults.map((r) => [r.file, r.css]))
const chunks = []
let before = 0

for (const sheet of sheets) {
  const path = join(sourceDir, sheet.file)
  const original = readFileSync(path, 'utf8')
  before += original.length
  let css = sheet.purge ? (byFile.get(path) ?? '') : original
  if (sheet.rebaseFonts) css = rebaseRemixiconFonts(css)
  if (sheet.woff2Only) css = keepWoff2Only(css)
  const note = sheet.purge
    ? `élagué : ${(original.length / 1024).toFixed(1)} Ko -> ${(css.length / 1024).toFixed(1)} Ko`
    : `conservé intégralement (${sheet.why})`
  chunks.push(`/* ===== ${sheet.file} — ${note} ===== */\n${css.trim()}\n`)
  console.log(`  ${sheet.file.padEnd(28)} ${note}`)
}

const header = `/*
 * Feuilles tierces de QCMCam, élaguées et concaténées.
 *
 * NE PAS MODIFIER À LA MAIN : régénéré par « npm run css:vendor »
 * (scripts/build-vendor-css.mjs), qui repart des fichiers d'origine rangés
 * dans vendor-css/. Toute retouche manuelle serait perdue à la régénération.
 *
 * Les styles propres à l'application ne sont PAS ici : ils vivent dans
 * src/styles/ et dans les <style> des composants, bundlés par Vite.
 */
`

writeFileSync(output, header + '\n' + chunks.join('\n'))
const after = readFileSync(output, 'utf8').length
console.log(`\nvendor.css : ${(before / 1024).toFixed(1)} Ko -> ${(after / 1024).toFixed(1)} Ko (${(100 - (after / before) * 100).toFixed(1)} % en moins)`)
