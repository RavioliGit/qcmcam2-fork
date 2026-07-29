<script lang="ts">
  import { t, currentLocale } from '../../lib/ts/services/i18n'
  // Petit indicateur d'appairage du scan par smartphone (docs/specs/webrtc-remote-scan.md) —
  // affiche le QR code + code en clair tant qu'aucun téléphone n'est connecté, puis un
  // simple indicateur d'état. Composant à part (plutôt qu'imbriqué dans le HTML
  // imprératif de ShowPlay.svelte) pour rester isolé et ne pas toucher au reste du
  // diaporama. Le positionnement (fixed, empilement) vit dans le parent
  // (.scan-pairing-stack, Show.svelte) puisqu'il peut y en avoir deux en mode double.
  export let status: 'idle' | 'connecting' | 'connected' | 'disconnected'
  export let qrDataUrl: string
  export let code: string
  export let label = ''
  // Bouton "Nouveau QR code" proposé une fois déconnecté (Show.svelte,
  // regenerateScanSession) : la reconnexion automatique du téléphone (cf
  // Scan.svelte) réutilise l'ancien code indéfiniment, ce qui échoue si le
  // téléphone ne revient jamais (éteint, remplacé...) — ce bouton relance un
  // appairage propre avec un code et un QR neufs.
  export let onRegenerate: (() => void) | undefined = undefined
</script>

{#key $currentLocale}
<div class="scan-pairing-status">
  {#if label !== ''}
    <div class="scan-pairing-label">{label}</div>
  {/if}
  {#if status === 'connected'}
    <span class="scan-pairing-badge scan-pairing-connected" title={t('scan.pairing.connectedTitle')}>
      <i class="ri-smartphone-line"></i> {t('scan.pairing.connectedBadge')}
    </span>
  {:else if status === 'disconnected'}
    <div class="scan-pairing-disconnected">
      <span class="scan-pairing-badge scan-pairing-lost" title={t('scan.pairing.lostTitle')}>
        <i class="ri-wifi-off-line"></i> {t('scan.pairing.disconnectedBadge')}
      </span>
      {#if onRegenerate !== undefined}
        <button class="button is-small is-light" on:click={onRegenerate}>
          <i class="ri-qr-code-line"></i>&nbsp;{t('scan.pairing.regenerate')}
        </button>
      {/if}
    </div>
  {:else}
    <div class="scan-pairing-pending">
      {#if qrDataUrl !== ''}
        <img src={qrDataUrl} alt={t('scan.pairing.qrAlt')} width="96" height="96">
      {/if}
      <span>
        {t('scan.pairing.codeLabel')}<strong>{code}</strong><br>
        <span class="has-text-grey is-size-7">{t('scan.pairing.scanWithPhone')}</span>
      </span>
    </div>
  {/if}
</div>
{/key}

<style>
  .scan-pairing-status {
    background: white;
    border: 1px solid #ddd;
    border-radius: 6px;
    padding: 0.5em 0.75em;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
    font-size: 0.85em;
  }
  .scan-pairing-label {
    font-weight: bold;
    font-size: 0.8em;
    color: #666;
    margin-bottom: 0.2em;
  }
  .scan-pairing-pending {
    display: flex;
    align-items: center;
    gap: 0.6em;
  }
  .scan-pairing-disconnected {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.4em;
  }
  .scan-pairing-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.3em;
    font-weight: bold;
  }
  .scan-pairing-connected {
    color: #1a8f3c;
  }
  .scan-pairing-lost {
    color: #c00;
  }
</style>
