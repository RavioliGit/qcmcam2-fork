<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte'
  import { DEFAULT_VIEW, isView, type View } from '../lib/ts/models/view'
  import '../lib/js/katex/katex.min.css'
  import { currentView } from '../lib/ts/services/store'
  import Generator from './generator/Generator.svelte'
  import Header from './header/Header.svelte'
  import Home from './home/Home.svelte'
  import QCM from './qcm/QCM.svelte'
  import Group from './group/Group.svelte'
  import Marker from './marker/Marker.svelte'
  import FreeUse from './free-use/FreeUse.svelte'
  import Stats from './stats/Stats.svelte'
  import Show from './show/Show.svelte'

  onMount(async () => {
    await tick()
    await import('../lib/ts/qcmcam')
    updateParams()
    addEventListener('popstate', updateParams)
  })

  onDestroy(() => {
    removeEventListener('popstate', updateParams)
  })

  function updateParams () {
    const url = new URL(window.location.href)
    const selectedView = url.searchParams.get('view')
    let newView: View = DEFAULT_VIEW
    if (isView(selectedView)) {
      newView = selectedView
    }
    currentView.set(newView)
  }

</script>

{#if $currentView === 'generator'}
  <Generator />
{:else}
  <Header />
  {#if $currentView === 'qcm'}
    <QCM />
  {:else}
    <Home />
    <Group />
    <Stats />
    <Show />
    <Marker />
    <FreeUse />
  {/if}
{/if}
