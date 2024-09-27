<script lang="ts">
  import display from '../../lib/ts/display'
  import { hideModal } from '../../lib/ts/services/modal'

  let modal: HTMLElement

  function handleColorChange (index: number, event: Event) {
    const target = event.target
    if (target === null) throw new Error('Unexpected target')
    if (!(target instanceof HTMLInputElement)) throw new Error('Unexpected target')
    const color = target.value
    display.setDefaultColor(index, color)
  }

  function handleDefaultTimeInput () {
    const input = document.getElementById('defaultTime') as HTMLInputElement
    display.setDefaultSlideTime(input.value)
  }
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<!-- svelte-ignore a11y-click-events-have-key-events -->
<div class="modal" id="qm-settings" bind:this={modal}>
  <div class="modal-background" on:click|self={() => hideModal(modal)}></div>
  <div class="modal-card">
    <header class="modal-card-head">
      <p class="modal-card-title">Réglages</p>
      <button class="delete closebutton" aria-label="close" data-modal="qm-settings" on:click={() => hideModal(modal)}></button>
    </header>
    <div class="modal-card-body">
      <label class="label">Vous utilisez actuellement <span id="storagesize"></span> % du stockage disponible sur votre ordinateur.</label>
      <label class="label">Changement d'avis</label>
      <input type="radio" name="changevote" id="changeopinionyes" class="is-checkradio" value="yes" checked on:click={() => { display.changeOpinion('yes') }}>
      <label for="changeopinionyes">Un participant <b>peut</b> changer son vote</label><br>
      <input type="radio" name="changevote" id="changeopinionno" class="is-checkradio" value="no" on:click={() => { display.changeOpinion('no') }}>
      <label for="changeopinionno">Un participant <b>ne peut pas</b> changer son vote</label>
      <br><br>
      <label class="label">Arrêt du scan</label>
      <input type="radio" name="stopscan" id="stopscanyes" value="yes" class="is-checkradio is-info" checked on:click={() => { display.changeAutoStopOption('yes') }}>
      <label for="stopscanyes">Le scan par webcam <b>cesse</b> automatiquement 5 s. après le dernier vote.</label><br>
      <input type="radio" name="stopscan" id="stopscanno" class="is-checkradio is-info" value="no" on:click={() => { display.changeAutoStopOption('no') }}>
      <label for="stopscanno">Le scan par webcam doit être <b>arrêté manuellement</b>.</label>
      <br><br>
      <div class="field is-horizontal">
        <div class="is-normal is-flex">
          <label class="label">Temps d'affichage des questions par défaut</label>
        </div>
        <div class="field is-inline-block mx-2">
          <p class="control has-icons-left has-icons-right">
            <input type="number" class="input has-text-right" min="0" max="200" title="0 = illimité" value="15" on:input={handleDefaultTimeInput}>
            <span class="icon is-left"><i class="ri-timer-line"></i></span>
            <span class="icon is-right">s.</span>
          </p>
        </div>
      </div>
      <label class="label">Message d'introduction du diaporama</label>
      <input type="text" class="input is-link" id="messageFisrtSlide" placeholder="Texte d'introduction">
      <label class="label">Couleurs des questions par défaut</label>
      <div class="field is-horizontal" id="defaultColors">
        <label for="defaultColor0" class="field-label">Réinitialiser</label>
        <button class="button" id="defaultColor0" on:click={display.resetDefaultColors}>Défaut</button>
        <label for="defaultColor1" class="field-label">A</label>
        <input type="color" id="defaultColor1" class="input is-link" value="#a8f9f9" on:change={(event) => handleColorChange(1, event)}>
        <label for="defaultColor2" class="field-label">B</label>
        <input type="color" id="defaultColor2" class="input is-link" value="#f9b7d8" on:change={(event) => handleColorChange(2, event)}>
        <label for="defaultColor3" class="field-label">C</label>
        <input type="color" id="defaultColor3" class="input is-link" value="#c5bcf8" on:change={(event) => handleColorChange(3, event)}>
        <label for="defaultColor4" class="field-label">D</label>
        <input type="color" id="defaultColor4" class="input is-link" value="#f8f596" on:change={(event) => handleColorChange(4, event)}>
      </div>
    </div>
  </div>
</div>
