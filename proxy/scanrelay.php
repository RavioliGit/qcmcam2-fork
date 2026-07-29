<?php
/**
 * Relais de secours en polling HTTP pour le scan des cartes par smartphone
 * (docs/specs/webrtc-remote-scan.md, section « Fallback si le P2P échoue »).
 *
 * Boîte aux lettres éphémère entre le poste (rôle « host ») et le téléphone
 * (rôle « scanner »), appairés par un code de session — le même que celui
 * affiché en QR par le poste. Chaque camp dépose les messages destinés à
 * l'autre et relève les siens dans un seul et même appel (action « sync »),
 * ce qui tient tout le dialogue en une requête par cycle de polling.
 *
 * Pourquoi ce relais existe, alors que peer-server/ et ws-relay/ sont déjà
 * écrits : l'hébergement o2switch de qcmcam.net accepte l'upgrade WebSocket
 * mais n'achemine AUCUNE frame de données, puis coupe la connexion (mesuré
 * le 29/07/2026, voir l'encadré de statut en tête de ws-relay/README.md).
 * Les deux transports WebSocket y sont donc inexploitables. Le présent
 * fichier passe par du HTTP classique, seul mécanisme qui fonctionne de
 * façon fiable ici — comme le prouve nextcloud.php, dont ce script reprend
 * les conventions (liste blanche d'origines, exigence X-Requested-With,
 * aucune dépendance à cURL).
 *
 * Le contenu des messages n'est jamais interprété : ce script ne connaît
 * pas le protocole applicatif (src/lib/ts/services/scanProtocol.ts), il ne
 * fait que transporter des objets JSON opaques. Aucun contenu de QCM n'y
 * transite (seuls les ids de cartes attendus, le numéro de question et les
 * votes, cf. la section Sécurité de la spec). Rien n'est journalisé, et le
 * stockage est temporaire, purgé automatiquement.
 *
 * API : POST avec corps JSON
 *   { "action": "sync", "code": "ABC123", "role": "host"|"scanner",
 *     "clientId": "...", "since": 0, "messages": [ ... ] }
 * Réponse :
 *   { "ok": true, "since": 12, "messages": [ ... ],
 *     "peerPresent": true, "serverTime": 1234567890 }
 *
 * Le POST (plutôt qu'un GET paramétré) évite que les codes de session ne
 * se retrouvent dans les logs d'accès du serveur, qui ne journalisent que
 * la méthode et l'URL, jamais le corps.
 */

// Origines autorisées en contexte cross-origin — même liste que
// nextcloud.php. Ce fichier est déployé tel quel en production : n'y
// ajouter que des origines de production. L'absence d'en-tête Origin est
// légitime (appel same-origin depuis q2.qcmcam.net) et ne doit jamais être
// refusée, cf. le commentaire détaillé de nextcloud.php.
const ALLOWED_ORIGINS = [
    'https://q2.qcmcam.net',
    'https://qcmcam.net',
    'https://qcmcam.forge.apps.education.fr',
];

// Format d'un code de session : volontairement un peu plus tolérant que
// generateSessionCode() (scanProtocol.ts, 6 caractères d'un alphabet sans
// ambiguïté) — ce relais n'a pas besoin de connaître le format exact côté
// application, seulement d'écarter les valeurs aberrantes avant de s'en
// servir pour construire un nom de fichier.
const CODE_PATTERN = '/^[A-Z0-9]{4,10}$/';

const ROLES = ['host', 'scanner'];

// Un message de vote pèse quelques dizaines d'octets ; ces plafonds sont
// donc très larges pour l'usage réel, et servent surtout à empêcher qu'un
// tiers ne détourne ce relais public pour transporter autre chose.
const MAX_BODY_BYTES = 64 * 1024;
const MAX_MESSAGES_PER_REQUEST = 50;
const MAX_MESSAGES_STORED = 500;

// Durée de vie d'un message non relevé. Large devant l'intervalle de
// polling (1 s côté client) : un téléphone momentanément en veille ou sur
// un réseau capricieux doit pouvoir rattraper son retard sans rien perdre.
const MESSAGE_TTL_SECONDS = 120;

// Au-delà, le pair est considéré absent (`peerPresent: false`). Cohérent
// avec le watchdog de ScanLink (13 s, scanConnection.ts).
const PEER_TIMEOUT_SECONDS = 15;

// Une session entière est effacée après ce délai sans le moindre appel —
// un cours dure moins que ça, et plus rien ne doit subsister ensuite.
const SESSION_TTL_SECONDS = 3600;

const FILE_PREFIX = 'qcmcam-scan-';

