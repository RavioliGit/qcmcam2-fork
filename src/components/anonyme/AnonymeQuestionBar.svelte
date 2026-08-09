<script lang="ts">
  // Barre de commande du bas : numéro de question courant puis les quatre
  // boutons de la séance, dans l'ordre où on s'en sert — question précédente,
  // démarrer/arrêter le scan, statistiques, question suivante. Tous de même
  // taille (is-medium, largeurs égales) : ils se touchent au doigt sur un
  // écran tactile de vidéoprojecteur, et démarrer/arrêter — le plus utilisé —
  // était auparavant isolé sous l'image de la caméra.
  //
  // Le sens du dernier bouton dépend du réglage « nombre de questions » :
  //   0    -> « nouvelle question » : oublie les résultats et relance le scan ;
  //   > 0  -> « question suivante » : garde les résultats précédents en mémoire.
  // Il reste actif au-delà du nombre de questions annoncé (rien n'empêche d'en
  // poser une de plus).
  import { t, currentLocale } from '../../lib/ts/services/i18n'

  export let questionIndex: number
  export let questionCount: number
  export let statsVisible: boolean
  export let scanning: boolean
  /** false : aucune caméra prête (ni locale ni téléphone appairé) */
  export let canScan: boolean
  export let onPrev: () => void
  export let onNext: () => void
  export let onToggleStats: () => void
  export let onToggleScan: () => void

  $: isReset = questionCount === 0
  $: canGoBack = !isReset && questionIndex > 0
</script>

{#key $currentLocale}
<nav class="anon-questionbar">
  <span class="anon-question-label">
    {t('anonyme.question.label', { n: questionIndex + 1 })}{#if questionCount > 0}&nbsp;/&nbsp;{questionCount}{/if}
  </span>

  <button
    class="button is-medium anon-cmd"
    disabled={!canGoBack}
    on:click={onPrev}
    title={t('anonyme.btn.prev')}
  >
    <i class="ri-arrow-left-line qm-rel-top1"></i>&nbsp;{t('anonyme.btn.prev')}
  </button>

  <button
    class="button is-medium anon-cmd"
    class:is-toggled-on={scanning}
    disabled={!canScan}
    on:click={onToggleScan}
    title={scanning ? t('anonyme.btn.stop') : t('anonyme.btn.start')}
  >
    <i class={scanning ? 'ri-stop-circle-line qm-rel-top1' : 'ri-play-circle-line qm-rel-top1'}></i>
    &nbsp;{scanning ? t('anonyme.btn.stop') : t('anonyme.btn.start')}
  </button>

  <button
    class="button is-medium anon-cmd"
    class:is-toggled-on={statsVisible}
    on:click={onToggleStats}
    title={t('anonyme.btn.stats')}
  >
    <i class="ri-bar-chart-2-line qm-rel-top1"></i>&nbsp;{t('anonyme.btn.stats')}
  </button>

  <button
    class="button is-medium anon-cmd"
    on:click={onNext}
    title={isReset ? t('anonyme.btn.reset') : t('anonyme.btn.next')}
  >
    <i class={isReset ? 'ri-refresh-line qm-rel-top1' : 'ri-skip-right-line qm-rel-top1'}></i>
    &nbsp;{isReset ? t('anonyme.btn.reset') : t('anonyme.btn.next')}
  </button>
</nav>
{/key}

<style>
  .anon-questionbar {
    display: flex;
    align-items: center;
    gap: 0.6em;
    padding: 0.5em 0.75em;
    background: white;
    border-top: 1px solid #e2e6e8;
  }
  .anon-question-label {
    font-weight: bold;
    color: #1a5c66;
  }
  /* Largeurs égales quel que soit le libellé (« Statistiques » est bien plus
     court que « Question précédente ») : flex-basis 0 pour que le contenu
     n'entre pas dans le calcul. */
  .anon-cmd {
    flex: 1 1 0;
  }
</style>
