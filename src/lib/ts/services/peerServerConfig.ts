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
// Adresse absolue, comme PROXY_ENDPOINT dans nextcloudClient.ts et pour la même raison :
// l'application est aussi servie depuis la forge Apps Éducation (GitLab Pages), où aucun
// PHP n'est disponible — c'est toujours l'endpoint réel de q2.qcmcam.net qui répond,
// quelle que soit l'origine depuis laquelle l'application tourne.
const TURN_CREDENTIALS_ENDPOINT = 'https://q2.qcmcam.net/proxy/turncredentials.php'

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
  try {
    const response = await fetch(TURN_CREDENTIALS_ENDPOINT, {
      // Exigé par l'endpoint, comme par les autres scripts de proxy/ : un site tiers ne
      // peut pas poser cet en-tête sans déclencher un prévol CORS, que le contrôle
      // d'origine côté serveur refuse.
      headers: { 'X-Requested-With': 'qcmcam2' }
    })
    if (!response.ok) return STUN_SERVERS
    const data: unknown = await response.json()
    if (!isTurnCredentialsResponse(data)) return STUN_SERVERS
    const ttlSeconds = typeof data.ttl === 'number' && data.ttl > 0 ? data.ttl : 3600
    const servers = [...STUN_SERVERS, ...data.iceServers]
    cachedIceServers = {
      servers,
      expiresAt: now + Math.max(ttlSeconds * 1000 - CREDENTIALS_SAFETY_MARGIN_MS, 0)
    }
    return servers
  } catch (e) {
    // Réseau coupé, endpoint absent, JSON illisible : dégradation silencieuse sur les
    // STUN seuls, sans casser l'appairage.
    return STUN_SERVERS
  }
}

// Préfixe des identifiants enregistrés auprès du broker (le poste s'enregistre sous
// PEER_ID_PREFIX + code de session) — hérité de la période où un broker public partagé
// était utilisé, conservé pour rester compatible avec les déploiements en place.
export const PEER_ID_PREFIX = 'qcmcam-'
