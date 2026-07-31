<script lang="ts">
  // Icônes RemixIcon (déjà vendues dans public/css/vendor.css, même
  // convention que le reste de l'appli, ex. ri-download-2-line dans
  // LibraryPreview.svelte) — pas de caractère "*"/"★" brut. Note arrondie au
  // demi le plus proche sur 3 pour des paliers pleine/demi/vide nets.
  export let score: number
  export let total: number

  $: rating = total > 0 ? Math.round((score / total) * 3 * 2) / 2 : 0

  function iconFor (slot: number): string {
    const remaining = rating - slot
    if (remaining >= 1) return 'ri-star-fill'
    if (remaining >= 0.5) return 'ri-star-half-fill'
    return 'ri-star-line'
  }
</script>

<span class="eleve-stars" role="img" aria-label="{score} / {total}">
  {#each [0, 1, 2] as slot (slot)}
    <i class="{iconFor(slot)} eleve-star {iconFor(slot) !== 'ri-star-line' ? 'is-filled' : ''}"></i>
  {/each}
</span>

<style>
  .eleve-stars {
    display: inline-flex;
    gap: 0.1em;
  }

  .eleve-star {
    color: #ccc;
    font-size: 1.2em;
  }

  .eleve-star.is-filled {
    color: #f5c518;
  }
</style>