function sendCorsHeaders(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if (in_array($origin, ALLOWED_ORIGINS, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Methods: POST, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');
    header('Access-Control-Max-Age: 600');
    header('X-Content-Type-Options: nosniff');
    // Réponses strictement propres à l'instant de l'appel : aucun cache
    // intermédiaire ne doit servir une file de messages déjà relevée.
    header('Cache-Control: no-store');
}

function fail(int $status, string $code, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    // "source":"relay" distingue sans ambiguïté un refus de ce script
    // d'une erreur venue d'ailleurs (même convention que nextcloud.php).
    echo json_encode(['source' => 'relay', 'code' => $code, 'error' => $message]);
    exit;
}

function respond(array $payload): void
{
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload);
    exit;
}

function storageDir(): string
{
    // Répertoire temporaire du compte d'hébergement : hors du document
    // root public, donc jamais servi directement, et déjà soumis au
    // ménage périodique du système.
    return sys_get_temp_dir();
}

function sessionFilePath(string $code): string
{
    return storageDir() . DIRECTORY_SEPARATOR . FILE_PREFIX . $code . '.json';
}

/**
 * Efface les sessions abandonnées. Déclenché au hasard (environ une requête
 * sur vingt) plutôt qu'à chaque appel : le balayage d'un répertoire coûte
 * bien plus cher que le traitement d'un sync, et rien n'exige une purge à
 * la seconde près.
 */
function purgeExpiredSessions(): void
{
    $pattern = storageDir() . DIRECTORY_SEPARATOR . FILE_PREFIX . '*.json';
    $now = time();
    foreach (glob($pattern) ?: [] as $file) {
        $mtime = @filemtime($file);
        if ($mtime !== false && $now - $mtime > SESSION_TTL_SECONDS) {
            @unlink($file);
        }
    }
}

function emptySession(): array
{
    return [
        'seq' => 0,
        'roles' => [],
        'messages' => [],
    ];
}

sendCorsHeaders();

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? '';

// Prévol CORS : répondre avant tout autre contrôle (il ne porte ni en-tête
// applicatif ni corps).
if ($requestMethod === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array($origin, ALLOWED_ORIGINS, true)) {
    fail(403, 'origin_not_allowed', 'Origine non autorisée.');
}

// Même garde anti-déclenchement aveugle que nextcloud.php : un site tiers
// ne peut pas poser cet en-tête sans provoquer un prévol CORS, que le
// contrôle d'origine ci-dessus refuse.
if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === '') {
    fail(403, 'missing_marker_header', 'En-tête X-Requested-With requis.');
}

if ($requestMethod !== 'POST') {
    fail(405, 'http_method_not_allowed', 'Méthode non autorisée (POST attendu).');
}

$rawBody = file_get_contents('php://input');
if ($rawBody === false) {
    fail(400, 'unreadable_body', 'Corps de requête illisible.');
}
if (strlen($rawBody) > MAX_BODY_BYTES) {
    fail(413, 'body_too_large', 'Corps de requête trop volumineux.');
}

$params = json_decode((string) $rawBody, true);
if (!is_array($params)) {
    fail(400, 'invalid_json', 'Corps JSON invalide.');
}

// Second décodage, en objets cette fois, uniquement pour les messages à
// transporter. Indispensable pour ne rien déformer : décodé en tableau
// associatif, un objet JSON dont les clés sont « 0 », « 1 »… devient un
// tableau PHP séquentiel, que json_encode réécrit ensuite en tableau JSON.
// Le champ `votes` du protocole (Record<markerId, lettre>, scanProtocol.ts)
// tombe exactement dans ce cas : {"0":"A"} ressortait en ["A"]. Ce relais
// ne doit jamais réinterpréter ce qu'il transporte.
$paramsAsObjects = json_decode((string) $rawBody, false);
$incomingRaw = is_object($paramsAsObjects) ? ($paramsAsObjects->messages ?? []) : [];

$action = (string) ($params['action'] ?? '');
$code = strtoupper((string) ($params['code'] ?? ''));
$role = (string) ($params['role'] ?? '');
$clientId = (string) ($params['clientId'] ?? '');
$since = (int) ($params['since'] ?? 0);

if ($action !== 'sync') {
    fail(400, 'unknown_action', 'Action inconnue (sync attendu).');
}
if (preg_match(CODE_PATTERN, $code) !== 1) {
    fail(400, 'invalid_code', 'Code de session invalide.');
}
if (!in_array($role, ROLES, true)) {
    fail(400, 'invalid_role', 'Rôle invalide (host ou scanner attendu).');
}
if (preg_match('/^[A-Za-z0-9-]{1,64}$/', $clientId) !== 1) {
    fail(400, 'invalid_client_id', 'Identifiant de client invalide.');
}
// Contrôlé sur la version décodée en objets : là, un tableau JSON reste un
// tableau PHP et un objet JSON devient un stdClass, ce qui permet d'exiger
// réellement un tableau (décodé en associatif, les deux seraient des array).
if (!is_array($incomingRaw)) {
    fail(400, 'invalid_messages', 'Champ messages invalide (tableau attendu).');
}
if (count($incomingRaw) > MAX_MESSAGES_PER_REQUEST) {
    fail(413, 'too_many_messages', 'Trop de messages dans une seule requête.');
}
if ($since < 0) {
    $since = 0;
}

if (random_int(1, 20) === 1) {
    purgeExpiredSessions();
}

$peerRole = $role === 'host' ? 'scanner' : 'host';
$path = sessionFilePath($code);
$now = time();

