import affichage from './affichage.js'
/**
 * Comportement des boutons de la page d'accueil
 */

const tabs = [ 'start', 'markers', 'openusage', 'connect', 'newuser', 'qcm', 'groups' ]
for (const i of tabs) {
  const elem = document.getElementById('btn-' + i)
  if (elem != null) { elem.onclick = () => { affichage.showTab('qm-' + i) } }
}
