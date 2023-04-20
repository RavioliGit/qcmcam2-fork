import affichage from './affichage.js';
/**
 * Comportement des boutons de la page d'accueil
 */
const tabs = ["start", "markers", "openusage"];
for (const i of tabs) {
    let elem = document.getElementById("btn-" + i);
    if (elem)
        elem.onclick = () => { affichage.showTab("qm-" + i); };
}
let elem = document.getElementById("btn-connect");
if (elem)
    elem.onclick = () => { location.href = "connect.html"; };
elem = document.getElementById("btn-newuser");
if (elem)
    elem.onclick = () => { location.href = "newuser.html"; };
