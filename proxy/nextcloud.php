<?php
/**
 * Proxy WebDAV en lecture seule pour la bibliothèque commune de QCM Nextcloud.
 *
 * Relaie des requêtes PROPFIND (profondeur 1) et GET vers
 * https://<instance>/public.php/webdav/<chemin> d'un partage public
 * Nextcloud, avec l'authentification Basic (jeton de partage en nom
 * d'utilisateur, mot de passe vide) reconstruite ici pour ne jamais
 * exposer le jeton dans le navigateur au-delà de ce qui est nécessaire.
 *
 * Aucune écriture, aucun log du contenu ou des jetons, aucune donnée
 * stockée : passage strict. Voir docs/specs/nextcloud-library.md.
 *
 * Requiert `allow_url_fopen` (activé par défaut sur la plupart des
 * hébergements mutualisés) — n'utilise volontairement pas l'extension
 * cURL, dont la disponibilité sur l'hébergement qcmcam.net n'est pas
 * garantie.
 */

// Liste blanche des instances Nextcloud autorisées : uniquement
// Apps Éducation, pour ne pas devenir un proxy ouvert.
const ALLOWED_INSTANCE_PATTERN = '/^([a-z0-9-]+\.)*apps\.education\.fr$/i';

// Origines autorisées à appeler ce proxy en CORS.
const ALLOWED_ORIGINS = [
    'https://q2.qcmcam.net',
    'http://localhost:5173',
];

const ALLOWED_METHODS = ['PROPFIND', 'GET'];
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 Mo
const UPSTREAM_TIMEOUT_SECONDS = 10;

function sendCorsHeaders(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if (in_array($origin, ALLOWED_ORIGINS, true)) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Vary: Origin');
    }
    header('Access-Control-Allow-Methods: GET, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type');
    header('Access-Control-Max-Age: 600');
}

function fail(int $status, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $message]);
    exit;
}

sendCorsHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    fail(405, 'Méthode non autorisée.');
}

$davMethod = strtoupper((string) ($_GET['method'] ?? ''));
$instance = (string) ($_GET['instance'] ?? '');
$token = (string) ($_GET['token'] ?? '');
$path = (string) ($_GET['path'] ?? '');

if (!in_array($davMethod, ALLOWED_METHODS, true)) {
    fail(400, 'Méthode WebDAV non autorisée.');
}

if ($instance === '' || preg_match(ALLOWED_INSTANCE_PATTERN, $instance) !== 1) {
    fail(403, 'Instance non autorisée.');
}

if ($token === '' || preg_match('/^[A-Za-z0-9]+$/', $token) !== 1) {
    fail(400, 'Jeton de partage invalide.');
}

// Empêche toute traversée de chemin ; chaque segment est réencodé
// individuellement pour former une URL sûre.
$segments = array_filter(explode('/', $path), static fn ($s) => $s !== '' && $s !== '.' && $s !== '..');
$encodedPath = implode('/', array_map('rawurlencode', $segments));

$targetUrl = 'https://' . $instance . '/public.php/webdav/' . $encodedPath;

$headers = [
    'Authorization: Basic ' . base64_encode($token . ':'),
    'User-Agent: QCMCam2-NextcloudProxy/1.0',
];

$requestBody = null;
if ($davMethod === 'PROPFIND') {
    $headers[] = 'Depth: 1';
    $headers[] = 'Content-Type: text/xml; charset=utf-8';
    $requestBody = <<<XML
<?xml version="1.0" encoding="utf-8" ?>
<d:propfind xmlns:d="DAV:">
  <d:prop>
    <d:displayname/>
    <d:getcontentlength/>
    <d:getlastmodified/>
    <d:resourcetype/>
  </d:prop>
</d:propfind>
XML;
}

$contextOptions = [
    'http' => [
        'method' => $davMethod,
        'header' => implode("\r\n", $headers),
        'timeout' => UPSTREAM_TIMEOUT_SECONDS,
        'ignore_errors' => true, // conserve le corps même sur 4xx/5xx pour relayer le vrai statut
        'protocol_version' => 1.1,
    ],
    'ssl' => [
        'verify_peer' => true,
        'verify_peer_name' => true,
    ],
];
if ($requestBody !== null) {
    $contextOptions['http']['content'] = $requestBody;
}

$context = stream_context_create($contextOptions);

// Cap dur : n'accepte jamais plus de MAX_RESPONSE_BYTES depuis l'amont.
$body = @file_get_contents($targetUrl, false, $context, 0, MAX_RESPONSE_BYTES);

if ($body === false) {
    fail(502, 'Le partage Nextcloud est injoignable.');
}

$upstreamStatus = 502;
$upstreamContentType = null;
foreach ($http_response_header ?? [] as $headerLine) {
    if (preg_match('#^HTTP/\S+\s+(\d{3})#', $headerLine, $m) === 1) {
        $upstreamStatus = (int) $m[1];
    } elseif (stripos($headerLine, 'Content-Type:') === 0) {
        $upstreamContentType = trim(substr($headerLine, strlen('Content-Type:')));
    }
}

http_response_code($upstreamStatus);
header('Content-Type: ' . ($upstreamContentType ?? 'application/octet-stream'));
echo $body;
