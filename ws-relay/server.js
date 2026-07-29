// Relais WebSocket de secours pour le scan de cartes par smartphone — voir
// docs/specs/webrtc-remote-scan.md et src/lib/ts/services/scanConnection.ts (transport
// principal, WebRTC via PeerJS). Ce relais sert de repli quand le broker PeerJS
// configuré (peerServerConfig.ts) n'est pas joignable : il ne fait AUCUNE négociation
// WebRTC, il relaie tel quel les petits messages JSON du protocole (scanProtocol.ts,
// { v, type, ... }) entre le poste et son téléphone-scanner, par websocket direct.
//
// Aucun contenu de QCM ne transite ici (mêmes garanties que le transport WebRTC, cf.
// spec section Sécurité) : uniquement les ids attendus, le numéro de question et les
// votes. Rien n'est jamais persisté ; les messages en transit ne sont ni journalisés ni
// interprétés au-delà du strict nécessaire au routage (code de session + rôle).

const http = require('http')
const { WebSocketServer } = require('ws')

// Reverse port binding obligatoire sous Phusion Passenger (même contrainte que
// peer-server/server.js — voir ce fichier et docs/specs/webrtc-remote-scan.md, section
// "Déploiement du broker PeerJS sur o2switch") : ne jamais coder de port en dur
// ailleurs dans ce fichier.
if (typeof PhusionPassenger !== 'undefined') {
  PhusionPassenger.configure({ autoInstall: false })
}

// L'en-tête Origin d'une connexion WebSocket ne contient jamais de chemin (juste
// schéma + hôte + port) : un client servi depuis
// https://qcmcam.forge.apps.education.fr/qcmcam2 envoie l'Origin
// "https://qcmcam.forge.apps.education.fr", jamais le chemin "/qcmcam2" — c'est donc
// cette forme sans chemin qu'il faut lister ici, quelle que soute la sous-page exacte
// de qcmcam.net ou de la forge d'où provient la connexion.
const DEFAULT_ALLOWED_ORIGINS = 'https://qcmcam.net,https://qcmcam.forge.apps.education.fr'
const allowedOrigins = (process.env.QCMCAM_ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS)
  .split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0)

function isAllowedOrigin (origin) {
  return typeof origin === 'string' && allowedOrigins.includes(origin)
}

// Même alphabet/longueur que generateSessionCode() (scanProtocol.ts) en usage normal,
// mais volontairement un peu tolérant (4 à 10 caractères) : ce relais n'a pas besoin de
// connaître exactement le format app-side, seulement d'écarter les valeurs aberrantes
// avant de s'en servir comme clé de salle.
const CODE_PATTERN = /^[A-Z0-9]{4,10}$/

const ROLES = ['host', 'scanner']

// Une entrée par code de session, avec au plus un socket host et un socket scanner —
// même règle "un seul scanner à la fois" que hostSession() côté WebRTC
// (scanConnection.ts), pour un comportement cohérent quel que soit le transport actif.
const rooms = new Map()

function getOrCreateRoom (code) {
  let room = rooms.get(code)
  if (room === undefined) {
    room = { host: null, scanner: null }
    rooms.set(code, room)
  }
  return room
}

function peerOf (room, role) {
  return role === 'host' ? room.scanner : room.host
}

function setPeer (room, role, ws) {
  if (role === 'host') { room.host = ws } else { room.scanner = ws }
}

// Renvoie true seulement si ws était bien le socket actif de ce rôle au moment de
// l'appel — false pour un socket déjà remplacé (ex. ancien host fermé après reload,
// cf. "replaced-by-new-host" plus bas) : indispensable pour que closePeerToo() ne
// referme pas à tort le pair de la connexion qui a pris le relais.
function clearPeer (room, role, ws) {
  let removed = false
  if (role === 'host' && room.host === ws) { room.host = null; removed = true }
  if (role === 'scanner' && room.scanner === ws) { room.scanner = null; removed = true }
  if (room.host === null && room.scanner === null) rooms.delete(ws.qcmcamCode)
  return removed
}

