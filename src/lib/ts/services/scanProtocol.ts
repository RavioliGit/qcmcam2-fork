// Protocole de messages JSON versionné entre le poste et le téléphone-scanner — voir
// docs/specs/webrtc-remote-scan.md, section "Protocole de messages". Le poste est la
// source de vérité : il envoie `session` au début de chaque question, le téléphone
// répond par des `votes` incrémentaux (uniquement les votes nouvellement validés par
// son propre accumulateur local), heartbeat `ping`/`pong` des deux côtés.

import { isArucoSet, type ArucoSet } from './arucoSet'

export type AnswerLetter = 'A' | 'B' | 'C' | 'D'

export interface HelloMessage { v: 1, type: 'hello', role: 'scanner' }
// multipleAnswerMode : pas un contenu de QCM (aucune question/réponse transmise, cf.
// spec section Sécurité), juste le réglage nécessaire pour que l'accumulateur Votes
// du téléphone applique les mêmes règles de validation (réponse unique vs multiple)
// que celui du poste — indispensable pour que setAnswer() (votes.ts) se comporte
// correctement côté téléphone, la spec ne le précisait pas explicitement.
// changeOpinion : reflète $config.changeOpinion (store.ts) — indispensable pour que
// l'accumulateur Votes du téléphone applique la même règle de changement d'avis que
// celui du poste (cf. Votes.setAnswer, votes.ts) ; sans ce champ, le téléphone
// acceptait toujours un changement de vote localement (valeur codée en dur) même
// quand l'enseignant l'a désactivé, ce que le poste finissait certes par rejeter à
// la réception mais de façon incohérente avec ce que le téléphone affichait/traitait.
// arucoSet : jeu de cartes (QCMCam ou live-quiz, cf. arucoSet.ts) choisi sur le poste. Le
// téléphone est un autre navigateur, donc un autre localStorage : sans ce champ il
// détecterait avec son propre réglage et ne lirait aucune carte du poste si les deux
// divergent. Optionnel : un poste plus ancien ne l'envoie pas, le téléphone garde alors
// son jeu.
export interface SessionMessage { v: 1, type: 'session', expectedIds: number[], question: number, multipleAnswerMode: boolean, changeOpinion: boolean, arucoSet?: ArucoSet }
export interface VotesMessage { v: 1, type: 'votes', question: number, votes: Record<number, AnswerLetter> }
export interface SessionEndMessage { v: 1, type: 'sessionEnd', question: number }
export interface PingMessage { v: 1, type: 'ping' }
export interface PongMessage { v: 1, type: 'pong' }

// Télécommande depuis le téléphone (spec : le poste reste la seule source de vérité,
// mais rien n'empêche le scanner de déclencher les mêmes actions que les boutons du
// poste, cf CLAUDE.md) — toujours relative au côté ('' / '0') sur lequel ce téléphone
// est appairé, jamais transmis explicitement puisque hostSession()/startScanSession()
// connaît déjà ce côté par construction (une session de scan par côté).
// 'start' : lance le diaporama depuis le téléphone (cf CLAUDE.md) — envoyé avant que
// la moindre question existe, donc traité différemment des trois autres côté poste
// (appelle startQCM() plutôt qu'une des fonctions déjà en cours de session).
// 'prev' : revient sur la question précédente pour remontrer ses résultats,
// géré à la fois par le sondage anonyme et le diaporama classique (cf
// Show.svelte, previousQuestion) — un poste plus ancien qu'un téléphone qui
// l'envoie ignore simplement la commande (switch non exhaustif sur command).
// 'showGoodAnswers'/'showAnswers' : bascule sur le poste les mêmes toggles que
// les boutons #btn-showGoodAnswers/#btn-showAnswers (statistiques par élève,
// cf ShowPlay.svelte) — pas #btn-slide-goodAnswer (= 'goodAnswer' ci-dessus,
// révèle la bonne réponse sur la diapo elle-même, autre fonction).
// [fork Primaria] 'stopTimer' : detiene la cuenta atrás de la diapositiva actual.
export type ScanCommand = 'next' | 'stats' | 'goodAnswer' | 'start' | 'prev' | 'showGoodAnswers' | 'showAnswers' | 'stopTimer'
export interface CommandMessage { v: 1, type: 'command', command: ScanCommand }
// Réponse à 'start' quand startQCM() a refusé de démarrer (aucun QCM sélectionné, trop
// de groupes, groupe sans sous-groupes en duel...) : le poste se contente aujourd'hui
// d'un alert() natif pour ces cas côté ShowSettings.svelte/Show.svelte, invisible à un
// professeur qui a déjà le nez sur son téléphone au fond de la salle (cf Show.svelte,
// msg.command === 'start') — ce message lui donne un retour là où il regarde vraiment.
export interface CommandFailedMessage { v: 1, type: 'commandFailed' }

export type ScanMessage =
  | HelloMessage
  | SessionMessage
  | VotesMessage
  | SessionEndMessage
  | PingMessage
  | PongMessage
  | CommandMessage
  | CommandFailedMessage

const ANSWER_LETTERS: AnswerLetter[] = ['A', 'B', 'C', 'D']

function isAnswerLetter (value: unknown): value is AnswerLetter {
  return typeof value === 'string' && (ANSWER_LETTERS as string[]).includes(value)
}

function isVotesRecord (value: unknown): value is Record<number, AnswerLetter> {
  if (value === null || typeof value !== 'object') return false
  return Object.values(value as Record<string, unknown>).every(isAnswerLetter)
}

// Un seul point de vérité pour reconnaître un message du protocole avant de lui faire
// confiance — un message reçu d'un pair distant ne doit jamais être traité sans être
// passé par cette garde, exactement comme isView()/isAction() pour le routage
// (navigation.ts) : jamais de `as ScanMessage` en aval.
export function isScanMessage (obj: unknown): obj is ScanMessage {
  if (obj === null || typeof obj !== 'object') return false
  const msg = obj as Record<string, unknown>
  if (msg.v !== 1 || typeof msg.type !== 'string') return false
  switch (msg.type) {
    case 'hello':
      return msg.role === 'scanner'
    case 'session':
      return Array.isArray(msg.expectedIds) && msg.expectedIds.every((id) => typeof id === 'number') &&
        typeof msg.question === 'number' && typeof msg.multipleAnswerMode === 'boolean' &&
        typeof msg.changeOpinion === 'boolean' &&
        (msg.arucoSet === undefined || isArucoSet(msg.arucoSet))
    case 'votes':
      return typeof msg.question === 'number' && isVotesRecord(msg.votes)
    case 'sessionEnd':
      return typeof msg.question === 'number'
    case 'command':
      return msg.command === 'next' || msg.command === 'stats' || msg.command === 'goodAnswer' ||
        msg.command === 'start' || msg.command === 'prev' ||
        msg.command === 'showGoodAnswers' || msg.command === 'showAnswers' || msg.command === 'stopTimer'
    case 'ping':
    case 'pong':
    case 'commandFailed':
      return true
    default:
      return false
  }
}

const SESSION_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // sans caractères ambigus (0/O, 1/I/L)
const SESSION_CODE_LENGTH = 6

// Code court affiché en clair sous le QR (saisie manuelle possible) — voir spec,
// section "Appairage", point 1. Même alphabet que peer-server/test/index.html pour
// rester cohérent avec ce qui a déjà été vérifié manuellement.
export function generateSessionCode (): string {
  let code = ''
  for (let i = 0; i < SESSION_CODE_LENGTH; i++) {
    code += SESSION_CODE_ALPHABET[Math.floor(Math.random() * SESSION_CODE_ALPHABET.length)]
  }
  return code
}
