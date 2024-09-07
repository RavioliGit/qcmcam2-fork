<script lang="ts">
  import { onMount, tick } from 'svelte'

  onMount(async () => {
    await tick()
    await import('../../lib/ts/generator')
  })

</script>

<svelte:head>
  <title>Générateur de cartes Aruko 4 bits</title>
</svelte:head>

<div class="noprint">
      <div class="w3-dropdown-hover w3-left">
        <button class="w3-button">
          <i class="ri-earth-line"></i> Langue
        </button>
        <div class="w3-dropdown-content w3-bar-block w3-card-4">
          <a href="#" class="w3-bar-item w3-button">
            <img src="images/flags/flag-fr.png" alt="Drapeau français"> Français
          </a>
          <a href="#" class="w3-bar-item w3-button">
            <img src="images/flags/flag-en.png" alt="English flag"> English
          </a>
          <a href="#" class="w3-bar-item w3-button">
            <img src="images/flags/flag-de.png" alt="Deutsche Flagge"> Deutsch
          </a>
          <a href="#" class="w3-bar-item w3-button">
            <img src="images/flags/flag-it.png" alt="Bandiera italiana"> Italiano
          </a>
          <a href="#" class="w3-bar-item w3-button">
            <img src="images/flags/flag-es.png" alt="Bandera española"> Español
          </a>
        </div>
      </div>
      <a href="../index.html">
        <img src="../css/img/QCMCam-logo.png" alt="logo QCMCam">
      </a>
      <h1 style="font-size:1.3em; text-align:center;" class="noprint">Générateur de cartes Aruco</h1>
      <br>
      <div class="btn-switch">
        <input type="radio" value="yes" id="wnyes" name="withname"
          class="btn-switch__radio btn-switch__radio_yes" checked>
        <input type="radio" checked value="no" id="wnno" name="withname"
          class="btn-switch__radio btn-switch__radio_no">
        <label for="wnyes" class="btn-switch__label btn-switch__label_yes">
          <span class="btn-switch__txt">
            <i class="ri-user-unfollow-line qm-rel-top1"></i> Cartes anonymes
          </span>
        </label>
        <label for="wnno" class="btn-switch__label btn-switch__label_no">
          <span class="btn-switch__txt">
            <i class="qm-rel-top1 ri-user-follow-line"></i> Cartes nominatives
          </span>
        </label>
      </div>
      <div class="btn-switch">
        <input type="radio" value="yes" id="myes" name="markers" class="btn-switch__radio btn-switch__radio_yes" checked>
        <input type="radio" checked value="no" id="mno" name="markers"
          class="btn-switch__radio btn-switch__radio_no">
        <label for="myes" class="btn-switch__label btn-switch__label_yes">
          <span class="btn-switch__txt">
            <i class="qm-rel-top1 ri-bill-line"></i> Carte unique &nbsp; &nbsp; &nbsp;
          </span>
        </label>
        <label for="mno" class="btn-switch__label btn-switch__label_no">
          <span class="btn-switch__txt">
            <i class="qm-rel-top1 ri-file-copy-2-line"></i> Plusieurs cartes
          </span>
        </label>
      </div>
      <br>
      <div class="btn-switch">
        <input type="radio" value="one" id="mppyes" name="markersperpage" class="btn-switch__radio btn-switch__radio_yes" checked>
        <input type="radio" checked value="two" id="mppno" name="markersperpage"
          class="btn-switch__radio btn-switch__radio_no">
        <label for="mppyes" class="btn-switch__label btn-switch__label_yes">
          <span class="btn-switch__txt">
            <i class="qm-rel-top1 ri-file-line"></i> Une carte par page &nbsp; &nbsp; &nbsp;
          </span>
        </label>
        <label for="mppno" class="btn-switch__label btn-switch__label_no">
          <span class="btn-switch__txt">
            <i class="qm-rel-top1 ri-file-fill"></i> Deux cartes par page
          </span>
        </label>
      </div>
      <div class="w3-border w3-round-xxlarge l200">
        Couleur des lettres : <input type="color" class="noborder" defaultValue="#E0E0E0" id="colorsetter">
      </div>
      <div id="generateOne" class="w3-border w3-round-xxlarge l200">
        Générer carte n° : <input type="number" min="1" max="120" step="1" name="valeur" id="mid" style="width:3.5em;" value="1">
      </div>
      <div id="generateMulti" class="w3-border w3-round-xxlarge l300 hidden">
        Générer de la carte n° <input type="number" min="1" max="120" step="1" name="valeur" id="minid" style="width:3.5em;" value="1">
        à la carte <input type="number" min="2" max="120"
          step="1" name="valeurmax" id="maxid" style="width:3.5em;" value="2">
      </div>
      <div id="importGroupList" class="w3-border w3-round-xxlarge l300 hidden">
        Importer une classe : <input type="file" id="file" accept="text/plain, .csv" title="Charger les élèves depuis son ordinateur" class="inputfile">
        <select id="classes" class="hidden">
          <option value="0" title="Importer d'abord des classes pour pouvoir générer des fichiers nomminatifs">
            Importer un fichier</option>
        </select>
      </div>

      <div id="log"></div>
    </div>
    <div id="markercanvas" style="display: none;"></div>
    <div id="png-container" title="Clic droit copier pour coller dans un document."></div>
