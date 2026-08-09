// Bootstrap du scan smartphone du sondage anonyme — bundle Vite séparé de
// main.ts, voir anonyme-scan.html/vite.config.ts et CLAUDE.md : pas d'import de
// store.ts/storage.ts/navigation.ts, et donc pas de Dexie dans ce bundle
// (l'accumulation de votes passe par anonymeResults.ts, pas par models/votes.ts
// qui exigerait un objet Question).
import './styles/base.css'
import './styles/anonyme-scan.css'
import AnonymeScanApp from './components/anonyme/scan/AnonymeScanApp.svelte'

const app = new AnonymeScanApp({
  target: document.getElementById('app-anonyme-scan')!
})

export default app
