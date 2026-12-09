// Connexion WebRTC (DataChannel via PeerJS) entre le poste et le téléphone-scanner —
// voir docs/specs/webrtc-remote-scan.md. Ce module encapsule tout ce qui touche à
// `Peer`/`DataConnection` : c'est le seul endroit du code qui importe `peerjs`
// directement, pour que la config du broker (`peerServerConfig.ts`) et le protocole
// (`scanProtocol.ts`) restent les deux seuls autres points de couplage.

import Peer, { type DataConnection } from 'peerjs'
import { peerBrokerConfig, loadIceServers, PEER_ID_PREFIX, sanitizeRelayedIceServers, turnServersToRelay } from './peerServerConfig'
import { isScanMessage, type ScanMessage } from './scanProtocol'

export type LinkStatus = 'connecting' | 'connected' | 'disconnected'

const HEARTBEAT_INTERVAL_MS = 5000
// Au-delà de ce délai sans le moindre message reçu (ping compris), la connexion est
// considérée perdue — largement supérieur à l'intervalle de heartbeat pour tolérer un
// aller-retour manqué isolé.
const HEARTBEAT_TIMEOUT_MS = 13000

// Asynchrone parce que les identifiants TURN sont obtenus à la demande auprès d'un
// endpoint serveur (cf. loadIceServers, peerServerConfig.ts) : ils sont éphémères et ne
// peuvent donc pas être une constante du bundle. loadIceServers() met en cache et ne
// rejette jamais — l'attente est nulle après le premier appel.
async function newPeer (id?: string): Promise<Peer> {
  const options = {
    host: peerBrokerConfig.host,
    port: peerBrokerConfig.port,
    path: peerBrokerConfig.path,
    secure: peerBrokerConfig.secure,
    config: { iceServers: await loadIceServers() }
  }
  // [fork] sin id, PeerJS pide uno por HTTP a /peerjs/id, y el broker de
  // qcmcam.net solo lo permite (CORS) desde la web oficial : desde otra
  // dirección (GitHub Pages) el teléfono se quedaba en «Unable to reach the
  // station». Se genera un id aleatorio en el propio dispositivo; el registro
  // por WebSocket sí funciona desde cualquier origen.
  return new Peer(id ?? randomPeerId(), options)
}

function randomPeerId (): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return 'scanner-' + Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

// Enveloppe un DataConnection déjà ouvert : validation des messages entrants via
// isScanMessage (jamais de confiance aveugle dans ce qui arrive du réseau), réponse
// automatique aux ping, et surveillance de liveness par timeout glissant (mis à jour
// par n'importe quel message reçu, pas seulement les pong) plutôt qu'un aller-retour
// ping/pong strict — plus tolérant à un message perdu isolé.
export class ScanLink {
  private readonly conn: DataConnection
  private messageCallback: ((msg: ScanMessage) => void) | null = null
  private statusCallback: ((status: LinkStatus) => void) | null = null
  private lastMessageAt = Date.now()
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null
  private watchdogTimer: ReturnType<typeof setInterval> | null = null
  private destroyed = false

  constructor (conn: DataConnection) {
    this.conn = conn
    this.conn.on('data', (data) => { this.handleData(data) })
    this.conn.on('close', () => { this.setStatus('disconnected') })
    this.conn.on('error', () => { this.setStatus('disconnected') })
    this.lastMessageAt = Date.now()
    this.heartbeatTimer = setInterval(() => { this.send({ v: 1, type: 'ping' }) }, HEARTBEAT_INTERVAL_MS)
    this.watchdogTimer = setInterval(() => {
      if (Date.now() - this.lastMessageAt > HEARTBEAT_TIMEOUT_MS) this.setStatus('disconnected')
    }, HEARTBEAT_INTERVAL_MS)
  }

  private handleData (data: unknown): void {
    this.lastMessageAt = Date.now()
    if (!isScanMessage(data)) return
    if (data.type === 'ping') {
      this.send({ v: 1, type: 'pong' })
      return
    }
    this.messageCallback?.(data)
  }

  private setStatus (status: LinkStatus): void {
    this.statusCallback?.(status)
  }

  onMessage (callback: (msg: ScanMessage) => void): void {
    this.messageCallback = callback
  }

  onStatus (callback: (status: LinkStatus) => void): void {
    this.statusCallback = callback
  }

  send (msg: ScanMessage): void {
    if (this.destroyed || !this.conn.open) return
    this.conn.send(msg)
  }

  destroy (): void {
    if (this.destroyed) return
    this.destroyed = true
    if (this.heartbeatTimer !== null) clearInterval(this.heartbeatTimer)
    if (this.watchdogTimer !== null) clearInterval(this.watchdogTimer)
    this.conn.close()
  }
}

export interface HostSession {
  peer: Peer
  code: string
  onScannerConnected: (callback: (link: ScanLink) => void) => void
  onScannerRejected: (callback: () => void) => void
  destroy: () => void
}

