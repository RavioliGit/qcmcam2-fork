// Configuration centralisée du broker PeerJS et des serveurs ICE — voir
// docs/specs/webrtc-remote-scan.md, section "Appairage" (point 4) et "Évolution
// future : ajout d'un serveur TURN". Seul endroit à modifier pour changer de broker
// ou ajouter un TURN plus tard ; aucun autre fichier ne doit connaître ces valeurs
// directement.
//
// ATTENTION — broker temporaire : le broker auto-hébergé prévu par la spec
// (peer-server/, sur o2switch) est déployé mais ses connexions WebSocket sont
// bloquées/corrompues par l'infrastructure o2switch (confirmé : le même code
// fonctionne parfaitement testé en direct, hors o2switch — voir peer-server/README.md,
// section Dépannage, et le ticket support en cours). En attendant une résolution,
// c'est le broker public de test PeerJS (0.peerjs.com) qui est utilisé ici — à
// remplacer par le broker auto-hébergé dès que le blocage o2switch est levé, en ne
// modifiant que cet objet.

export interface PeerBrokerConfig {
  host: string
  port: number
  path: string
  secure: boolean
}

export const peerBrokerConfig: PeerBrokerConfig = {
  host: '0.peerjs.com',
  port: 443,
  path: '/',
  secure: true
}

// STUN publics Google en v1 (pas de TURN — cf. spec, "Pas de serveur TURN dans cette
// v1"). Ajouter une entrée { urls: 'turn:...', username, credential } ici suffira le
// jour où un TURN sera disponible — aucune autre partie du code ne doit savoir s'il y
// en a un ou non.
export const iceServers: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
]

// Préfixe des identifiants enregistrés auprès du broker (le poste s'enregistre sous
// PEER_ID_PREFIX + code de session) — évite toute collision avec d'autres usages du
// même broker public partagé pendant la période de transition.
export const PEER_ID_PREFIX = 'qcmcam-'
