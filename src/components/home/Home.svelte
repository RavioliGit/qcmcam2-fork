<script lang="ts">
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  import { goToView } from '../../lib/ts/services/navigation'
</script>

{#key $currentLocale}
<div class="tab home-root">
  <!-- Brigit, mascotte de la Forge des communs numériques éducatifs : renvoi vers
       le dépôt du code source. Positionnée en absolu pour occuper le coin
       supérieur droit sans s'insérer dans le flux des colonnes ci-dessous. -->
  <a
    class="forge-badge"
    href="https://forge.apps.education.fr/qcmcam/qcmcam2"
    target="_blank"
    rel="noopener noreferrer"
    title={t('home.forge.title')}
  >
    <img src="images/brigit.png" alt={t('home.forge.title')}>
  </a>

  <div class="columns" style="margin: 3em 6em;">
    <div class="column is-one-third">
      <img src="images/QCMCam-logobig.png" alt="logo QCMCam">
    </div>
    <div class="column">
      <h2 class="title">{t('home.hero.title')}</h2>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p>{@html t('home.hero.text')}</p>
      <a class="button mt-4" id="btn-about" href={$currentLocale === 'fr' ? 'docs/guide/index.html' : `docs/guide-${$currentLocale}/index.html`}>{t('home.hero.cta')}</a>
    </div>
  </div>
  <div class="columns" style="margin: 3em 6em;">
    <div class="column">
      <h2 class="title">{t('home.create.title')}</h2>
      <p>{t('home.create.text')}</p>
    </div>
    <div class="column  is-one-third">
      <img src="images/undraw_content_creator_re_pt5b.svg" alt={t('home.create.title')}
        style="height:100%;max-height:200px;">
    </div>
  </div>
  <div class="columns" style="margin: 3em 6em;">
    <div class="column is-one-third">
      <img src="images/undraw_team_re_0bfe.svg" alt={t('home.groups.title')} style="height:100%;max-height:200px;">
    </div>
    <div class="column">
      <h2 class="title">{t('home.groups.title')}</h2>
      <p>{t('home.groups.text')}</p>
    </div>
  </div>

  <div class="columns" style="margin: 3em 6em;">
    <div class="column">
      <h2 class="title">{t('home.stats.title')}</h2>
      <p>{t('home.stats.text')}</p>
    </div>
    <div class="column is-one-third">
      <img src="images/undraw_performance_overview_re_mqrq.svg" alt="logo QCMCam" class="w3-image"
        style="height:100%;max-height:200px;">
    </div>
  </div>

  <!-- Pied de page : les mentions légales doivent rester accessibles depuis
       l'accueil (article 6-III de la LCEN), la barre de navigation étant déjà
       pleine. -->
  <footer class="has-text-centered" style="margin: 0 6em 3em;">
    <a href="?view=legal" on:click={(e) => goToView(e, 'legal')}>{t('header.nav.legal')}</a>
  </footer>
</div>
{/key}

<style>
  .home-root {
    position: relative;
  }

  .forge-badge {
    position: absolute;
    top: 1.5rem;
    right: 1.5rem;
    z-index: 1;
    display: block;
    width: 72px;
    height: 72px;
    border-radius: 50%;
    overflow: hidden;
    /* L'image d'origine est carrée et opaque : l'anneau blanc détache le disque
       du fond de la page. */
    box-shadow: 0 0 0 3px #fff, 0 2px 10px rgba(22, 24, 29, 0.25);
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .forge-badge:hover,
  .forge-badge:focus {
    transform: scale(1.06);
    box-shadow: 0 0 0 3px #fff, 0 4px 14px rgba(22, 24, 29, 0.35);
  }

  .forge-badge img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  /* Sous cette largeur, le badge empiéterait sur le logo de l'en-tête d'accueil. */
  @media (max-width: 768px) {
    .forge-badge {
      width: 52px;
      height: 52px;
      top: 0.75rem;
      right: 0.75rem;
    }
  }
</style>
