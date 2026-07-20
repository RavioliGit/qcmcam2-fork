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

// Reverse port binding obligatoire sous Phusion Passenger : Passenger intercepte
// l'appel à listen() et le remplace par une Unix Socket. Ne jamais coder de port en
// dur ailleurs dans ce fichier — c'est ce mot-clé qui doit être passé à listen().
if (typeof PhusionPassenger !== 'undefined') {
  PhusionPassenger.configure({ autoInstall: false })
}

// Configurable depuis l'outil "Setup Node.js App" (variable d'environnement) sans
// toucher au code — utile tant que le sous-domaine définitif du broker n'est pas
// encore choisi, ou pour tester depuis une autre origine (ex. localhost en dev).
const allowedOrigin = process.env.QCMCAM_ALLOWED_ORIGIN || 'https://q2.qcmcam.net'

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
  corsOptions: { origin: allowedOrigin }
})
app.use('/', peerServer)

// Vérification de vie simple, sans négociation WebRTC — voir README.md, test 1.
app.get('/health', (req, res) => {
  res.json({ status: 'ok', allowedOrigin })
})

const port = typeof PhusionPassenger !== 'undefined' ? 'passenger' : 3000
server.listen(port, () => {
  console.log('PeerServer en écoute sur', port, '- origine autorisée :', allowedOrigin)
})
