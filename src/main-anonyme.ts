// Bootstrap du sondage anonyme (poste enseignant) — bundle Vite séparé de
// main.ts, voir anonyme.html/vite.config.ts et CLAUDE.md : ce n'est pas une vue
// de l'appli enseignant, donc pas d'import de store.ts/storage.ts/navigation.ts
// ni de question.css/show.css/app.css (aucune question n'est rendue ici).
import './styles/base.css'
import './styles/anonyme.css'
import AnonymeApp from './components/anonyme/AnonymeApp.svelte'

const app = new AnonymeApp({
  target: document.getElementById('app-anonyme')!
})

export default app
