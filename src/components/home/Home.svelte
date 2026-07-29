<script lang="ts">
  import { t, currentLocale } from '../../lib/ts/services/i18n'
</script>

{#key $currentLocale}
<div class="tab">
  <div class="columns" style="margin: 6em;">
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
  <div class="columns" style="margin: 6em;">
    <div class="column">
      <h2 class="title">{t('home.create.title')}</h2>
      <p>{t('home.create.text')}</p>
    </div>
    <div class="column  is-one-third">
      <img src="images/undraw_content_creator_re_pt5b.svg" alt={t('home.create.title')}
        style="height:100%;max-height:200px;">
    </div>
  </div>
  <div class="columns" style="margin: 6em;">
    <div class="column is-one-third">
      <img src="images/undraw_team_re_0bfe.svg" alt={t('home.groups.title')} style="height:100%;max-height:200px;">
    </div>
    <div class="column">
      <h2 class="title">{t('home.groups.title')}</h2>
      <p>{t('home.groups.text')}</p>
    </div>
  </div>

  <div class="columns" style="margin: 6em;">
    <div class="column">
      <h2 class="title">{t('home.stats.title')}</h2>
      <p>{t('home.stats.text')}</p>
    </div>
    <div class="column is-one-third">
      <img src="images/undraw_performance_overview_re_mqrq.svg" alt="logo QCMCam" class="w3-image"
        style="height:100%;max-height:200px;">
    </div>
  </div>
</div>
{/key}
