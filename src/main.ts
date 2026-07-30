import App from './components/App.svelte'
// Avant app.css (Tailwind) : reproduit l'ordre de l'ancien index.html, où
// public/css/qcmcam.css était chargé avant le bundle Vite qui porte Tailwind.
// Inverser les deux lignes changerait qui gagne en cas d'égalité de spécificité.
import './styles/base.css'
import './app.css'

const app = new App({
  target: document.getElementById('app')!
})

export default app