// Taille max d'un message : les votes sont minuscules (quelques octets par élève, cf.
// spec), une limite basse suffit largement et évite qu'une connexion mal intentionnée
// n'utilise ce relais public pour transporter autre chose.
const MAX_PAYLOAD_BYTES = 8 * 1024

const HEARTBEAT_INTERVAL_MS = 20000
// Inactivité tolérée avant de considérer une socket morte et de la fermer (libération
// de la room, sinon un socket fantôme bloquerait tout nouveau scanner sur ce code).
//
// ATTENTION — ne JAMAIS revenir à un critère "pas de pong reçu au tick suivant" :
// constaté en conditions réelles sur o2switch (voir README.md, section Dépannage), le
// reverse proxy Apache/Passenger devant ce process n'achemine pas les frames de
// CONTRÔLE WebSocket (ping/pong) — pourtant répondues automatiquement par tout
// navigateur conforme. Un tel critère tuait donc toutes les connexions au bout de
// ~40 s (2 ticks), alors qu'elles étaient parfaitement saines : le client se croyait
// encore connecté et ses envois partaient dans le vide.
//
// Seules les frames de DONNÉES traversent ce proxy de façon fiable : la liveness se
// mesure donc sur l'activité applicative réelle. En usage normal, ScanLink
// (scanConnection.ts) envoie un ping applicatif toutes les 5 s — une connexion vivante
// génère donc du trafic bien avant ce délai.
const IDLE_TIMEOUT_MS = 120000

// Journal de diagnostic en mémoire, consultable via /debug — remplace l'accès aux logs
// serveur (cPanel Setup Node.js App) quand ils sont introuvables/inaccessibles.
// TEMPORAIRE : à retirer une fois le souci de relais élucidé. Volumineux à dessein
// (juste des métadonnées de routage, jamais le contenu d'un message).
const MAX_DEBUG_EVENTS = 30
const recentEvents = []
function logEvent (event) {
  recentEvents.push({ t: new Date().toISOString(), ...event })
  if (recentEvents.length > MAX_DEBUG_EVENTS) recentEvents.shift()
}

// Marqueur de version, renvoyé par /health : le seul moyen fiable de vérifier quelle
// version du code tourne réellement après un upload (l'outil Setup Node.js App exige un
// Restart explicite, facile à oublier — et un pid inchangé ne prouve rien à lui seul).
// À incrémenter à chaque modification déployée pendant une mise au point.
const SERVER_VERSION = 3
const startedAt = new Date().toISOString()

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    // pid + activeRooms : sert à diagnostiquer un déploiement Passenger qui ferait
    // tourner plusieurs processus de cette appli en parallèle (pool > 1). Dans ce cas,
    // les rooms vivent en mémoire par processus : un host et un scanner routés vers deux
    // processus différents ne se voient jamais (connexion OK des deux côtés, mais aucun
    // message ne passe) — pid différent entre deux requêtes /health rapprochées confirme
    // ce diagnostic. activeRooms ne renvoie jamais les codes eux-mêmes (juste un compte).
    res.end(JSON.stringify({ status: 'ok', version: SERVER_VERSION, startedAt, allowedOrigins, pid: process.pid, activeRooms: rooms.size }))
    return
  }
  if (req.method === 'GET' && req.url === '/debug') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ pid: process.pid, events: recentEvents }))
    return
  }
  res.writeHead(404)
  res.end()
})

const wss = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_PAYLOAD_BYTES,
  // Même précaution que peer-server/server.js : reverse proxy Apache/Passenger
  // o2switch peu fiable avec les frames WebSocket compressées en conditions réelles.
  perMessageDeflate: false
})

server.on('upgrade', (req, socket, head) => {
  const origin = req.headers.origin
  if (!isAllowedOrigin(origin)) {
    socket.destroy()
    return
  }

  const url = new URL(req.url, 'http://relay.invalid')
  const code = (url.searchParams.get('code') || '').toUpperCase()
  const role = url.searchParams.get('role')
  if (!CODE_PATTERN.test(code) || !ROLES.includes(role)) {
    socket.destroy()
    return
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req, { code, role })
  })
})

