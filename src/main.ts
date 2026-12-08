// Les feuilles partagées sont importées ici, AVANT App.svelte, uniquement pour
// figer leur ordre d'émission dans le bundle : elles reprennent celui qu'avaient
// leurs règles dans l'ancien public/css/qcmcam.css, dont plusieurs comptent sur
// l'ordre du fichier pour départager des sélecteurs de spécificité égale.
// Sans ces lignes, l'ordre dépendrait du parcours du graphe de modules, donc de
// l'ordre des imports dans les composants — bien trop fragile.
// Les composants concernés les importent aussi, pour que la dépendance reste
// lisible depuis le composant ; Vite dédoublonne.
import './styles/base.css'
import './styles/question.css'
import './styles/show.css'
// [fork Primaria] tema de diapositivas (después de question.css y show.css)
import './styles/fork-slides.css'
import './styles/fork-results.css'
import './styles/fork-icons.css'
import './styles/fork-show.css'
import './styles/fork-show-settings.css'
import './styles/fork-thumbs.css'
import './styles/fork-images.css'
import './styles/fork-dark.css'
import './styles/fork-editor.css'
// Tailwind en dernier : il arrivait déjà après qcmcam.css dans l'ancien
// index.html, le bundle Vite étant chargé après les feuilles statiques.
import './app.css'
import App from './components/App.svelte'

const app = new App({
  target: document.getElementById('app')!
})

export default app
