<script lang="ts">
  import { showModal } from '../../lib/ts/services/modal'
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  import HeaderItem from './HeaderItem.svelte'
  import ModalConnect from './ModalConnect.svelte'
  import ModalSettings from './ModalSettings.svelte'
  import { config } from '../../lib/ts/services/store'
  import { saveSettings } from '../../lib/ts/services/settings'

  // [fork Primaria] modo oscuro de toda la web
  $: document.documentElement.classList.toggle('fork-dark', $config.forkDark)
  function toggleDark (): void {
    $config.forkDark = !$config.forkDark
    saveSettings()
  }

</script>

{#key $currentLocale}
<header class="flex justify-between noprint">
  <div class="flex flex-row">
    <HeaderItem view="home" id="btn-start">
      <img
        title={t('header.nav.home')}
        src="images/QCMCam-logo.png"
        alt="logo qcmcam"
        class="h-8"
      />
    </HeaderItem>
    <HeaderItem view="qcm">
      <i class="ri-article-line"></i>
      {t('header.nav.qcms')}
    </HeaderItem>
    <HeaderItem view="group">
      <i class="ri-group-line"></i>
      {t('header.nav.groups')}
    </HeaderItem>
    <HeaderItem view="stats">
      <i class="ri-file-chart-line"></i>
      {t('header.nav.stats')}
    </HeaderItem>
    <HeaderItem view="show">
      <i class="ri-play-line"></i>
      {t('header.nav.start')}
    </HeaderItem>
    <HeaderItem view="marker">
      {t('header.nav.markers')}
    </HeaderItem>
    <HeaderItem view="library">
      <i class="ri-cloud-line"></i>
      {t('header.nav.library')}
    </HeaderItem>
    <!-- Page à part (bundle séparé, cf. vite.config.ts), donc un <a> et non un
         HeaderItem : ce n'est pas une vue ?view= de l'appli enseignant. -->
    <a
      class="flex flex-grow items-center shrink-0 px-4 h-10 transition-colors duration-300 hover:bg-gray-100"
      href="anonyme.html"
      title={t('header.nav.anonyme')}
      aria-label={t('header.nav.anonyme')}
    >
      <i class="ri-spy-line"></i>
    </a>
    <button class="fork-dark-toggle" title={t('fork.dark.toggle')} aria-label={t('fork.dark.toggle')} aria-pressed={$config.forkDark} on:click={toggleDark}>
      <i class={$config.forkDark ? 'ri-sun-line' : 'ri-moon-line'}></i>
    </button>
    <HeaderItem view="home" title={t('header.nav.settings')} callback={() => showModal('qm-settings')}>
      <i class="ri-settings-3-line"></i>
    </HeaderItem>
    <a
      class="flex flex-grow items-center shrink-0 px-4 h-10 transition-colors duration-300 hover:bg-gray-100"
      href={$currentLocale === 'fr' ? 'docs/guide/index.html' : `docs/guide-${$currentLocale}/index.html`}
    >
      <i class="ri-book-2-line"></i>
      &nbsp;{t('header.nav.doc')}
    </a>
    <HeaderItem view="about">
      <i class="ri-group-line"></i>
      &nbsp;{t('header.nav.about')}
    </HeaderItem>
  </div>
</header>
{/key}
<ModalSettings />
<ModalConnect />

<style>
  @media print {
    .noprint,
    .noprint * {
        display: none !important;
        padding:0;
        margin:0;
    }
    :global(html,body) {
        padding:0;
        margin:0
    }
  }
</style>
