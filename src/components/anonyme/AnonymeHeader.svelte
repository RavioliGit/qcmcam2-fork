<script lang="ts">
  // Entête du sondage anonyme : logo, titre, lien vers les cartes-réponses,
  // sélecteur de langue. Volontairement
  // pas le <Header /> de l'appli enseignant, qui porte toute la navigation
  // (?view=...) dont cette page n'a rien à faire.
  import { t, currentLocale, LOCALES, type Locale } from '../../lib/ts/services/i18n'

  export let onLocaleChange: (locale: Locale) => void

  function handleChange (event: Event): void {
    const target = event.target
    if (!(target instanceof HTMLSelectElement)) return
    const locale = LOCALES.find((l) => l.code === target.value)
    if (locale === undefined) return
    onLocaleChange(locale.code)
  }
</script>

{#key $currentLocale}
<header class="anon-header">
  <img src="images/QCMCam-logo.png" alt="QCMCam" height="34">
  <h1 class="anon-header-title">{t('anonyme.title')}</h1>
  <!-- Lien relatif et non l'URL absolue de q2.qcmcam.net : cette page tourne
       aussi en développement et sur un autre déploiement. « ./?view=marker » et
       non « ?view=marker », qui garderait le chemin de la page courante
       (/anonyme.html?view=marker) au lieu de viser l'appli enseignant. Nouvel
       onglet pour ne pas quitter un sondage en cours (résultats volatils). -->
  <a class="anon-header-cards" href="./?view=marker" target="_blank" rel="noopener">
    <i class="ri-external-link-line qm-rel-top1"></i>&nbsp;{t('anonyme.cards')}
  </a>
  <div class="select is-small">
    <select value={$currentLocale} on:change={handleChange} aria-label={t('anonyme.language.label')}>
      {#each LOCALES as locale (locale.code)}
        <option value={locale.code}>{locale.name}</option>
      {/each}
    </select>
  </div>
</header>
{/key}

<style>
  .anon-header {
    display: flex;
    align-items: center;
    gap: 0.75em;
    padding: 0.5em 0.75em;
    background: white;
    border-bottom: 1px solid #e2e6e8;
  }
  .anon-header-title {
    flex: 1;
    font-size: 1.25em;
    font-weight: bold;
    color: #1a5c66;
  }
  .anon-header-cards {
    font-size: 0.9em;
    color: #1a5c66;
    text-decoration: underline;
  }
</style>
