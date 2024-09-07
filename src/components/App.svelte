<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte'
  import { DEFAULT_VIEW, isView, type View } from '../lib/ts/models/view'
  import '../lib/js/katex/katex.min.css'
  import { currentView } from '../lib/ts/services/store'
  import Generator from './generator/Generator.svelte'

  onMount(async () => {
    updateParams()
    addEventListener('popstate', updateParams)
    await tick()
    await import('../lib/ts/qcmcam')
  })

  onDestroy(() => {
    removeEventListener('popstate', updateParams)
  })

  function updateParams () {
    const url = new URL(window.location.href)
    const selectedView = url.searchParams.get('view')
    let newView: View = DEFAULT_VIEW
    if (isView(selectedView)) {
      newView = selectedView
    }
    currentView.set(newView)
  }

</script>

{#if $currentView === 'generator'}
  <Generator />
{:else}
<header class="navbar is-white">
  <div class="navbar-brand">
    <a class="navbar-item" id="btn-start" style="padding: 0;">
      <img title="Accueil" src="images/QCMCam-logo.png" alt="logo qcmcam">
    </a>
    <a role="button" class="navbar-burger" aria-label="menu" aria-expanded="false" data-target="navbarBasicExample">
      <span aria-hidden="true"></span>
      <span aria-hidden="true"></span>
      <span aria-hidden="true"></span>
    </a>
  </div>
  <div class="navbar-menu">
    <div class="navbar-start">
      <a class="navbar-item" id="btn-qcm"><i class="ri-article-line"></i> QCMs</a>
      <a class="navbar-item" id="btn-groups"><i class="ri-group-line"></i> Groupes</a>
      <a class="navbar-item" id="btn-statistics"><i class="ri-file-chart-line"></i> Stats</a>
      <a class="navbar-item" id="btn-open-start-qcm"><i class="ri-play-line"></i> Démarrer</a>
      <a class="navbar-item" id="btn-markers">Cartes</a>
      <a class="navbar-item" id="btn-settings" title="Réglages"><i class="ri-settings-3-line"></i></a>
      <a class="navbar-item" id="btn-openusage">Usage libre</a>
    </div>
      <!--
    <div class="navbar-end">
      <div class="navbar-item has-dropdown is-hoverable">
        <a class="navbar-link" id="btn-connect">Connexion</a>
        <div class="navbar-dropdown">
          <a class="navbar-item" id="btn-newuser">Inscription</a>
        </div>
      </div>
      <div class="navbar-item has-dropdown is-hoverable">
        <a class="navbar-link">
          <i class="ri-earth-line ri-ml1"></i> Langue
        </a>
        <div class="navbar-dropdown is-right">
          <a class="navbar-item">
            <img src="images/flags/flag-fr.png" alt="Drapeau français"> Français
          </a>
          <a href="#" class="navbar-item">
            <img src="images/flags/flag-en.png" alt="English flag"> English
          </a>
          <a href="#" class="navbar-item">
            <img src="images/flags/flag-de.png" alt="Deutsche Flagge"> Deutsch
          </a>
          <a href="#" class="navbar-item">
            <img src="images/flags/flag-it.png" alt="Bandiera italiana"> Italiano
          </a>
          <a href="#" class="navbar-item">
            <img src="images/flags/flag-es.png" alt="Bandera española"> Español
          </a>
          <a href="#" class="navbar-item">
            <img src="images/flags/Flag_of_Esperanto.svg" alt="Flago de esperanto" width="23"> Traduire
          </a>
        </div>
      </div>
    </div>-->
  </div>
</header>
<div id="qm-start" class="tab">
  <div class="columns" style="margin: 6em;">
    <div class="column is-one-third">
      <img src="images/QCMCam-logobig.png" alt="logo QCMCam">
    </div>
    <div class="column">
      <h2 class="title">Amusez-vous !</h2>
      <p>Animez vos cours à l'aide de cette application web qui vous permet de sonder rapidement une classe à
        l'aide d'une webcam (ou <span class="has-text-danger">bientôt d'un smartphone</span>) et de cartes distribuées à vos élèves !</p>
      <button class="button mt-4" id="btn-about">En savoir plus</button>
    </div>
  </div>
  <div class="columns" style="margin: 6em;">
    <div class="column">
      <h2 class="title">Créez vos questionnaires</h2>
      <p>Un éditeur simple de questions et réponses vous permet de créer dimplement vos questionnaires. Vous
        pouvez également aller piocher dans la bibliothèque existante pour aller encore plus vite.</p>
    </div>
    <div class="column  is-one-third">
      <img src="images/undraw_content_creator_re_pt5b.svg" alt="Créer vos questionnaires"
        style="height:100%;max-height:200px;">
    </div>
  </div>
  <div class="columns" style="margin: 6em;">
    <div class="column is-one-third">
      <img src="images/undraw_team_re_0bfe.svg" alt="Gérer vos groupes" style="height:100%;max-height:200px;">
    </div>
    <div class="column">
      <h2 class="title">Gérez vos groupes</h2>
      <p>Créez vos groupes de travail facilement en les important depuis vos outils de travail comme pronote.
        Affectez leur des cartes et le tour est joué.</p>
    </div>
  </div>

  <div class="columns" style="margin: 6em;">
    <div class="column">
      <h2 class="title">Analysez les résultats</h2>
      <p>Récupérez les résultats des sondages pour évaluer vos élèves.</p>
    </div>
    <div class="column is-one-third">
      <img src="images/undraw_performance_overview_re_mqrq.svg" alt="logo QCMCam" class="w3-image"
        style="height:100%;max-height:200px;">
    </div>
  </div>
</div>
<div id="qm-qcm" class="is-hidden tab">
  <nav class="navbar">
    <div class="navbar-menu">
      <div class="navbar-brand">
        <div class="navbar-item"> Commandes :</div>
      </div>
      <div class="navbar-start">
        <a id="btn-add-qcm" class="navbar-item"><i class="ri-play-list-add-line"></i> Créer un qcm</a>
        <a id="btn-import-qcm" class="navbar-item"><i class="ri-file-upload-line"></i> Importer des qcm</a>
        <a id="btn-download-qcms" class="navbar-item"><i class="ri-file-download-line"></i> Télécharger</a>
        <!-- <a id="btn-save-qcms"><i class="ri-save-line"></i> Enregistrer</a>-->
      </div>
    </div>
  </nav>
  <div id="qcms-list">
    <div class="tabs mb-0">
      <ul>
        <li><a>Mes questionnaires</a></li>
        <li><a title="Ajouter une section"><i class="ri-add-line"></i></a></li>
      </ul>
    </div>
    <section id="section-qcms-0">
    </section>
  </div>
</div>
<div id="qm-qcm-editor" class="is-hidden tab is-flex">
  <div class="p-3 is-flex-grow-1">
    <div class="p-3" id="questions-list-container">
      <div id="qcm-name-commands">
        <button class="button is-danger" id="btn-qcm-delete"><i class="ri-delete-bin-line"></i></button>
      </div>
      <h4 id="question-list-name" class="title p-3">Sélectionner un QCM...</h4>
      <div id="questions-list-general-commands">
        <input id="switchShowCorrectAnswers" type="checkbox" name="switchShowCorrectAnswers"
          class="switch is-rounded">
        <label for="switchShowCorrectAnswers">Colorer les réponses correctes</label>
        <input id="switchIsQCMColored" type="checkbox" name="switchIsQCMColored" class="switch is-rounded is-info">
        <label for="switchIsQCMColored">Colorer les réponses</label>
        <div class="is-hidden" id="ColorEditorQCM">
          <div class="field is-horizontal" id="defaultColorsEditor">
            <button class="button" id="defaultColorEditor0">Défaut
              <span id="editorConfigColor1">A</span>
              <span id="editorConfigColor2">B</span>
              <span id="editorConfigColor3">C</span>
              <span id="editorConfigColor4">D</span>
            </button>
            <label for="defaultColorEditor1" class="field-label">A</label>
            <input type="color" id="defaultColorEditor1" class="input is-link" value="#a8f9f9">
            <label for="defaultColorEditor2" class="field-label">B</label>
            <input type="color" id="defaultColorEditor2" class="input is-link" value="#f9b7d8">
            <label for="defaultColorEditor3" class="field-label">C</label>
            <input type="color" id="defaultColorEditor3" class="input is-link" value="#c5bcf8">
            <label for="defaultColorEditor4" class="field-label">D</label>
            <input type="color" id="defaultColorEditor4" class="input is-link" value="#f8f596">
          </div>
        </div>
      </div>
      <div id="questions-list">
        <div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold is-flex">
          <div class="is-flex is-justify-content-center is-flex-direction-column mx-4"><i
              class="ri-arrow-left-s-line"></i></div>
          <div>Sélectionner/Créer/Charger un qcm<br> pour voir et éditer ses questions</div>
        </div>
      </div>
    </div>
  </div>
</div>
<div id="qm-groups" class="is-hidden tab is-flex">
  <div>
    <aside class="menu mx-2">
      <p class="menu-label">Vos groupes</p>
      <ul class="menu-list" id="groups-list">
        <li>Pas de groupe</li>
      </ul>
      <p class="menu-label">Commandes</p>
      <ul class="menu-list">
        <li id="btn-add-group"><a><i class="ri-play-list-add-line"></i> Ajouter un groupe</a></li>
        <li id="btn-import-groups"><a><i class="ri-file-upload-line"></i> Importer des groupes</a></li>
        <li id="btn-download-groups"><a><i class="ri-file-download-line"></i> Télécharger</a></li>
        <!--<li id="btn-save-groups"><a><i class="ri-save-line"></i> Enregistrer</a></li>-->
      </ul>
    </aside>
  </div>
  <div class="p-3 is-flex-grow-1">
    <div class="p-3" id="students-list">
      <div class="py-6 is-size-3 has-text-grey-light has-text-weight-bold">
        <i class="ri-arrow-left-s-line"></i> Sélectionner un groupe pour voir/éditer ses éléments
      </div>
    </div>
  </div>
</div>
<div id="qm-markers" class="is-hidden tab" style="margin: 3em;">
  <div class="columns">
    <div class="column is-one-third">
      <img src="images/markers.png" alt="4 cartes QCMCam">
    </div>
    <div class="column">
      <h2 class="title">Cartes</h2>
      <div class="p-4">
        <p>Imprimez vos cartes à la bonne taille. Dans des assez petites salles, les cartes A5 conviennent.
          Dans des salles un peu plus grandes, vous pouvez imprimer sur du A4, voir du A3 pour les
          très longues salles.</p>
        <p>La caméra aussi a de l'importance. Dans l'idéal c'est une caméra HD, pour plus de précision, à focale
          large (120°) qui pourra être installée face à votre classe et vous n'aurez ainsi pas besoin de la
          bouger pour scanner tout le monde.</p>
        <p>Vous pouvez imprimer vos cartes et les plastifier dans des films mat pour éviter les reflets et
          les distribuer à chaque séance. Personnellement, je les ai distribués à chaque élève en leur
          demandant de les coller sur du carton et ils le gardent dans leur cahier.</p>
      </div>
    </div>
  </div>
  <div class="columns is-align-items-stretch">
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
            <h2 class="title card-header-title">Cartes A5</h2>
        </header>
        <div class="card-content">
          <b>Cartes numérotés de 1 à 30</b>
          <div class="is-small">Pour une salle de taille moyenne, notamment en profondeur, deux
            cartes par page imprimée.</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/QCMCam marqueurs 1_30 - A5 sur A4.pdf">
              <i class="ri-file-download-line qm-rel-top1"></i> Télécharger
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="title card-header-title">Cartes A5+</h2>
        </header>
        <div class="card-content">
          <b>Cartes numérotés de 31 à 60</b>
          <div class="is-small">Pour une salle de taille moyenne, notamment en profondeur, deux
            cartes par page.</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/QCMCam marqueurs 31_60 - A5 sur A4.pdf">
            <i class="ri-file-download-line qm-rel-top1"></i> Télécharger
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="title card-header-title">Cartes A4++</h2>
        </header>
        <div class="card-content">
          <b>Cartes numérotés de 61 à 90</b>
          <div class="is-small">Pour une salle de taille moyenne, notamment en profondeur, deux
            cartes par page imprimée.</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/QCMCam marqueurs 61_90 - A4.pdf">
            <i class="ri-file-download-line qm-rel-top1"></i> Télécharger
          </a>
        </footer>
      </div>
    </div>
  </div>
  <div class="columns is-align-items-stretch">
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="title card-header-title">Cartes A4</h2>
        </header>
        <div class="card-content">
          <b>Cartes numérotés de 1 à 30</b>
          <div class="is-small">Pour une salle de bonne taille, notamment en profondeur, un marqueur
            par page.</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/QCMCam cartes 1_30 light - A4.pdf">
            <i class="ri-file-download-line qm-rel-top1"></i> Télécharger
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="card-header-title title">Cartes A4+</h2>
        </header>
        <div class="card-content">
          <b>Cartes numérotés de 31 à 90</b>
          <div class="is-small">Pour une salle de taille moyenne, notamment en profondeur, deux
            cartes par page imprimée.</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="docs/QCMCam marqueurs 31_60 - A4.pdf">
            <i class="ri-file-download-line qm-rel-top1"></i> Télécharger
          </a>
        </footer>
      </div>
    </div>
    <div class="column is-one-third">
      <div class="card">
        <header class="card-header">
          <h2 class="card-header-title title">Générateur</h2>
        </header>
        <div class="card-content">
          <b>Générateur de cartes</b>
          <div class="is-small">Pour les élèves distraits, afficher un marqueur sur une
            tablette, ou générer le nombre de marqueur que l'on veut (jusqu'à 157).</div>
        </div>
        <footer class="card-footer is-justify-content-center p-2">
          <a href="?view=generator">
            <i class="ri-external-link-line qm-rel-top1"></i> Ouvrir
          </a>
        </footer>
      </div>
    </div>
  </div>
</div>
<div class="modal" id="qm-settings">
  <div class="modal-background"></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Réglages</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-settings"></button>
    </header>
    <div class="modal-card-body">
      <label class="label">Vous utilisez actuellement <span id="storagesize"></span> % du stockage disponible sur votre ordinateur.</label>
      <label class="label">Changement d'avis</label>
      <input type="radio" name="changevote" id="changeopinionyes" class="is-checkradio" value="yes" checked>
      <label for="changeopinionyes">Un participant <b>peut</b> changer son vote</label><br>
      <input type="radio" name="changevote" id="changeopinionno" class="is-checkradio" value="no">
      <label for="changeopinionno">Un participant <b>ne peut pas</b> changer son vote</label>
      <br><br>
      <label class="label">Arrêt du scan</label>
      <input type="radio" name="stopscan" id="stopscanyes" value="yes" class="is-checkradio is-info" checked>
      <label for="stopscanyes">Le scan par webcam <b>cesse</b> automatiquement 5 s. après le dernier vote.</label><br>
      <input type="radio" name="stopscan" id="stopscanno" class="is-checkradio is-info" value="no">
      <label for="stopscanno">Le scan par webcam doit être <b>arrêté manuellement</b>.</label>
      <br><br>
      <div class="field is-horizontal">
        <div class="is-normal is-flex">
          <label class="label">Temps d'affichage des questions par défaut</label>
        </div>
        <div class="field is-inline-block mx-2">
          <p class="control has-icons-left has-icons-right">
            <input type="number" id="defaultTime" class="input has-text-right" min="0" max="200" title="0 = illimité" value="15">
            <span class="icon is-left"><i class="ri-timer-line"></i></span>
            <span class="icon is-right">s.</span>
          </p>
        </div>
      </div>
      <label class="label">Message d'introduction du diaporama</label>
      <input type="text" class="input is-link" id="messageFisrtSlide" placeholder="Texte d'introduction">
      <label class="label">Couleurs des questions par défaut</label>
      <div class="field is-horizontal" id="defaultColors">
        <label for="defaultColor0" class="field-label">Réinitialiser</label>
        <button class="button" id="defaultColor0">Défaut</button>
        <label for="defaultColor1" class="field-label">A</label>
        <input type="color" id="defaultColor1" class="input is-link" value="#a8f9f9">
        <label for="defaultColor2" class="field-label">B</label>
        <input type="color" id="defaultColor2" class="input is-link" value="#f9b7d8">
        <label for="defaultColor3" class="field-label">C</label>
        <input type="color" id="defaultColor3" class="input is-link" value="#c5bcf8">
        <label for="defaultColor4" class="field-label">D</label>
        <input type="color" id="defaultColor4" class="input is-link" value="#f8f596">
      </div>
    </div>
  </div>
</div>
<div id="qm-openusage" class="is-hidden tab">
  <div class="columns" style="margin: 6em;">
    <div class="column is-one-quarter">
      <img src="images/QCMCam-logobig.png" alt="Logo QCMCam">
    </div>
    <div class="column">
      <p class="block">
        <b class="is-size-3">QCM<span style="color: #FF7214;">Cam</span></b> est une web application (elle fonctionne depuis un navigateur internet) autonome sous licence
        libre. Elle permet de créer des questionnaires à choix multiple, des questionnaires à réponse multiple,
        des VRAI/FAUX, auxquels répondent les élèves à l'aide de marqueur papier analysés par une caméra.
      </p>
      <p class="block">Les questionnaires peuvent comporter des images, des formules de mathématiques, du son, de la
        vidéo. Ce
        type d'activité ludique permet d'augmenter l'intérêt des élèves pour venir en classe et améliorer leur
        écoute.</p>
        <h2>
          <i class="ri-copyleft-fill qm-rel-top1"></i> Licence
        </h2>
        <p>
          QCMCam est distribué sous licence <span class="w3-tag">
            <a href="https://www.apache.org/licenses/LICENSE-2.0">apache 2.0</a>
          </span>.
        </p>
    </div>
  </div>
  <div class="columns" style="margin: 6em;">
    <div class="column">
      <h2 class="title">
        <i class="ri-spy-line qm-rel-top1"></i> L'auteur
      </h2>
      <p>
        Sébastien COGEZ est professeur de Mathématiques en collège dans les pyrénées orientales. Passionné
        d'informatique, il partage ses outils dans l'esprit libre et open source. Il développe essentiellement
        des outils web en javascript qui se veulent autonomes et ne nécessitant aucune installation.
        Il a quelques connaissances SQL et php qu'il a utilisées pour développer Mathenpoche,
        ancêtre de <a href="https://labomep.sesamath.net/">Labomep</a>.
      </p>
    </div>
    <div class="column is-one-quarter">
      <img src="images/undraw_teaching_re_g7e3.svg" alt="image open source" style="max-width: 100%;">
    </div>
  </div>
  <div class="columns" style="margin: 6em;">
    <div class="column is-one-quarter">
      <img src="images/undraw_open_source_-1-qxw.svg" alt="image open source" style="max-width: 100%;">
    </div>
    <div class="column container">
      <h2 class="title">
        <i class="ri-git-repository-line qm-rel-top1"></i> Sources
      </h2>
      <p class="block">
        <b>QCM<span style="color: #FF7214;">Cam</span></b> est une webapplication codée en typeScript exporté en Vanilla script 2016, utilisant les possibilité
        de CSS 3, HTML5 et les bases de données internes aux navigateurs : indexedDB.
        Son développement s’est fait avec l’éditeur Visual Studio Code, Node.js, et Inkscape pour la création d’éléments
        graphiques.
      </p>
      <p class="block">
        Le code source du logiciel est disponible sur la <a href="https://forge.apps.education.fr/sebastien.cogez">forge gitlab
          hébergée par l'Éducation Nationale</a> sur le compte de sebastien.cogez qui développe également
        MathsMentales. MathsMentales est une application opensource qui permet de travailler les automatismes en
        mathématiques à l'aide de diaporamas, de fiches d'exercices, de ceintures de calcul mental que l'on crée
        en ligne et d'autres déclinaisons.
      </p>
    </div>
  </div>
  <div class="content columns" style="margin: 6em;">
    <div class="column">
      <div class="">
        <div class="">
          <h2 class="title">
            <i class="ri-git-repository-line qm-rel-top1"></i> Bibliothèques open source
          </h2>
          <header class="">
            <h2>openCV.js</h2>
          </header>
          <div class="">
            <p>
              <a href="https://opencv.org/">openCV</a> signifie Open Source Computer Vision, il s'agit
              d'un outil de reconnaissance d'image qui est utilisé ici pour repérer les cartes de
              vote.
            </p>
          </div>
          <footer class="">
            <a href="https://opensource.org/licenses/BSD-3-Clause">
              <h4>3-clause BSD license</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Aruco.js</h2>
          </header>
          <div class="w3-container">
            <p>
              <a href="https://www.uco.es/investiga/grupos/ava/node/26">ArUco</a>
              est développé par l'université de Cordoba en Espagne. QCMCam utilice ce modèle pour ses
              cartes. Il dépend d'autres modules sous licence <span class="w3-tag">GNU</span>.
            </p>
          </div>
          <footer class="">
            <h4>
              <a href="https://www.freebsd.org/copyright/license/">licence BSD</a>
            </h4>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Download.js</h2>
          </header>
          <div class="">
            <p>
              <a href="http://danml.com/download.html">Download.js</a> est une fonction qui permet de
              provoquer un téléchargement en javascript. La licence est attribuée à dandavis, son
              développeur.
            </p>
          </div>
          <footer class="">
            <a href="http://creativecommons.org/licenses/by/4.0/">
              <h4>Creative Commons Attribution 4.0 International License</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Images</h2>
          </header>
          <div class="">
            <p>
              Les images de la page d'accueil sont tirées du site <a href="https://undraw.co">unDraw</a> qui propose
              des illustrations SVG gratuites et
              surtout open source. Il propose de nouvelles images régulièrement.
            </p>
            <p>
              Icônes animées d'attente
              <a href="https://www.flaticon.com/fr/icones-animees-gratuite/rapport" title="rapport icônes animées">Rapport icônes animées créées par Freepik - Flaticon</a>
              <a href="https://lordicon.com/">Icons by Lordicon.com</a>
            </p>
          </div>
          <footer class="">
            <a href="https://undraw.co/license">
              <h4>Licence Open Source personnelle</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Icones</h2>
          </header>
          <div class="">
            <p>
              Les icones utilisée sur le site viennent de <a href="https://remixicon.com">REMIX
                ICON</a> qui propose des icones gratuites et open source aux formats font et svg.
            </p>
          </div>
          <footer class="">
            <a href="https://github.com/Remix-Design/RemixIcon/blob/master/License">
              <h4>Licence Apache 2.0</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>CKEditor</h2>
          </header>
          <div class="">
            <p>
              L’éditeur inline <a href="https://ckeditor.com">CKEditor 5</a> a été compilé avec une
              <a href="https://github.com/isaul32/ckeditor5-math">bibliothèque
              permettant d’éditer des formules mathématiques</a> LaTeX affichée par Katex (<a href="https://github.com/isaul32/ckeditor5-math/blob/master/LICENSE">licence ISC</a>).
            </p>
          </div>
          <footer class="">
            <a href="https://ckeditor.com/legal/ckeditor-oss-license/">
              <h4>GNU GPL v2+</h4>
            </a>
          </footer>
        </div>
      </div>
      <div class="">
        <div class="">
          <header class="">
            <h2>Katex</h2>
          </header>
          <div class="">
            <p>
              Les formules sont affichée à l'aide de <a href="https://katex.org/">Katex</a>, une bibliothèque permettant d’afficher du LaTeX
              sur les pages web de manière simple et rapide. Katex est à l’origine un élément créé pour la Khan Academy.
            </p>
          </div>
          <footer class="">
            <a href="https://github.com/KaTeX/KaTeX/blob/main/LICENSE">
              <h4>MIT Licence</h4>
            </a>
          </footer>
        </div>
      </div>
    </div>
    <div class="column is-one-quarter">
      <img src="images/undraw_scientist_ft0o.svg" alt="image open source" style="max-width: 100%;">
    </div>
  </div>
</div>
<div id="qm-statistics" class="is-hidden tab">
  <h1 class="title is-2">Dernières sessions de QCM</h1>
  <div id="stats-container" class="grid is-col-min-12 is-gap-2"></div>
  <div id="scores-container"></div>
</div>
<div class="modal" id="qm-newuser">
  <div class="modal-background"></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Inscription à QCMCam</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-newuser"></button>
    </header>
    <div class="modal-card-body">
      <label class="is-small">Adresse mail</label>
      <div class="control has-icons-left has-icons-right">
        <input type="email" class="input" placeholder="mail ou identifiant">
        <span class="icon is-left">
          <i class="ri-mail-line"></i>
        </span>
        <span class="icon is-right">
          <i class="ri-check-fill"></i>
        </span>
      </div>
      <label class="is-small">Choisir votre mot de passe</label>
      <div class="control has-icons-left">
        <input type="password" class="input" placeholder="●●●●●●●●">
        <span class="icon is-left">
          <i class="ri-lock-line"></i>
        </span>
      </div>
      <div class="is-small mt-4 mb-4">
        <input type="checkbox" class="checkbox">
        J'ai lu les <a href="cgu.html">conditions d'utilisation de QCMCam</a> et les accepte sans
        restriction.
      </div>
      <button class="button">Valider</button>
    </div>
  </div>
</div>
<div class="modal" id="qm-connect">
  <div class="modal-background"></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Connexion à QCMCam</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-connect"></button>
    </header>
    <div class="modal-card-body">
      <label class="is-small">Identifiant</label>
      <div class="control has-icons-left has-icons-right">
        <input type="email" class="input" placeholder="mail ou identifiant">
        <span class="icon is-left">
          <i class="ri-mail-line"></i>
        </span>
        <span class="icon is-right">
          <i class="ri-check-fill"></i>
        </span>
      </div>
      <label class="is-small">Mot de passe</label>
      <div class="control has-icons-left">
        <input type="password" class="input" placeholder="●●●●●●●●">
        <span class="icon is-left">
          <i class="ri-lock-line"></i>
        </span>
      </div>
      <div class="has-text-centered mt-4">
        <button class="button is-white">
          <a href="forgotpassword.html">Mot de passe oublié ?</a>
        </button>
        <button class="button">Valider</button>
      </div>
    </div>
    <footer class="modal-card-foot">
      <div class="has-text-centered container">
        Pas de compte ?
        <button class="button ml-5 is-vcentered" id="newuserToCreate">Créer un compte</button>
      </div>
    </footer>
  </div>
</div>
<div class="modal" id="qm-import-groups">
  <div class="modal-background"></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Import de groupes</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-import-groups"></button>
    </header>
    <section class="modal-card-body">
      <label class="label">Fichier à importer</label>
      <div class="file is-centered">
        <label class="file-label">
          <input class="file-input" type="file" id="import-groups-file" name="resume" accept=".txt,.csv">
          <span class="file-cta">
            <span class="file-icon">
              <i class="ri-upload-2-line"></i>
            </span>
            <span class="file-label">
              Fichier…
            </span>
          </span>
          <span class="file-name">Fichier txt ou csv</span>
        </label>
      </div>
      <label class="label">Données copiées/collées</label>
      <textarea id="import-groups-text" class="input" placeholder="Coller ici les données" cols="50" rows="1"></textarea>
    </section>
    <section id="import-2nd" class="modal-card-body is-hidden">
      2de Étape de l'import
    </section>
    <footer class="modal-card-foot">
      <a href="forgotpassword.html">Importer des groupes ?</a>
    </footer>
  </div>
</div>
<div class="modal" id="qm-import-qcm">
  <div class="modal-background"></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Import de QCM</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-import-qcm"></button>
    </header>
    <section class="modal-card-body">
      <label class="label">Fichier à importer depuis l'ordinateur</label>
      <div class="file is-centered">
        <label class="file-label">
          <input class="file-input" type="file" id="import-qcm-file" name="resume" accept=".txt">
          <span class="file-cta">
            <span class="file-icon">
              <i class="ri-upload-2-line"></i>
            </span>
            <span class="file-label">
              Fichier…
            </span>
          </span>
          <span class="file-name">Fichier txt</span>
        </label>
      </div>
      <label class="label">Fichier en ligne</label>
      <input type="text" id="import-qcm-url" class="input" placeholder="Coller l'adresse internet du fichier">
      <label class="label">Contenu de fichier copié/collé</label>
      <input type="text" id="import-qcm-text" class="input" placeholder="Coller ici les données">
    </section>
    <footer class="modal-card-foot">
      <a href="blabla.html">Importer des qcm ?</a>
      <span class="has-text-danger"></span>
    </footer>
  </div>
</div>
<div class="modal" id="qm-gp-maker">
  <div class="modal-background"></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Créer des groupe</p>
      <button class="delete closebutton" aria-label="close" data-modal="gp-maker"></button>
    </header>
    <section class="modal-card-body">
      <div class="colums">
        <div class="column">
          <label class="label">Groupe A</label>
          <div id="gpA-container"></div>
        </div>
        <div class="column">
          <label class="label">Groupe B</label>
          <div id="gpB-container"></div>
        </div>
      </div>
    </section>
    <footer class="modal-card-foot">
      <button class="button is-success is-outlined mx-2" id="gp-maker-random">Aléatoire</button>
      <button class="button is-primary is-outlined mx-2" id="gp-maker-collrall">Appel</button>
      <button class="button is-danger is-outlined mx-2" id="gp-maker-cancel">Annuler</button>
      <button class="button is-link mx-2" id="gp-maker-confirm">Valider</button>
    </footer>
  </div>
</div>
<div id="QCMCamShow" class="is-hidden">
  <header class="closeShowButton"><button class="delete closebutton" aria-label="close" id="close-show"></button>
  </header>
  <div id="participant-container0" class="box">
    <button class="button" id="btn-showNames0" title="Montrer/cacher les noms"><i class="ri-list-ordered-2"></i></button>
    <button class="button" id="btn-showGoodAnswers0" title="Montrer qui a juste"><i class="ri-check-line"></i></button>
    <button class="button" id="btn-showUserAnswers0" title="Montrer les réponses"><i class="ri-mail-open-line"></i></button>
    <button class="button" id="btn-selectOneUser0" title="Sélectionner un participant qui a répondu"><i class="ri-user-search-line"></i></button>
    <button class="button" id="btn-selectUserHasGood0" title="Sélectionner un participant qui a juste"><i class="ri-user-follow-line"></i></button>
    <button class="button" id="btn-selectUserHasBad0" title="Sélectionner un participant qui a faux"><i class="ri-user-unfollow-line"></i></button>
    <div id="participant-list0"></div>
  </div>
  <article id="commands-container" class="box has-text-centered">
    <span id="qcm-commands">
    <button class="button" id="btn-slide-hide" title="Cacher la question"><i class="ri-prohibited-2-line"></i></button> <button class="has-text-weight-bold button qcm-numero" id="qcm-numero"> 1 / 5 </button> <button class="button"
    id="btn-slide-next"><i class="ri-skip-right-line"></i></button> <button class="button" id="btn-slide-goodAnswer"><i class="ri-question-mark"></i></button>
    <button class="button" id="btn-slide-stats"><i class="ri-bar-chart-2-line"></i></button>
      <button class="button" id="btn-slide-stop"><i class="ri-stop-large-line"></i></button></span>
  </article>
  <article id="camera-container" class="box">
    <img title="logo QCMCam" src="images/QCMCam-logo.png" alt="logo qcmcam" class="is-pulled-left">
    <canvas id="cameraCopy"></canvas>
  </article>
  <div id="qcm-commands0"><button class="button" id="btn-slide-hide0" title="Cacher la question"><i class="ri-prohibited-2-line"></i></button> <button class="has-text-weight-bold button" id="qcm-numero0"> 1 / 5 </button> <button class="button"
    id="btn-slide-next0"><i class="ri-skip-right-line"></i></button> <button class="button" id="btn-slide-goodAnswer0"><i class="ri-question-mark"></i></button>
    <button class="button" id="btn-slide-stats0"><i class="ri-bar-chart-2-line"></i></button>
    <button class="button" id="btn-slide-stop0"><i class="ri-stop-large-line"></i></button></div>
  <div id="qcm-container0" class="box qcm-container">
  </div>
  <div id="qcm-commands1"><button class="button" id="btn-slide-hide1" title="Cacher la question"><i class="ri-prohibited-2-line"></i></button> <button class="has-text-weight-bold button qcm-numero" id="qcm-numero1"> 1 / 5 </button> <button class="button"
    id="btn-slide-next1"><i class="ri-skip-right-line"></i></button> <button class="button" id="btn-slide-goodAnswer1"><i class="ri-question-mark"></i></button>
    <button class="button" id="btn-slide-stats"><i class="ri-bar-chart-2-line"></i></button>
    <button class="button" id="btn-slide-stop1"><i class="ri-stop-large-line"></i></button></div>
  <div id="qcm-container" class="box qcm-container">
  </div>
  <div id="participant-container" class="box">
    <button class="button" id="btn-showNames" title="Montrer/cacher les noms"><i class="ri-list-ordered-2"></i></button>
    <button class="button" id="btn-showGoodAnswers" title="Montrer qui a juste"><i class="ri-check-line"></i></button>
    <button class="button" id="btn-showUserAnswers" title="Montrer les réponses données"><i class="ri-mail-open-line"></i></button>
    <button class="button" id="btn-selectOneUser" title="Sélectionner un participant qui a répondu"><i class="ri-user-search-line"></i></button>
    <button class="button" id="btn-selectUserHasGood" title="Sélectionner un participant qui a juste"><i class="ri-user-follow-line"></i></button>
    <button class="button" id="btn-selectUserHasBad" title="Sélectionner un participant qui a faux"><i class="ri-user-unfollow-line"></i></button>
    <div id="participant-list"></div>
  </div>
</div>
<div id="qm-diaporama-settings" class="is-hidden tab mx-6">
  <h1 class="title is-2 has-text-centered">Paramètres du diaporama</h1>
  <div class="block">
    <div class="columns">
      <div class="column">
        <b>Mode</b>
      </div>
      <div class="column">
        <input type="radio" class="is-checkradio is-success" value="normal" name="qcm-mode-choice"
          id="qcm-mode-choice0" checked="checked">
          <label for="qcm-mode-choice0">Normal</label>
          <p class="help">1 groupe pour 1 QCM</p>
      </div>
      <div class="column">
        <input type="radio" class="is-checkradio is-success" value="double" name="qcm-mode-choice"
          id="qcm-mode-choice1">
          <label for="qcm-mode-choice1">Double QCM</label>
          <p class="help">2 QCM pour 2 (sous-)groupes</p>
      </div>
      <div class="column">
        <input type="radio" class="is-checkradio is-success" value="duel" name="qcm-mode-choice"
          id="qcm-mode-choice2">
        <label for="qcm-mode-choice2">Duel de QCM</label>
        <p class="help">2 (sous-)groupes avec le même QCM</p>
      </div>
    </div>
  </div>
  <div class="block">
    <div class="columns">
      <div class="column has-text-centered">
        <b>Groupe</b><br>Deux possible<br>
        <select name="group-choice" class="select is-primary is-multiple" id="select-group-choice" size="5"
          style="width: 50%; overflow: hidden;" multiple="multiple">
        </select><br>
        <button class="button" id="btn-gp-maker">Sous-groupes</button>
      </div>
      <div class="column has-text-centered has-background-light">
        <b>QCM</b><br>
        Multisélection possible<br>
        <select name="qcm-choice" class="select is-info is-multiple" id="select-qcm-choice" size="5"
          style="width: 95%;" multiple="multiple">
        </select>
      </div>
      <div class="column has-text-centered is-hidden" id="qcm-choice2">
        <b>QCM 2</b><br>
        Multisélection possible<br>
        <select name="qcm-choice0" class="select is-info is-multiple" id="select-qcm-choice0" size="5"
          style="width: 95%;" multiple="multiple">
        </select>
      </div>
    </div>
  </div>
  <div class="block">
    <div class="columns">
      <div class="column">
        <b>Commencer</b>
        <div class="field">
          &nbsp;<input type="radio" class="is-checkradio is-info" value="slider" name="qcm-start"
            id="qcm-start-choice0" checked="checked">
          <label for="qcm-start-choice0">au démarrage</label><br>
          <input type="radio" class="is-checkradio is-info" value="hidden" name="qcm-start" id="qcm-start-choice1">
          <label for="qcm-start-choice1">diapo caché</label><br>
          <input type="radio" class="is-checkradio is-info" name="qcm-start" id="qcm-start-choice2" value="appel">
          <label for="qcm-start-choice2">par l'appel</label>
        </div>
      </div>
      <div class="column has-background-light">
        <b>Paramètres QCM</b>
        <div class="field">
          <p>Questions</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" value="0" name="qcm-slides"
            id="qcm-slides-choice0" checked="checked">
          <label for="qcm-slides-choice0">Toutes <span id="qcm-nb-slides">(0)</span></label><br>
          <input type="radio" class="is-checkradio is-info" value="extract" name="qcm-slides"
            id="qcm-slides-choice1">
          <label for="qcm-slides-choice1">un extrait de</label>
          <input type="number" name="qcm-slides-number" id="qcm-slides-number" size="4" min="1" max="20" value="3">
          questions
        </div>
        <div class="field">
          <p>Ordre des questions</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-questions" id="qcm-order-questions-choice0" checked="checked" value="ordered"><label for="qcm-order-questions-choice0">tel quel</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-questions" id="qcm-order-questions-choice1" value="random"><label for="qcm-order-questions-choice1" title="si autorisé">aléatoire</label>
        </div>
        <div class="field">
          <p>Ordre des réponses</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-answers" id="qcm-order-answers-choice0" checked="checked" value="ordered"><label for="qcm-order-answers-choice0">tel quel</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-answers" id="qcm-order-answers-choice1" value="random"><label for="qcm-order-answers-choice1" title="si autorisé">aléatoire (si autorisé)</label>
        </div>
      </div>
      <div class="column is-hidden" id="qcm-questions-choice2">
        <b>Paramètres QCM 2</b>
        <div class="field">
          <p>Questions</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" value="0" name="qcm-slides0"
            id="qcm-slides-choice00" checked="checked">
          <label for="qcm-slides-choice00">Toutes <span id="qcm-nb-slides0">(0)</span></label><br>
          <input type="radio" class="is-checkradio is-info" value="extract" name="qcm-slides0"
            id="qcm-slides-choice10">
          <label for="qcm-slides-choice10">un extrait de</label>
          <input type="number" name="qcm-slides-number0" id="qcm-slides-number0" size="4" min="1" max="20" value="3">
          questions
        </div>
        <div class="field">
          <p>Ordre des questions</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-questions0"
            id="qcm-order-questions-choice00" checked="checked" value="ordered"><label for="qcm-order-questions-choice00">tel quel</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-questions0"
            id="qcm-order-questions-choice01" value="random"><label for="qcm-order-questions-choice01" title="si autorisé">aleatoire</label>
        </div>
        <div class="field">
          <p>Ordre des réponses</p>
          &nbsp;<input type="radio" class="is-checkradio is-info" name="qcm-order-answers0"
            id="qcm-order-answers-choice00" checked="checked" value="ordered"><label for="qcm-order-answers-choice00">tel quel</label>
          <input type="radio" class="is-checkradio is-info" name="qcm-order-answers0"
            id="qcm-order-answers-choice01" value="random"><label for="qcm-order-answers-choice01" title="si autorisé">aleatoire</label>
        </div>
      </div>
    </div>
  </div>
  <div class="block">
    <div class="columns">
      <div class="column">
        <b>Caméra</b>
        <div class="field">
          &nbsp;<input type="radio" class="is-checkradio" value="local" name="camera-mode-choice"
            id="camera-mode-choice0" checked="checked">
          <label for="camera-mode-choice0">Branchée à l'ordinateur</label><br>
          <input type="radio" class="is-checkradio" value="deported" name="camera-mode-choice"
            id="camera-mode-choice1">
          <label for="camera-mode-choice1">Déportée (smartphone...)</label>
        </div>
      </div>
      <div class="column">
        <div>
          Camera : <select id="selectCameraChoice"></select> <button id="btn-refresh-camera" title="Rafraichir la liste des caméras"><i class="ri-refresh-line"></i></button>
        </div>
        <video autoplay muted playsinline id="videotest" class="is-hidden" style="width:150px;margin: 1em 0 0 3em;"></video>
      </div>
    </div>
  </div>
  <footer class="modal-card-foot is-justify-content-center">
    <button class="button is-light is-large" id="btn-start-qcm">
      <img src="images/play-circle-line.svg" alt="Play button">
    </button>
  </footer>
</div>
<div class="modal" id="qm-callroll">
  <div class="modal-background"></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Appel</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-callroll"></button>
    </header>
    <section class="modal-card-body">
      <label class="is-small">Présents</label>
      <div id="presents-container"></div>
      <label class="is-small">Absents</label>
      <div id="absents-container"></div>
    </section>
    <footer class="modal-card-foot is-justify-content-center">
      <button class="button is-light is-large" id="btn-start-qcm-after-callroll">
        <img src="images/play-circle-line.svg" alt="Play button">
      </button>
    </footer>
  </div>
</div>
<div class="modal" id="waitAction">
  <div class="modal-background"></div>
  <div class="modal-content">
    <p class="image">
      <img src="images/ezgif-5-5ff9bd6048.png">
    </p>
  </div>
  <button class="modal-close is-large" aria-label="close"></button>
</div>
{/if}
