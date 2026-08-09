<script lang="ts">
  // Zone 1 : image de la caméra et état de la session (le bouton
  // démarrer/arrêter vit dans la barre de commande du bas).
  //
  // Le <canvas id="cameraCopy"> est cherché PAR SON ID par markerdetection.ts
  // (detect/drawMarkers) : il ne doit exister qu'une fois dans la page, et ne
  // jamais être placé dans un {#if} — s'il était démonté pendant qu'un tick est
  // en vol, getContext() partirait sur null. Il est donc toujours monté, et
  // seulement masqué en CSS. Le <video>, lui, n'est jamais affiché : il ne sert
  // que de source à detect(), qui recopie chaque frame dans le canvas.
  import { t, currentLocale } from '../../lib/ts/services/i18n'

  export let videoElement: HTMLVideoElement | undefined = undefined
  export let scanning: boolean
  export let usePhone: boolean
  export let statusText: string
  export let errorText: string
</script>

{#key $currentLocale}
<section class="anon-panel">
  <div class="anon-panel-title">
    <i class="ri-camera-line"></i> {t('anonyme.zone.camera')}
  </div>
  <div class="anon-panel-body anon-camera-body">
    <!-- Jamais affiché : seule source de detect(), qui recopie chaque frame dans
         le canvas. Masqué par une classe à nous et non par `is-hidden` de
         Bulma, que camera.start() retire d'office du <video> (camera.ts). -->
    <!-- svelte-ignore a11y-media-has-caption -->
    <video bind:this={videoElement} autoplay muted playsinline class="anon-video-source"></video>
    <canvas id="cameraCopy" class="anon-canvas" class:anon-canvas-idle={!scanning} class:is-hidden={usePhone}></canvas>
    {#if usePhone}
      <p class="anon-phone-note"><i class="ri-smartphone-line"></i> {t('anonyme.status.phoneMode')}</p>
    {/if}
    {#if errorText !== ''}
      <p class="anon-camera-error">{errorText}</p>
    {/if}
  </div>
  <!-- Le bouton démarrer/arrêter a rejoint la barre de commande du bas
       (AnonymeQuestionBar.svelte) : il n'en reste ici que l'état de la session. -->
  <div class="anon-camera-footer">
    <span class="anon-camera-status">{statusText}</span>
  </div>
</section>
{/key}

<style>
  .anon-camera-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    /* markerdetection.detect() impose canvas.style.height = '100%' : sans
       hauteur définie ici, le canvas s'effondrerait à zéro. */
    min-height: 12em;
    background: #101418;
    border-radius: 6px;
    overflow: hidden;
  }
  .anon-video-source {
    display: none;
  }
  .anon-canvas {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
  /* Scan à l'arrêt : la dernière image reste visible, atténuée. */
  .anon-canvas-idle {
    opacity: 0.55;
  }
  .anon-phone-note {
    color: #cfd8dc;
    font-size: 0.95em;
    text-align: center;
    padding: 1em;
  }
  .anon-camera-error {
    color: #ff8a80;
    font-size: 0.85em;
    text-align: center;
    padding: 0.5em;
  }
  .anon-camera-footer {
    display: flex;
    align-items: center;
    gap: 0.75em;
    padding-top: 0.6em;
  }
  .anon-camera-status {
    font-size: 0.85em;
    color: #6b7a80;
  }
</style>
