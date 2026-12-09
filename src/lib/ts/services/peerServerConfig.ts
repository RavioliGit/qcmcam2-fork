// Configuration centralisée du broker PeerJS et des serveurs ICE — voir
// docs/specs/webrtc-remote-scan.md, section "Appairage" (point 4), et
// docs/deploiement-vps.md pour l'infrastructure. Seul endroit à modifier pour changer
// de broker ou de serveur TURN ; aucun autre fichier ne doit connaître ces valeurs
// directement.
//
// Broker et TURN sont auto-hébergés sur un VPS (Debian + systemd + nginx), et non plus
// sur l'hébergement mutualisé o2switch : celui-ci accepte l'upgrade WebSocket mais
// n'achemine aucune frame de données, ce qui y rend tout broker inexploitable (mesuré,
// voir l'encadré en tête de ws-relay/README.md). On ne dépend pas non plus du broker
// public 0.peerjs.com, utilisé un temps en dépannage.

export interface PeerBrokerConfig {
  host: string
  port: number
  path: string
  secure: boolean
}

export const peerBrokerConfig: PeerBrokerConfig = {
  host: 'peer.qcmcam.net',
  port: 443,
  path: '/',
  secure: true
}

// STUN publics : suffisent à découvrir l'adresse publique des deux pairs, ce qui règle
// déjà la majorité des cas. Servent aussi de configuration de repli si les identifiants
// TURN ne peuvent pas être obtenus (voir loadIceServers ci-dessous).
const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
]

// Le TURN est indispensable au cas qui motive tout le scan par smartphone : poste
// filaire au collège et téléphone en 4G, deux réseaux distincts qu'un P2P direct ne
// traverse pas. Ses identifiants ne sont pas écrits ici : le front étant du JavaScript
// public, un secret en dur ferait du serveur un relais ouvert, activement recherché et
// détourné. Un endpoint PHP les émet donc à la demande, valables une heure, à partir
// d'un secret qui ne quitte jamais le serveur (voir proxy/turncredentials.php).
//
// Adresse absolue, comme PROXY_ENDPOINT dans library/webdav.ts et pour la même raison :
// l'application est aussi servie depuis la forge Apps Éducation (GitLab Pages), où aucun
// PHP n'est disponible — c'est toujours l'endpoint réel de q2.qcmcam.net qui répond,
// quelle que soit l'origine depuis laquelle l'application tourne.
const UPSTREAM_TURN_CREDENTIALS_ENDPOINT = 'https://q2.qcmcam.net/proxy/turncredentials.php'

// [fork] El endpoint de arriba solo responde a los dominios del proyecto original
// (ALLOWED_ORIGINS en turncredentials.php): desde GitHub Pages se rechaza y el
// escaneo se quedaba solo con STUN, sin conectar en la red del centro. El fork usa
// su propio Worker de Cloudflare (turn-worker/). Su dirección no es secreta: va aquí
// por defecto y se puede sustituir al compilar con VITE_TURN_CREDENTIALS_ENDPOINT
// (variable de repositorio de GitHub TURN_CREDENTIALS_ENDPOINT, ver
// deploy-pages.yml, o un .env.local). Se prueba primero y, si falla, el endpoint
// original, que sigue sirviendo cuando la aplicación se abre desde un dominio que
// él acepta.
const DEFAULT_OWN_TURN_CREDENTIALS_ENDPOINT = 'https://qcmcam-turn.pollofocus-amigos-usuario.workers.dev'
const OWN_TURN_CREDENTIALS_ENDPOINT = String(import.meta.env.VITE_TURN_CREDENTIALS_ENDPOINT ?? '').trim() ||
  DEFAULT_OWN_TURN_CREDENTIALS_ENDPOINT
const TURN_CREDENTIALS_ENDPOINTS = [OWN_TURN_CREDENTIALS_ENDPOINT, UPSTREAM_TURN_CREDENTIALS_ENDPOINT]
  .filter((url) => url !== '')

// Marge de sécurité avant l'échéance réelle : une session de scan dure toute une heure
// de cours, et une négociation ICE entamée avec des identifiants expirant dans la
// seconde échouerait. On redemande donc bien avant la fin de validité.
const CREDENTIALS_SAFETY_MARGIN_MS = 5 * 60 * 1000

interface CachedIceServers {
  servers: RTCIceServer[]
  expiresAt: number
}

let cachedIceServers: CachedIceServers | undefined

function isTurnCredentialsResponse (obj: unknown): obj is { iceServers: RTCIceServer[], ttl?: number } {
  if (obj === null || typeof obj !== 'object') return false
  const candidate = obj as { iceServers?: unknown }
  if (!Array.isArray(candidate.iceServers) || candidate.iceServers.length === 0) return false
  // Jamais de confiance aveugle dans une réponse réseau, même venant de notre propre
  // endpoint (même principe que isScanMessage, scanProtocol.ts) : une entrée mal formée
  // passée à PeerJS lèverait une exception qui ferait échouer tout l'appairage, au lieu
  // de dégrader proprement.
  return candidate.iceServers.every((entry) => {
    if (entry === null || typeof entry !== 'object') return false
    const server = entry as { urls?: unknown }
    if (typeof server.urls === 'string') return true
    return Array.isArray(server.urls) && server.urls.every((url) => typeof url === 'string')
  })
}

