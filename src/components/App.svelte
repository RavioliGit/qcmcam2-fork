<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte'
  import { DEFAULT_VIEW, isAction, isView, type Action, type View } from '../lib/ts/models/navigation'
  import '../lib/js/katex/katex.min.css'
  import { currentAction, currentView } from '../lib/ts/services/store'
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
    const selectedAction = url.searchParams.get('action')
    let newView: View = DEFAULT_VIEW
    let newAction: Action = ''
    if (isView(selectedView)) {
      newView = selectedView
    }
    if (isAction(selectedAction)) {
      newAction = selectedAction
    }
    currentView.set(newView)
    currentAction.set(newAction)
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
