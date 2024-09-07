<script lang="ts">
  import ModalConnect from './ModalConnect.svelte'
  import ModalNewUser from './ModalNewUser.svelte'
  import ModalSettings from './ModalSettings.svelte'

</script>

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
<ModalSettings />
<ModalNewUser />
<ModalConnect />
