<script lang="ts">
  // Surimpression du haut de l'écran : état de la session, cartes encore
  // manquantes, et — en mode autonome uniquement — les statistiques en direct,
  // une barre horizontale par lettre proportionnelle au nombre de réponses
  // rapporté au nombre de participants.
  //
  // En mode connecté, aucune statistique : le téléphone n'est qu'un capteur,
  // c'est l'ordinateur qui affiche les résultats.
  import { t, currentLocale } from '../../../lib/ts/services/i18n'
  import { LETTERS, type LetterCounts } from '../../../lib/ts/services/anonymeResults'
  import { CONFIG_DEFAULT_COLORS } from '../../../lib/ts/models/config'

  export let statusText: string
  export let statusOk: boolean
  export let missingCount: number
  /** Numéros imprimés (1-based) des cartes pas encore lues */
  export let missingIds: number[] = []
  export let showMissing: boolean
  export let showStats: boolean
  export let counts: LetterCounts
  export let participants: number
  /** Résolution réelle du flux caméra (« 1920×1080 »), vide si inconnue */
  export let resolution = ''

  // En fin de question il ne manque plus que quelques cartes : les numéroter
  // vaut alors mieux qu'un simple compte, on voit d'un coup d'œil qui relancer.
  // Au-delà, la liste déborderait du bandeau et le compte est plus parlant.
  const MISSING_IDS_MAX = 5

  $: scale = Math.max(1, participants)
  $: listMissingIds = missingCount > 0 && missingCount <= MISSING_IDS_MAX
</script>

{#key $currentLocale}
<!-- Rien à dire, rien à compter, rien à tracer : pas de bandeau du tout, plutôt
     qu'une barre noire vide en travers de l'image (cas du mode connecté avec le
     scan à l'arrêt côté poste). -->
{#if statusText !== '' || showMissing || showStats}
<div class="anon-scan-banner">
  {#if statusText !== ''}
    <p class:anon-scan-ok={statusOk} class:anon-scan-bad={!statusOk}>
      {statusText}
      {#if resolution !== ''}<span class="anon-scan-resolution">{resolution}</span>{/if}
    </p>
  {/if}
  {#if showMissing}
    <p class="anon-scan-missing">
      {#if missingCount === 0}
        {t('anonyme.scan.complete')}
      {:else if listMissingIds}
        <!-- Mêmes libellés que la page de scan du diaporama (clés scan.missingList*,
             domaine show) : la liste de numéros s'y présente déjà exactement ainsi. -->
        {#if missingCount > 1}
          {t('scan.missingListPlural', { list: missingIds.join(', ') })}
        {:else}
          {t('scan.missingList', { list: missingIds.join(', ') })}
        {/if}
      {:else}
        {t('anonyme.scan.missingPlural', { count: missingCount })}
      {/if}
    </p>
  {/if}
  {#if showStats}
    <div class="anon-scan-stats">
      {#each LETTERS as letter, index (letter)}
        <div class="anon-scan-statrow">
          <span class="anon-scan-letter">{letter}</span>
          <div class="anon-scan-track">
            <div
              class="anon-scan-bar"
              style="width:{(counts[letter] / scale) * 100}%;background-color:{CONFIG_DEFAULT_COLORS[index]}"
            ></div>
          </div>
          <span class="anon-scan-value">{counts[letter]}</span>
        </div>
      {/each}
    </div>
  {/if}
</div>
{/if}
{/key}

<style>
  .anon-scan-ok {
    color: #7CFC00;
  }
  .anon-scan-bad {
    color: #ffd166;
  }
  .anon-scan-resolution {
    margin-left: 0.5em;
    font-size: 0.8em;
    color: #c0c8cc;
  }
  .anon-scan-missing {
    font-size: 0.95em;
    color: #e0e6e8;
  }
  /* Les barres débordent la marge latérale du bandeau (padding 1em, cf.
     anonyme-scan.css) : sur un écran de téléphone tenu à bout de bras, la
     longueur de barre est la seule chose réellement lisible de loin, autant lui
     donner toute la largeur disponible. */
  .anon-scan-stats {
    display: flex;
    flex-direction: column;
    gap: 0.35em;
    margin: 0.5em -0.75em 0;
  }
  .anon-scan-statrow {
    display: flex;
    align-items: center;
    gap: 0.35em;
  }
  .anon-scan-letter {
    width: 1em;
    font-weight: bold;
  }
  .anon-scan-track {
    flex: 1;
    height: 1.7em;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.15);
    overflow: hidden;
  }
  .anon-scan-bar {
    height: 100%;
    border-radius: 4px;
    transition: width 0.25s ease;
  }
  /* Largeur fixe (et assez large pour 3 chiffres : PARTICIPANTS_MAX vaut 200) :
     sans elle, la fin des barres danserait d'un tick à l'autre quand un compte
     gagne un chiffre. */
  .anon-scan-value {
    width: 2.1em;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
