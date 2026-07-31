// Bootstrap du lecteur QCM autonome (élève) — bundle Vite séparé de main.ts,
// voir eleve.html/vite.config.ts et CLAUDE.md : ce n'est pas une vue de
// l'appli enseignant, donc pas d'import de store.ts/storage.ts/navigation.ts
// ni de show.css/app.css, seulement ce dont le rendu de question a besoin.
import './styles/base.css'
import './styles/question.css'
import './styles/eleve.css'
import EleveApp from './components/eleve/EleveApp.svelte'

const app = new EleveApp({
  target: document.getElementById('app-eleve')!
})

export default app
