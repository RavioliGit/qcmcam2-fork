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

// Liste blanche des instances Nextcloud autorisées, pour ne pas devenir
// un proxy ouvert : les instances Apps Éducation, plus s12.swdrive.fr
// (instance de test le temps que la connexion Apps Éducation soit
// résolue — voir CLAUDE.md). Doit rester synchronisée avec
// ALLOWED_INSTANCE_PATTERN dans nextcloudClient.ts (validation côté
// client, confort d'UX uniquement — celle-ci reste la seule qui compte).
const ALLOWED_INSTANCE_PATTERN = '/^(([a-z0-9-]+\.)*apps\.education\.fr|s12\.swdrive\.fr)$/i';

// Origines autorisées à appeler ce proxy (CORS + contrôle serveur, voir
// plus bas). Ce fichier est déployé tel quel en production (aucun build
// dev/prod séparé pour ce script) : n'y ajouter que des origines de
// production, jamais une origine de développement locale (un serveur de
// dev tiers pourrait sinon relayer des requêtes via ce proxy en CORS). Le
// développement local teste ce module en simulant entièrement les
// réponses du proxy (voir la suite Playwright), sans jamais appeler une
// instance réellement déployée.
const ALLOWED_ORIGINS = [
    'https://q2.qcmcam.net',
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
    // Le corps relayé peut être n'importe quel contenu choisi par le
    // propriétaire du partage Nextcloud (potentiellement hostile) : ce
    // proxy ne sert jamais le Content-Type amont tel quel (voir plus bas),
    // et ajoute nosniff par défense en profondeur contre toute tentative
    // de faire interpréter la réponse comme du HTML/JS par un navigateur
    // qui ouvrirait l'URL du proxy directement.
    header('X-Content-Type-Options: nosniff');
}

function fail(int $status, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $message]);
    exit;
}

sendCorsHeaders();

// L'en-tête Access-Control-Allow-Origin (ci-dessus) n'empêche que le
// navigateur appelant de LIRE la réponse depuis un site tiers : sans ce
// contrôle explicite côté serveur, n'importe quel site web pouvait quand
// même déclencher des requêtes vers les instances de la liste blanche en
// passant par l'hébergement qcmcam.net (bande passante/timeout consommés,
// relais anonymisant vers *.apps.education.fr), même si son propre
// navigateur ne pouvait ensuite pas lire la réponse.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (!in_array($origin, ALLOWED_ORIGINS, true)) {
    fail(403, 'Origine non autorisée.');
}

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
foreach ($http_response_header ?? [] as $headerLine) {
    if (preg_match('#^HTTP/\S+\s+(\d{3})#', $headerLine, $m) === 1) {
        $upstreamStatus = (int) $m[1];
    }
}

http_response_code($upstreamStatus);
// Le Content-Type annoncé par l'instance Nextcloud n'est JAMAIS reflété
// tel quel : un partage public peut être créé par n'importe qui sur une
// instance de la liste blanche, qui contrôle donc entièrement ce
// Content-Type. Le réémettre laisserait un attaquant faire servir un
// fichier comme text/html depuis l'origine du proxy (qcmcam.net) — le
// front-end ne fait de toute façon jamais que .text() sur cette réponse
// (voir nextcloudClient.ts), un Content-Type précis n'est donc pas requis.
header('Content-Type: text/plain; charset=utf-8');
echo $body;
