import utils from './utils'
import katex from '../../js/katex/katex.mjs'

export interface RenderLatexOptions {
  // Enveloppe chaque formule dans \mathsf{...} avant rendu (option "sans
  // serif" des réglages, voir ModalSettings.svelte/config.ts) — appliqué ici
  // plutôt qu'à la saisie pour couvrir toutes les sources de formules
  // (Markdown, CKEditor, import v1) d'un seul endroit. Pas de lecture directe
  // de store.ts ici : ce module est aussi importé par le bundle isolé du
  // lecteur élève (eleve.html), qui n'a pas accès à la config enseignant.
  sansSerif?: boolean
}

export function renderLatex (eltId: string, options: RenderLatexOptions = {}) {
  const elTex = document.querySelectorAll('#' + eltId + ' .math-tex')
  let Tex = ''
  for (const texElement of Array.from(elTex)) {
    if (texElement.querySelector('span.katex') !== null) {
      const annotation = texElement.querySelector('annotation')
      if (annotation !== null) Tex = utils.text.decodeHtmlEntity(annotation.innerHTML.trim())
    } else {
      Tex = utils.text.decodeHtmlEntity(texElement.innerHTML.trim())
    }
    Tex = Tex.replace(/\\[()]/g, '')
    // Un appel précédent sur ce même élément (déjà rendu) a pu enrober la
    // formule ci-dessus : l'annotation KaTeX extraite au-dessus la
    // contiendrait alors déjà, empêchant de désactiver l'option sans
    // re-décaper d'abord — sinon un \mathsf{} imbriqué s'accumulerait à
    // chaque re-rendu et resterait figé même après désactivation du réglage.
    const previouslyWrapped = /^\\mathsf\{([\s\S]*)\}$/.exec(Tex)
    if (previouslyWrapped !== null) Tex = previouslyWrapped[1]
    if (options.sansSerif === true) Tex = `\\mathsf{${Tex}}`
    try {
      katex.render(Tex, texElement, {
        throwOnError: false,
        errorColor: '#FFF'
      })
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/restrict-plus-operands
      texElement.innerHTML = err + ' erreur de rendu avec ' + Tex
    }
  }
}
