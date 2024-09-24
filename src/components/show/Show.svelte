<script lang="ts">
  import { currentAction } from '../../lib/ts/services/store'
  import ShowSettings from './settings/ShowSettings.svelte'
  import ShowPlay from './ShowPlay.svelte'

</script>

{#if $currentAction === 'play'}
  <ShowPlay />
{:else}
  <ShowSettings />
{/if}
