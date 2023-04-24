import affichage from '../affichage.js'
import language from './language.js'
import utils from './utils.js'

declare const Peer: any
export const communication = {
  type: 'peerjs', // ou 'php'
  peerId: '',
  sessionId: '',
  intervalSession: 0,
  interval:0,
  stopSessionRequest: false,
  peer: new Peer(),
  start: () => {
    communication.peer = new Peer()
    communication.peer.on('open', function (id: string) {
      const peerId = id
      affichage.showQRCode(communication.peerId)
      communication.peer.on('connection', function (conn: any) {
        affichage.peerConnected()
        const peerConnexion = conn
        peerConnexion.on('data', function (data: any) {
          // usage des datas reçus
          // premier envoi : confirmation et envoi des infos de based
          if (data.connexion === 'paired') {
            affichage.connectedMessage()
            // confirmation de la connexion, on envoi les premiers datas
            const datas = communication.initialDatas()
            peerConnexion.send(datas)
          }
          // lecture des données...
          communication.traiteJSON(data)
        })
        function checkState (): void {
          const json = communication.updateState()
          answers.tests(false)
          if (!utils.isEmpty(json)) {
            peerConnexion.send(json)
          }
        }
        communication.interval = setInterval(checkState, 1633)
      })
    })
    communication.peer.on('error', function (err: string) {
      // peer = undefined;
      // en cas d'impossibilité d'utiliser peerjs, on utilise ajax
      if (err === 'browser-incompatible') {
        communication.loadSessionPhp()
      } else {
        utils.DOM.html('cameras-list', 'Erreur de connexion peerJS : ' + err)
      }
    })
    communication.peer.on('disconnected', function () {
      utils.DOM.html('cameras-list', language.dictionary.messages.deconnectionSmartphone)
      if (communication.interval)
        clearInterval(communication.interval)
      if (communication.peerId !== '') {
        console.log('Déconnexion, tentative de reconnexion')
        communication.peer.id = communication.peerId
        communication.peer._lastServerId = communication.peerId
        communication.peer.reconnect()
      }
    })
    communication.peer.on('close', function () {
      if (communication.interval)
        clearInterval(communication.interval)
      communication.peerId = ''
      communication.peerConnexion = null
      utils.DOM.html('cameras-list', language.dictionary.messages.connexionclosed)
    })
  },
  loadSessionPhp: function () {
    const reader = new XMLHttpRequest()
    reader.onload = function () {
      const rep = JSON.parse(reader.responseText)
      if (rep.connexion === "failed") {
        utils.DOM.html('lienqr', '<span class="text-red">' + language.dictionary.messages.connexionfailed + '</span>'
        return false
      }
      communication.sessionId = rep.id
      utils.DOM.class("btnportable", "w3-hide")
      utils.DOM.class("btnstopportable", "")
      communication.deporterScan();
    };
    reader.open("get", "sessionapp.php", true)
    reader.send()
  },
  stop: function () {
    if (communication.peerId !== '') {
      communication.peerConnexion.send({
        commande: "stop"
      })
      communication.peer.destroy()
    } else {
      communication.stopSessionRequest = true
    }
    utils.DOM.class("btnportable", "")
    utils.DOM.class("btnstopportable", "w3-hide")
  },
  getSessionPhpData: function () {
    var json = communication.updateState()
    var reader = new XMLHttpRequest()
    reader.onload = function () {
      if (reader.responseText !== "") {
        // on sépare les lignes de réponse
        var lignesjson = reader.responseText.split("\n")
        for (var i = 0; i < lignesjson.length; i++) {
          if (lignesjson[i] !== '') {
            communication.traiteJSON(lignesjson[i])
          }
        }
      }
      // en cas de demande d'arrêt de la session on arrête l'échange de données avec le serveur
      if (communication.stopSessionRequest === true) {
        communication.stopSessionRequest = false
        communication.intervalSession = 0
        return
      }
      communication.intervalSession = setTimeout(communication.getSessionData, 2333)
    }
    reader.open("get", "sessionapp.php?s=" + communication.sessionId + "&json=" + JSON.stringify(json), true)
    reader.send()
  },
  updateState(){

  },
  getSessionData(){
    
  }
}
