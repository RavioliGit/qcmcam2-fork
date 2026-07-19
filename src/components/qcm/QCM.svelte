<script lang="ts">
  import { currentAction, qcms } from '../../lib/ts/services/store'
  import ModalWaitAction from './ModalWaitAction.svelte'
  import QcmEdition from './QCMEdition.svelte'
  import QcmEditionMarkdown from './QCMEditionMarkdown.svelte'
  import QcmSelection from './selection/QCMSelection.svelte'

  let selectedQcmId: number = 0
</script>

{#if $currentAction === 'edit'}
  {#if $qcms.list[selectedQcmId]?.[5] === 'markdown'}
    <QcmEditionMarkdown
      {selectedQcmId}
    />
  {:else}
    <QcmEdition
      {selectedQcmId}
    />
  {/if}
{:else}
  <QcmSelection
    bind:selectedQcmId
  />
{/if}
<ModalWaitAction />