// Poste : s'enregistre auprès du broker sous PEER_ID_PREFIX + code et attend une
// connexion entrante. Un seul scanner accepté à la fois (v1, cf. spec section
// Sécurité) — toute connexion entrante supplémentaire pendant qu'un lien actif existe
// déjà est immédiatement fermée sans y répondre, sans nouveau type de message dans le
// protocole (le téléphone rejeté interprète une fermeture quasi immédiate, avant tout
// message `session`, comme un refus — voir Scan.svelte).
export async function hostSession (code: string): Promise<HostSession> {
  const peer = await newPeer(PEER_ID_PREFIX + code)
  let activeLink: ScanLink | null = null
  // Réservation synchrone du slot dès l'événement 'connection', avant même
  // l'ouverture du DataChannel (asynchrone, cf conn.on('open') ci-dessous) :
  // sans elle, deux connexions entrantes arrivant avant que la première n'ait
  // fini de s'ouvrir passaient toutes les deux le test `activeLink !== null`
  // (encore null pour les deux), ce qui aboutissait à deux scanners actifs
  // simultanément malgré l'invariant "un seul scanner à la fois" (v1, cf
  // commentaire plus bas). `peer.on('connection', ...)` s'exécute de façon
  // synchrone et séquentielle (JS mono-thread) : poser le verrou ici, avant
  // tout point d'attente, suffit à rendre le test atomique vis-à-vis d'un
  // événement 'connection' suivant.
  let reserved = false
  let connectedCallback: ((link: ScanLink) => void) | null = null
  let rejectedCallback: (() => void) | null = null

  peer.on('connection', (conn) => {
    applyRelayedIceServers(conn)
    if (activeLink !== null || reserved) {
      conn.close()
      rejectedCallback?.()
      return
    }
    reserved = true
    conn.on('open', () => {
      reserved = false
      activeLink = new ScanLink(conn)
      activeLink.onStatus((status) => {
        if (status === 'disconnected') activeLink = null
      })
      connectedCallback?.(activeLink)
    })
    // Libère la réservation si le DataChannel ne s'ouvre jamais (pair distant
    // disparu entre 'connection' et 'open') : sinon plus aucun scanner ne
    // pourrait jamais s'appairer sur ce côté.
    conn.on('close', () => { reserved = false })
    conn.on('error', () => { reserved = false })
  })

  return {
    peer,
    code,
    onScannerConnected: (callback) => { connectedCallback = callback },
    onScannerRejected: (callback) => { rejectedCallback = callback },
    destroy: () => {
      activeLink?.destroy()
      peer.destroy()
    }
  }
}

// [fork] Añade al ordenador las credenciales TURN que trae el móvil (ver
// sanitizeRelayedIceServers, peerServerConfig.ts). PeerJS emite 'connection' justo
// después de crear el RTCPeerConnection y antes de generar la respuesta
// (setLocalDescription, que arranca la búsqueda de candidatos ICE, llega tras un
// await): cambiar aquí la configuración llega a tiempo. Nunca rompe la conexión.
function applyRelayedIceServers (conn: DataConnection): void {
  const relayed = sanitizeRelayedIceServers(conn.metadata)
  const pc = conn.peerConnection
  if (relayed.length === 0 || pc === undefined || pc === null) return
  try {
    const config = pc.getConfiguration()
    pc.setConfiguration({ ...config, iceServers: [...(config.iceServers ?? []), ...relayed] })
  } catch (e) {
    console.warn('[QCMCam] No se pudieron aplicar las credenciales TURN del móvil.', e)
  }
}

export interface ScannerConnectResult {
  peer: Peer
  link: ScanLink
}

// Téléphone : se connecte au pair enregistré par le poste sous PEER_ID_PREFIX + code.
// Rejette si la connexion se ferme avant d'avoir pu s'ouvrir normalement (poste
// injoignable) ou immédiatement après ouverture sans qu'aucun message `session` ne
// suive (poste déjà occupé par un autre scanner, cf. hostSession ci-dessus).
export async function connectAsScanner (code: string): Promise<ScannerConnectResult> {
  const peer = await newPeer()
  // [fork] Credenciales TURN del móvil, para el ordenador (ver applyRelayedIceServers).
  const relay = turnServersToRelay(await loadIceServers())
  return await new Promise((resolve, reject) => {
    peer.on('open', () => {
      const conn = peer.connect(PEER_ID_PREFIX + code, {
        reliable: true,
        ...(relay.length > 0 ? { metadata: { iceServers: relay } } : {})
      })
      let settled = false
      conn.on('open', () => {
        settled = true
        const link = new ScanLink(conn)
        link.send({ v: 1, type: 'hello', role: 'scanner' })
        resolve({ peer, link })
      })
      conn.on('close', () => {
        if (!settled) reject(new Error('closed-before-open'))
      })
      conn.on('error', (err) => {
        if (!settled) reject(err instanceof Error ? err : new Error(String(err)))
      })
    })
    peer.on('error', (err) => { reject(err instanceof Error ? err : new Error(String(err))) })
  })
}