wss.on('connection', (ws, req, { code, role }) => {
  const room = getOrCreateRoom(code)
  ws.qcmcamCode = code
  ws.qcmcamRole = role
  ws.lastActivityAt = Date.now()

  const existing = role === 'host' ? room.host : room.scanner
  if (existing !== null) {
    if (role === 'scanner') {
      // Un seul scanner accepté à la fois (cf. hostSession(), scanConnection.ts) :
      // fermeture immédiate sans message, le téléphone rejeté interprète cette
      // fermeture quasi immédiate comme un refus, exactement comme côté WebRTC.
      logEvent({ kind: 'reject-duplicate-scanner', code, role })
      ws.close(4001, 'scanner-already-connected')
      return
    }
    // Un nouveau host avec le même code remplace l'ancien (rechargement de page côté
    // poste) plutôt que d'être rejeté : le poste est la seule source de vérité pour un
    // code donné, aucune ambiguïté à trancher côté relais.
    logEvent({ kind: 'replace-host', code })
    existing.close(4000, 'replaced-by-new-host')
  }
  setPeer(room, role, ws)
  logEvent({ kind: 'connected', code, role })

  // Pong natif : pris en compte s'il arrive, mais jamais exigé (cf. IDLE_TIMEOUT_MS).
  ws.on('pong', () => { ws.lastActivityAt = Date.now() })

  ws.on('message', (data, isBinary) => {
    ws.lastActivityAt = Date.now()
    const peer = peerOf(room, role)
    const peerOpen = peer !== null && peer.readyState === peer.OPEN
    logEvent({ kind: 'message', code, role, bytes: data.length, peerTrouve: peer !== null, peerOpen })
    if (peerOpen) {
      peer.send(data, { binary: isBinary })
    }
  })

  const closePeerToo = () => {
    logEvent({ kind: 'close-or-error', code, role })
    if (!clearPeer(room, role, ws)) return // déjà remplacé (nouveau host) : ne pas toucher au pair actuel
    const peer = peerOf(room, role)
    // La perte d'un des deux côtés rend l'autre inutile pour ce code : on le referme
    // tout de suite plutôt que d'attendre le timeout du heartbeat applicatif (13 s,
    // cf. ScanLink/scanConnection.ts) — reconnexion gérée de bout en bout côté client
    // comme pour le transport WebRTC.
    if (peer !== null && peer.readyState === peer.OPEN) {
      peer.close(4002, 'peer-disconnected')
    }
  }
  ws.on('close', closePeerToo)
  ws.on('error', closePeerToo)
})

// Ménage périodique : un socket mort sur un réseau mobile ne déclenche pas toujours
// d'événement 'close' de lui-même, et le laisser en place bloquerait la room (rejet à
// tort d'un nouveau scanner sur ce code). Seul critère de mort retenu : l'absence totale
// d'activité applicative depuis IDLE_TIMEOUT_MS — surtout PAS l'absence de pong, voir le
// commentaire de cette constante.
//
// Le ping natif reste envoyé en best-effort (s'il aboutit, le pong rafraîchit
// l'activité ; s'il est avalé par le proxy, rien de grave). À ne pas confondre avec les
// messages applicatifs `{ type: 'ping' }` de scanProtocol.ts, qui sont de simples frames
// de données relayées telles quelles, sans interprétation.
const heartbeat = setInterval(() => {
  const now = Date.now()
  wss.clients.forEach((ws) => {
    if (now - ws.lastActivityAt > IDLE_TIMEOUT_MS) {
      logEvent({ kind: 'idle-timeout', code: ws.qcmcamCode, role: ws.qcmcamRole })
      ws.terminate()
      return
    }
    ws.ping()
  })
}, HEARTBEAT_INTERVAL_MS)
wss.on('close', () => { clearInterval(heartbeat) })

const port = typeof PhusionPassenger !== 'undefined' ? 'passenger' : 3001
server.listen(port, () => {
  console.log('Relais WebSocket en écoute sur', port, '- origines autorisées :', allowedOrigins.join(', '))
})
