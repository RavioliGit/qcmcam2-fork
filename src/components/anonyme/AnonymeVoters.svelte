<script lang="ts">
  // Zone 2 : qui a voté.
  //   - vote nominatif : une case par numéro de carte, allumée dès que la
  //     réponse de cette carte est validée ;
  //   - vote anonyme : mêmes cases mais sans numéro, allumées de gauche à
  //     droite et de haut en bas (l'ordre du flux DOM de la grille) — une
  //     jauge de progression, qui ne dit pas QUI a voté.
  //
  // `voted` contient des ids ArUco 0-based (cf. anonymeResults.ts) ; le +1 vers
  // le numéro imprimé sur la carte n'a lieu qu'ici, au rendu.
  import { t, currentLocale } from '../../lib/ts/services/i18n'

  export let participants: number
  export let anonymous: boolean
  export let voted: Set<number>
  export let votedCount: number
</script>

{#key $currentLocale}
<section class="anon-panel">
  <div class="anon-panel-title">
    <i class="ri-group-line"></i> {t('anonyme.zone.voters')}
    <span class="anon-voters-count">{t('anonyme.status.voted', { count: votedCount, total: participants })}</span>
  </div>
  <div class="anon-panel-body anon-voters-grid">
    {#each Array(participants) as _, index (index)}
      <div class="anon-voter" class:anon-voter-on={anonymous ? index < votedCount : voted.has(index)}>
        <!-- Espace insécable en vote anonyme plutôt que rien : la case garde
             exactement la taille qu'elle a en vote nominatif, la grille ne se
             réorganise donc pas quand on bascule le réglage en pleine séance. -->
        {#if anonymous}&nbsp;{:else}{index + 1}{/if}
      </div>
    {/each}
  </div>
</section>
{/key}

<style>
  .anon-voters-count {
    margin-left: auto;
    text-transform: none;
    letter-spacing: 0;
    font-weight: normal;
  }
  .anon-voters-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(2.4em, 1fr));
    gap: 0.3em;
    align-content: start;
    overflow-y: auto;
  }
  .anon-voter {
    display: flex;
    align-items: center;
    justify-content: center;
    aspect-ratio: 1;
    border: 1px solid #dde3e6;
    border-radius: 4px;
    background: #f1f4f6;
    color: #8a9599;
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
    transition: background-color 0.15s ease, color 0.15s ease;
  }
  .anon-voter-on {
    background: #3e95cd;
    border-color: #2f7ba9;
    color: white;
    font-weight: bold;
  }
</style>
