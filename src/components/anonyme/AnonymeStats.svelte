<script lang="ts">
  // Zone 3 : histogramme vertical des réponses A/B/C/D, hauteurs
  // proportionnelles aux effectifs. Rendu déclaratif (pas de DOM fabriqué à la
  // main comme appendStatBar() dans Show.svelte) et hauteurs/couleurs passées
  // en style= : aucune classe n'est construite dynamiquement, ce qui est la
  // condition de validité de l'élagage PurgeCSS (cf. CLAUDE.md).
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  import { LETTERS, type LetterCounts } from '../../lib/ts/services/anonymeResults'
  import { CONFIG_DEFAULT_COLORS } from '../../lib/ts/models/config'

  export let counts: LetterCounts
  export let visible: boolean

  $: total = LETTERS.reduce((sum, letter) => sum + counts[letter], 0)
  // Plancher à 1 : évite la division par zéro, et une barre à 0 réponse reste
  // à hauteur nulle de toute façon.
  $: max = Math.max(1, ...LETTERS.map((letter) => counts[letter]))
</script>

{#key $currentLocale}
<section class="anon-panel">
  <div class="anon-panel-title">
    <i class="ri-bar-chart-2-line"></i> {t('anonyme.zone.stats')}
    {#if visible && total > 0}
      <span class="anon-stats-total">{t('anonyme.stats.total', { count: total })}</span>
    {/if}
  </div>
  <div class="anon-panel-body anon-stats-body">
    {#if !visible}
      <p class="anon-stats-hidden">{t('anonyme.btn.stats')}</p>
    {:else if total === 0}
      <p class="anon-stats-hidden">{t('anonyme.stats.empty')}</p>
    {:else}
      <div class="anon-hist">
        {#each LETTERS as letter, index (letter)}
          <div class="anon-hist-col">
            <span class="anon-hist-count">{counts[letter]}</span>
            <div class="anon-hist-track">
              <div
                class="anon-hist-bar"
                style="height:{(counts[letter] / max) * 100}%;background-color:{CONFIG_DEFAULT_COLORS[index]}"
              ></div>
            </div>
            <span class="anon-hist-letter">{letter}</span>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</section>
{/key}

<style>
  .anon-stats-total {
    margin-left: auto;
    text-transform: none;
    letter-spacing: 0;
    font-weight: normal;
  }
  .anon-stats-body {
    display: flex;
    align-items: stretch;
    justify-content: center;
    min-height: 10em;
  }
  .anon-stats-hidden {
    align-self: center;
    color: #a7b1b5;
    font-size: 0.9em;
  }
  .anon-hist {
    flex: 1;
    display: flex;
    align-items: stretch;
    gap: 0.5em;
  }
  .anon-hist-col {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25em;
  }
  .anon-hist-count {
    font-weight: bold;
    font-size: 1.1em;
    color: #4a5a60;
    font-variant-numeric: tabular-nums;
  }
  .anon-hist-track {
    flex: 1;
    display: flex;
    align-items: flex-end;
    width: 100%;
    min-height: 4em;
  }
  .anon-hist-bar {
    width: 100%;
    border-radius: 4px 4px 0 0;
    border: 1px solid rgba(0, 0, 0, 0.12);
    transition: height 0.25s ease;
  }
  .anon-hist-letter {
    font-weight: bold;
    color: #4a5a60;
  }
</style>