// Liste ICE complète (STUN + TURN) à passer à PeerJS. Ne rejette jamais : endpoint
// injoignable, réponse invalide ou TURN non déployé font retomber sur les seuls STUN —
// le scan reste alors possible dès que les deux appareils sont sur des réseaux qui se
// joignent, exactement comme avant l'ajout du TURN. Mieux vaut un scan dégradé qu'un
// appairage impossible.
export async function loadIceServers (): Promise<RTCIceServer[]> {
  const now = Date.now()
  if (cachedIceServers !== undefined && cachedIceServers.expiresAt > now) {
    return cachedIceServers.servers
  }
  for (const endpoint of TURN_CREDENTIALS_ENDPOINTS) {
    const turn = await fetchTurnCredentials(endpoint)
    if (turn === undefined) continue
    const servers = [...STUN_SERVERS, ...turn.iceServers]
    cachedIceServers = {
      servers,
      expiresAt: now + Math.max(turn.ttlSeconds * 1000 - CREDENTIALS_SAFETY_MARGIN_MS, 0)
    }
    return servers
  }
  // [fork] Antes el fallo era silencioso: se deja al menos rastro en la consola,
  // porque sin TURN el móvil no conecta desde redes que bloquean el P2P directo.
  console.warn('[QCMCam] Sin credenciales TURN: solo STUN, el móvil puede no conectar desde la red del centro.')
  return STUN_SERVERS
}

// Credenciales de un endpoint, o undefined si está caído, rechaza el origen o
// responde algo mal formado — nunca lanza.
async function fetchTurnCredentials (endpoint: string): Promise<{ iceServers: RTCIceServer[], ttlSeconds: number } | undefined> {
  try {
    const response = await fetch(endpoint, {
      // Exigé par l'endpoint, comme par les autres scripts de proxy/ : un site tiers ne
      // peut pas poser cet en-tête sans déclencher un prévol CORS, que le contrôle
      // d'origine côté serveur refuse.
      headers: { 'X-Requested-With': 'qcmcam2' }
    })
    if (!response.ok) return undefined
    const data: unknown = await response.json()
    if (!isTurnCredentialsResponse(data)) return undefined
    const ttlSeconds = typeof data.ttl === 'number' && data.ttl > 0 ? data.ttl : 3600
    return { iceServers: data.iceServers, ttlSeconds }
  } catch (e) {
    // Réseau coupé, endpoint absent, CORS refusé, JSON illisible : on passe au suivant.
    return undefined
  }
}

// [fork] Credenciales TURN que el móvil pasa al ordenador. El filtro web de algunos
// centros bloquea *.workers.dev: el ordenador no consigue entonces sus propias
// credenciales, pero el móvil (con datos, sin filtro) sí, y se las envía en los
// metadatos de la conexión, que viajan por el broker PeerJS (que sí es accesible).
// Solo las del TURN de Cloudflare: un móvil cualquiera no puede así desviar la
// conexión del ordenador hacia un relé ajeno.
const RELAYED_ICE_URL = /^(turns?|stun):(turn|stun)\.cloudflare\.com(:\d{1,5})?(\?transport=(udp|tcp))?$/
const MAX_RELAYED_SERVERS = 4
const MAX_RELAYED_URLS = 12

// Entradas con credenciales (TURN) de una lista ICE: lo que el móvil envía.
export function turnServersToRelay (servers: RTCIceServer[]): RTCIceServer[] {
  return servers
    .filter((s) => typeof s.username === 'string' && typeof s.credential === 'string')
    .map((s) => ({ urls: s.urls, username: s.username, credential: s.credential }))
    .filter((s) => sanitizeRelayedIceServers({ iceServers: [s] }).length > 0)
}

// Valida los metadatos recibidos del móvil (datos de red: nunca de confianza) y
// devuelve solo entradas TURN de Cloudflare bien formadas; [] si no hay nada útil.
export function sanitizeRelayedIceServers (metadata: unknown): RTCIceServer[] {
  if (metadata === null || typeof metadata !== 'object') return []
  const list = (metadata as { iceServers?: unknown }).iceServers
  if (!Array.isArray(list)) return []
  const out: RTCIceServer[] = []
  for (const entry of list.slice(0, MAX_RELAYED_SERVERS)) {
    if (entry === null || typeof entry !== 'object') continue
    const { urls, username, credential } = entry as { urls?: unknown, username?: unknown, credential?: unknown }
    if (typeof username !== 'string' || typeof credential !== 'string') continue
    if (username.length > 512 || credential.length > 512) continue
    const urlList = typeof urls === 'string' ? [urls] : Array.isArray(urls) ? urls : []
    if (urlList.length === 0 || urlList.length > MAX_RELAYED_URLS) continue
    if (!urlList.every((u) => typeof u === 'string' && RELAYED_ICE_URL.test(u))) continue
    out.push({ urls: urlList as string[], username, credential })
  }
  return out
}

// Préfixe des identifiants enregistrés auprès du broker (le poste s'enregistre sous
// PEER_ID_PREFIX + code de session) — hérité de la période où un broker public partagé
// était utilisé, conservé pour rester compatible avec les déploiements en place.
export const PEER_ID_PREFIX = 'qcmcam-'
