// Broker de signalisation PeerJS auto-hébergé — voir docs/specs/webrtc-remote-scan.md
// (section "Déploiement du broker PeerJS sur o2switch") pour le détail des contraintes
// respectées ici, et peer-server/README.md pour la procédure de déploiement.
//
// Ne relaie AUCUN flux média (webcam/téléphone) : uniquement le signalement WebRTC
// (échange de petits messages SDP/ICE) pour que les deux navigateurs négocient un
// DataChannel direct. Ne stocke rien, ne journalise aucun contenu de message.

const express = require('express')
const http = require('http')
const { ExpressPeerServer } = require('peer')
const { WebSocketServer } = require('ws')

// Reverse port binding obligatoire sous Phusion Passenger : Passenger intercepte
// l'appel à listen() et le remplace par une Unix Socket. Ne jamais coder de port en
// dur ailleurs dans ce fichier — c'est ce mot-clé qui doit être passé à listen().
if (typeof PhusionPassenger !== 'undefined') {
  PhusionPassenger.configure({ autoInstall: false })
}

// Configurable par variable d'environnement (unité systemd sur un VPS, outil "Setup
// Node.js App" sur o2switch) sans toucher au code — utile tant que le sous-domaine
// définitif du broker n'est pas figé, ou pour tester depuis une autre origine (ex.
// localhost en dev).
//
// Liste d'origines séparées par des virgules, et non plus une seule : le front est
// servi depuis plusieurs origines légitimes (qcmcam.net, q2.qcmcam.net, et la forge
// Apps Éducation qui héberge une copie du site) — même liste que ws-relay/server.js et
// proxy/nextcloud.php. QCMCAM_ALLOWED_ORIGIN (au singulier) reste accepté pour ne pas
// casser un déploiement existant configuré avec l'ancien nom.
const DEFAULT_ALLOWED_ORIGINS = 'https://q2.qcmcam.net,https://qcmcam.net,https://qcmcam.forge.apps.education.fr'
const allowedOrigins = (
  process.env.QCMCAM_ALLOWED_ORIGINS || process.env.QCMCAM_ALLOWED_ORIGIN || DEFAULT_ALLOWED_ORIGINS
)
  .split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0)

const app = express()
// C'est CE http.Server (créé par nous) qui doit appeler listen(port) avec le mot-clé
// Passenger ci-dessous — jamais le PeerServer() autonome du paquet `peer`, qui gère
// son propre listen() interne avec un port numérique classique.
const server = http.createServer(app)

const peerServer = ExpressPeerServer(server, {
  path: '/',
  allow_discovery: false,
  // Passenger fait office de reverse proxy HTTPS devant ce process : sans ça, le
  // serveur PeerJS se croit en HTTP brut et négocie mal ses propres URLs internes.
  proxied: true,
  corsOptions: { origin: allowedOrigins },
  // Compression WebSocket (permessage-deflate) désactivée : constaté en test réel
  // sur l'hébergement o2switch, le reverse proxy Apache/Passenger devant ce process
  // ne relaie pas les frames WebSocket compressées de façon transparente — Chromium
  // rejette la connexion juste après l'ouverture ("reserved bits are on", une frame
  // WS corrompue), Firefox reste connecté mais les messages ne passent pas
  // correctement (l'appairage échoue silencieusement). Retirer la compression élimine
  // cette source de corruption ; le volume de données échangées ici (petits messages
  // SDP/ICE) ne justifie de toute façon pas une compression.
  createWebSocketServer: (options) => new WebSocketServer({ ...options, perMessageDeflate: false })
})
app.use('/', peerServer)

// Vérification de vie simple, sans négociation WebRTC — voir README.md, test 1.
app.get('/health', (req, res) => {
  res.json({ status: 'ok', allowedOrigins })
})

// Sous Passenger (o2switch), le mot-clé spécial est obligatoire (cf. plus haut).
// Ailleurs (VPS avec systemd derrière un reverse proxy nginx), le port vient de
// l'environnement, avec 3000 comme valeur par défaut.
const port = typeof PhusionPassenger !== 'undefined'
  ? 'passenger'
  : Number(process.env.PORT || 3000)
// Écoute limitée à la boucle locale hors Passenger : le broker n'est jamais exposé
// directement à Internet, c'est nginx qui termine le TLS et relaie vers lui. Sans ça,
// le port 3000 serait joignable en clair depuis l'extérieur, contournant à la fois le
// chiffrement et le contrôle d'origine du reverse proxy.
const host = typeof PhusionPassenger !== 'undefined' ? undefined : (process.env.HOST || '127.0.0.1')
const listenArgs = host === undefined ? [port] : [port, host]
server.listen(...listenArgs, () => {
  console.log('PeerServer en écoute sur', host ?? 'passenger', port, '- origines autorisées :', allowedOrigins.join(', '))
})