// Ouverture en c+ : crée le fichier au besoin sans le tronquer, et permet
// lecture puis réécriture sous le même verrou. Le verrou exclusif couvre
// tout le cycle lire/modifier/écrire — deux clients synchronisent en
// parallèle sur la même session, une lecture-modification-écriture non
// atomique perdrait des messages.
$handle = @fopen($path, 'c+');
if ($handle === false) {
    fail(500, 'storage_unavailable', 'Stockage temporaire indisponible.');
}
if (!flock($handle, LOCK_EX)) {
    fclose($handle);
    fail(500, 'lock_failed', 'Verrouillage du stockage impossible.');
}

$existing = stream_get_contents($handle);
$session = json_decode((string) $existing, true);
if (!is_array($session) || !isset($session['seq'], $session['messages'], $session['roles'])) {
    $session = emptySession();
}

// Un seul scanner à la fois (spec, section Sécurité — même règle que
// hostSession() côté WebRTC et que ws-relay/). Un scanner déjà enregistré
// et vu récemment interdit la place à un autre appareil ; passé le délai
// de présence, la place se libère d'elle-même, ce qui permet à un
// téléphone qui a perdu le réseau de revenir sans blocage.
$peerEntry = $session['roles'][$role] ?? null;
if (
    $role === 'scanner'
    && is_array($peerEntry)
    && ($peerEntry['clientId'] ?? '') !== $clientId
    && $now - (int) ($peerEntry['lastSeenAt'] ?? 0) < PEER_TIMEOUT_SECONDS
) {
    flock($handle, LOCK_UN);
    fclose($handle);
    fail(409, 'scanner_already_connected', 'Un autre scanner est déjà connecté à cette session.');
}

// Un nouveau host prend toujours la place de l'ancien (rechargement de la
// page côté poste) : le poste est la seule source de vérité pour un code
// donné, il n'y a aucune ambiguïté à trancher ici.
$session['roles'][$role] = ['clientId' => $clientId, 'lastSeenAt' => $now];

// Dépôt des messages destinés au pair. Chacun est conservé sous forme de
// chaîne JSON brute, jamais d'arborescence PHP : c'est ce qui garantit
// qu'il ressortira strictement identique à l'entrée, y compris après le
// cycle d'écriture/relecture du fichier de session (cf. le commentaire du
// second décodage plus haut). Le contenu n'est ni inspecté ni validé : le
// protocole applicatif est la seule affaire des deux extrémités, qui
// valident déjà tout ce qu'elles reçoivent (isScanMessage,
// scanProtocol.ts).
foreach ($incomingRaw as $message) {
    $dataJson = json_encode($message);
    if ($dataJson === false) {
        continue;
    }
    $session['seq']++;
    $session['messages'][] = [
        'seq' => $session['seq'],
        'to' => $peerRole,
        'at' => $now,
        'data' => $dataJson,
    ];
}

// Ménage : d'abord les messages périmés, puis un plafond dur sur ce qui
// reste. Sans ce plafond, un pair absent laisserait la file grossir sans
// fin (le poste continue d'émettre même sans téléphone en face).
$session['messages'] = array_values(array_filter(
    $session['messages'],
    static fn ($m) => $now - (int) ($m['at'] ?? 0) <= MESSAGE_TTL_SECONDS
));
if (count($session['messages']) > MAX_MESSAGES_STORED) {
    $session['messages'] = array_slice($session['messages'], -MAX_MESSAGES_STORED);
}

// Relève : uniquement ce qui est destiné à l'appelant et postérieur à son
// curseur. Les messages ne sont pas supprimés à la lecture — le curseur
// suffit, et cela laisse une requête perdue (réseau mobile) être rejouée
// sans perte tant que le TTL n'est pas écoulé.
$outgoing = [];
$cursor = $since;
foreach ($session['messages'] as $message) {
    if (($message['to'] ?? '') !== $role) {
        continue;
    }
    $seq = (int) ($message['seq'] ?? 0);
    if ($seq <= $since) {
        continue;
    }
    // Retour en objet (et non en tableau associatif) pour que le
    // ré-encodage final restitue exactement la forme d'origine.
    $decoded = json_decode((string) ($message['data'] ?? 'null'), false);
    if ($decoded === null) {
        continue;
    }
    $outgoing[] = $decoded;
    if ($seq > $cursor) {
        $cursor = $seq;
    }
}

$encoded = json_encode($session);
if ($encoded === false) {
    flock($handle, LOCK_UN);
    fclose($handle);
    fail(500, 'encode_failed', 'Sérialisation de la session impossible.');
}
ftruncate($handle, 0);
rewind($handle);
fwrite($handle, $encoded);
fflush($handle);
flock($handle, LOCK_UN);
fclose($handle);

$peerSeenAt = (int) ($session['roles'][$peerRole]['lastSeenAt'] ?? 0);

respond([
    'ok' => true,
    'since' => $cursor,
    'messages' => $outgoing,
    'peerPresent' => $peerSeenAt > 0 && $now - $peerSeenAt < PEER_TIMEOUT_SECONDS,
    'serverTime' => $now,
]);
