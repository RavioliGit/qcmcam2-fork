<script lang="ts">
    import display from '../../../lib/ts/display';
  import { hideModal } from '../../../lib/ts/services/modal'
    import utils from '../../../lib/ts/services/utils';

  let modal: HTMLElement

</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<!-- svelte-ignore a11y-click-events-have-key-events -->
<div class="modal" id="qm-gp-maker" bind:this={modal}>
  <div class="modal-background"
    on:click|self={() => hideModal(modal)}
  ></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Créer des groupe</p>
      <button class="delete closebutton" aria-label="close" data-modal="gp-maker" on:click={() => hideModal(modal)}></button>
    </header>
    <section class="modal-card-body">
      <div class="colums">
        <div class="column">
          <label class="label">Groupe A</label>
          <div id="gpA-container"></div>
        </div>
        <div class="column">
          <label class="label">Groupe B</label>
          <div id="gpB-container"></div>
        </div>
      </div>
    </section>
    <footer class="modal-card-foot">
      <button class="button is-success is-outlined mx-2" on:click={() => display.createRandomSubgroups()}>Aléatoire</button>
      <button class="button is-primary is-outlined mx-2" on:click={() => { display.createSubgroupsByVote() }}>Appel</button>
      <button class="button is-danger is-outlined mx-2" on:click={() => { hideModal(utils.DOM.getById('qm-gp-maker')) }}>Annuler</button>
      <button class="button is-link mx-2" on:click={() => { display.confirmSubGroups().catch(err => { console.log(err) }); hideModal(utils.DOM.getById('qm-gp-maker')) }}>Valider</button>
    </footer>
  </div>
</div>
