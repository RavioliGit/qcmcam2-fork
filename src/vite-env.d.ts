/// <reference types="svelte" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
  // [fork] Dirección del Worker de credenciales TURN (turn-worker/), fijada al
  // compilar; vacía = solo el endpoint del proyecto original.
  readonly VITE_TURN_CREDENTIALS_ENDPOINT?: string
}
