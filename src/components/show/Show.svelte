<script lang="ts">
  import { onDestroy } from 'svelte'
  import ShowSettings from './settings/ShowSettings.svelte'
  import ShowPlay from './ShowPlay.svelte'
  import { tictoc } from '../../lib/ts/services/store'

  onDestroy(() => {
    $tictoc.forEach((t) => {
      if (t != null) clearInterval(t)
    })
  })
</script>

<ShowPlay />
<ShowSettings />
