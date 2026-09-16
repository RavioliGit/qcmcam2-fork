<?php
/**
 * Distribue des identifiants TURN éphémères pour le scan par smartphone
 * (docs/deploiement-vps.md, docs/specs/webrtc-remote-scan.md).
 *
 * Pourquoi cet endpoint existe : le front de QCMCam est du JavaScript
 * public. Un identifiant TURN écrit en dur dans `peerServerConfig.ts`
 * serait donc lisible par n'importe qui, et le serveur coturn deviendrait
 * un relais ouvert — activement recherché et détourné pour faire transiter
 * du trafic arbitraire. Le secret partagé reste ici, côté serveur, et seuls
 * des identifiants à durée de vie courte sont exposés.
 *
 * Mécanisme (celui attendu par coturn en mode `use-auth-secret`, dit
 * « TURN REST API ») :
 *   username   = <horodatage d'expiration>:<étiquette>
 *   credential = base64( HMAC-SHA1( username, secret partagé ) )
 * coturn recalcule le même HMAC de son côté : aucun compte n'est créé, rien
 * n'est stocké, et l'identifiant cesse de fonctionner passé l'échéance.
 *
 * Le secret et la liste des URLs du serveur TURN vivent dans `turnconfig.php`,
 * jamais versionné (voir .gitignore de ce dossier) — se calquer sur
 * `turnconfig.example.php` pour le créer.
 *
 * API : GET (ou POST), en-tête `X-Requested-With` obligatoire.
 * Réponse : { "iceServers": [ { "urls": [...], "username": "...",
 *             "credential": "..." } ], "ttl": 3600 }
 * Le tableau `iceServers` est directement utilisable tel quel par WebRTC.
 */

// Même liste que nextcloud.php et scanrelay.php. L'absence d'en-tête Origin
// est légitime (appel same-origin) et ne doit jamais être refusée.
const ALLOWED_ORIGINS = [
    'https://q2.qcmcam.net',
    'https://qcmcam.net',
    'https://qcmcam.forge.apps.education.fr',
];

// Durée de validité des identifiants émis. Assez large pour couvrir une
// séance entière sans réémission, assez courte pour qu'un identifiant qui
// fuiterait ne serve pas longtemps.
const CREDENTIAL_TTL_SECONDS = 3600;

function fail(int $status, string $code, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['source' => 'turncredentials', 'code' => $code, 'error' => $message]);
    exit;
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($origin, ALLOWED_ORIGINS, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');
header('Access-Control-Max-Age: 600');
header('X-Content-Type-Options: nosniff');
// Chaque appel émet des identifiants datés : aucun cache intermédiaire ne
// doit resservir une réponse dont l'échéance est passée.
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($origin !== '' && !in_array($origin, ALLOWED_ORIGINS, true)) {
    fail(403, 'origin_not_allowed', 'Origine non autorisée.');
}

// Même garde anti-déclenchement aveugle que les autres scripts de ce
// dossier : un site tiers ne peut pas poser cet en-tête sans provoquer un
// prévol CORS, que le contrôle d'origine ci-dessus refuse.
if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === '') {
    fail(403, 'missing_marker_header', 'En-tête X-Requested-With requis.');
}

$configPath = __DIR__ . '/turnconfig.php';
if (!is_file($configPath)) {
    fail(500, 'missing_config', 'Configuration TURN absente sur ce serveur.');
}
$config = require $configPath;
$secret = is_array($config) ? (string) ($config['secret'] ?? '') : '';
$urls = is_array($config) ? ($config['urls'] ?? []) : [];
if ($secret === '' || !is_array($urls) || $urls === []) {
    fail(500, 'invalid_config', 'Configuration TURN incomplète.');
}

$expiry = time() + CREDENTIAL_TTL_SECONDS;
// L'étiquette après les deux-points n'identifie personne et coturn ne s'en
// sert pas pour authentifier (seul le HMAC compte) — mais c'est sur elle, et
// non sur le username complet, qu'il décompte `user-quota`
// (get_real_username() dans src/apps/relay/userdb.c). Une étiquette fixe
// ferait partager ce quota à tous les utilisateurs de l'appli : un seul poste
// et son smartphone (≈ 2 allocations par URL et par famille d'adresses)
// suffisent à l'épuiser, et toute séance suivante reçoit 486. D'où une
// étiquette aléatoire par émission.
$username = $expiry . ':qcmcam-' . bin2hex(random_bytes(6));
$credential = base64_encode(hash_hmac('sha1', $username, $secret, true));

header('Content-Type: application/json; charset=utf-8');
echo json_encode([
    'iceServers' => [[
        'urls' => array_values($urls),
        'username' => $username,
        'credential' => $credential,
    ]],
    'ttl' => CREDENTIAL_TTL_SECONDS,
]);
