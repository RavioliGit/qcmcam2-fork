<script lang="ts">
  // Barre de boutons du bas. Les icônes se suffisent à elles-mêmes ; les
  // libellés traduits n'alimentent que title/aria-label.
  import { t, currentLocale } from '../../../lib/ts/services/i18n'

  /** true : mode connecté (les boutons télécommandent l'ordinateur) */
  export let connected: boolean
  /** true : bouton « nouvelle question » plutôt que « question suivante » */
  export let isReset: boolean
  export let onStats: () => void
  export let onNext: () => void
  export let onBack: (() => void) | undefined = undefined
  /**
   * Retour sur la question précédente pour en revoir les statistiques. undefined
   * quand il n'y a rien à revoir (mode connecté, réglage « 0 question », ou
   * première question de la session) : le bouton n'est alors pas rendu du tout
   * plutôt que grisé, les autres gagnent la place sur un écran de téléphone.
   */
  export let onPrev: (() => void) | undefined = undefined
</script>

{#key $currentLocale}
<div class="anon-scan-controls">
  {#if onBack !== undefined}
    <button class="anon-scan-btn" on:click={onBack} title={t('anonyme.scan.btn.back')} aria-label={t('anonyme.scan.btn.back')}>
      <i class="ri-arrow-go-back-line"></i>
    </button>
  {/if}
  {#if onPrev !== undefined}
    <button class="anon-scan-btn" on:click={onPrev} title={t('anonyme.btn.prev')} aria-label={t('anonyme.btn.prev')}>
      <i class="ri-arrow-left-line"></i>
    </button>
  {/if}
  {#if connected}
    <button class="anon-scan-btn" on:click={onStats} title={t('anonyme.scan.btn.stats')} aria-label={t('anonyme.scan.btn.stats')}>
      <i class="ri-bar-chart-2-line"></i>
    </button>
  {/if}
  <button
    class="anon-scan-btn"
    on:click={onNext}
    title={isReset ? t('anonyme.scan.btn.newQuestion') : t('anonyme.scan.btn.next')}
    aria-label={isReset ? t('anonyme.scan.btn.newQuestion') : t('anonyme.scan.btn.next')}
  >
    <i class={isReset ? 'ri-refresh-line' : 'ri-skip-right-line'}></i>
  </button>
</div>
{/key}

<style>
  .anon-scan-controls {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    gap: 0.5em;
    padding: 0.75em;
    padding-bottom: calc(0.75em + env(safe-area-inset-bottom));
    background: rgba(0, 0, 0, 0.55);
  }
  .anon-scan-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0.7em 0.25em;
    border: none;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.15);
    color: white;
  }
  .anon-scan-btn i {
    font-size: 1.8em;
  }
  .anon-scan-btn:active {
    background: rgba(255, 255, 255, 0.3);
  }
</style>
