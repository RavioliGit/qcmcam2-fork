/// <reference types="svelte" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
  // [fork] Dirección del Worker de credenciales TURN (turn-worker/), fijada al
  // compilar; vacía = el Worker por defecto de peerServerConfig.ts.
  readonly VITE_TURN_CREDENTIALS_ENDPOINT?: string
}
