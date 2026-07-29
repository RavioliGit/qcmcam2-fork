<script lang="ts">
    import type Group from '../../../lib/ts/models/group';
  import { groups } from '../../../lib/ts/services/store'
  import utils from '../../../lib/ts/services/utils'
  import { t, currentLocale } from '../../../lib/ts/services/i18n'

  export let startQCM: (groups: Group[], rollCallIsOver?: boolean) => Promise<void>
  export let cancelShow: () => Promise<void>

  let modal: HTMLElement

  function cancel (): void {
    cancelShow().catch(err => { console.error(err) })
  }
</script>

{#key $currentLocale}
<!-- svelte-ignore a11y-no-static-element-interactions -->
<!-- svelte-ignore a11y-click-events-have-key-events -->
<div class="modal" id="qm-callroll" bind:this={modal}>
  <div class="modal-background" on:click|self={cancel}></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">{t('show.callRoll.title')}</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-callroll" on:click={cancel}></button>
    </header>
    <section class="modal-card-body">
      <div class="is-small">{t('show.callRoll.present')}</div>
      <div id="presents-container"></div>
      <div class="is-small">{t('show.absentsHeader')}</div>
      <div id="absents-container"></div>
    </section>
    <footer class="modal-card-foot is-justify-content-center">
      <button class="button is-light is-large" on:click={() => { utils.DOM.removeClass('qm-callroll', 'is-active'); startQCM($groups, true).catch(err => { console.log(err) }) }}>
        <img src="images/play-circle-line.svg" alt={t('show.settings.playButtonAlt')}>
      </button>
    </footer>
  </div>
</div>
{/key}
