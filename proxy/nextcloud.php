<?php
/**
 * Proxy WebDAV pour les bibliothèques de QCM Nextcloud (commune en lecture
 * seule + stockage personnel en lecture/écriture) et pour un compte WebDAV
 * quelconque (kDrive, Synology, Infomaniak…) utilisé comme espace personnel.
 *
 * Deux modes, distingués par le champ JSON "mode" :
 * - "share" (défaut, rétrocompatible avec les bundles déployés avant
 *   l'introduction du mode compte) : relaie vers
 *   https://<instance>/public.php/webdav/<chemin> d'un partage public
 *   Nextcloud, avec l'authentification Basic (jeton de partage en nom
 *   d'utilisateur, mot de passe du partage — vide pour un partage public
 *   sans mot de passe) reconstruite ici.
 * - "account" : relaie vers <baseUrl>/<chemin>, une racine WebDAV
 *   entièrement fournie par le client, avec l'authentification Basic de
 *   l'identifiant/mot de passe (d'application) du compte. Plus dangereux que
 *   le mode partage puisque l'URL amont vient entièrement du client : voir
 *   buildAccountUrl() pour les contrôles appliqués avant toute
 *   concaténation.
 *
 * Aucun log du contenu, des jetons/identifiants ou des mots de passe, aucune
 * donnée stockée : passage strict. Voir docs/specs/nextcloud-library.md et
 * docs/specs/nextcloud-user-storage.md.
 *
 * API : POST avec corps JSON.
 * Mode partage (mode absent ou "share") : { "method": "PROPFIND"|"GET"|
 * "PUT"|"DELETE"|"MKCOL", "instance": "...", "token": "...",
 * "password": "...", "path": "...", "content": "..." (PUT uniquement) }.
 * Mode compte ("mode": "account") : { "method": …, "mode": "account",
 * "baseUrl": "...", "username": "...", "password": "...", "path": "...",
 * "content": "..." (PUT uniquement) }.
 * Le POST (plutôt que des paramètres en query string ou des en-têtes
 * HTTP dédiés) garde les identifiants ET le mot de passe hors des logs
 * d'accès du serveur (qui ne journalisent que la méthode/l'URL, jamais le
 * corps).
 *
 * Anti-abus : toute requête doit porter l'en-tête X-Requested-With
 * (valeur libre). Un site tiers ne peut pas ajouter cet en-tête sans
 * déclencher un prévol CORS, que le contrôle d'origine ci-dessous
 * refuse ; les déclenchements « aveugles » sans en-tête (balises img,
 * formulaires, no-cors) sont donc bloqués, tandis que le front
 * same-origin l'ajoute librement dans son fetch.
 *
 * Requiert `allow_url_fopen` (activé par défaut sur la plupart des
 * hébergements mutualisés) — n'utilise volontairement pas l'extension
 * cURL, dont la disponibilité sur l'hébergement qcmcam.net n'est pas
 * garantie.
 */

// Liste blanche des instances Nextcloud autorisées, pour ne pas devenir
// un proxy ouvert : le socle Apps Éducation, complété le cas échéant par
// les hôtes exacts de webdavhosts.php (cf. isAllowedHost ci-dessous). Ce
// proxy est désormais seul juge : la validation côté client n'est qu'un
// confort d'UX (message immédiat), voir isAllowedInstance dans
// src/lib/ts/services/library/webdav.ts, qui rappelle explicitement que
// c'est ce contrôle-ci qui compte réellement.
const ALLOWED_INSTANCE_PATTERN = '/^([a-z0-9-]+\.)*apps\.education\.fr$/i';

/**
 * Hôtes autorisés : le motif Apps Éducation en socle, plus les hôtes exacts
 * listés dans webdavhosts.php s'il existe. Fichier absent = comportement
 * strictement identique à l'existant, donc rien à déployer pour que les
 * bibliothèques actuelles continuent de fonctionner. Un contenu de
 * configuration invalide (pas un tableau) ne laisse passer aucun hôte
 * additionnel : on retombe silencieusement sur le seul socle Apps Éducation.
 */
function isAllowedHost(string $host): bool
{
    if (preg_match(ALLOWED_INSTANCE_PATTERN, $host) === 1) {
        return true;
    }
    $configPath = __DIR__ . '/webdavhosts.php';
    if (!is_file($configPath)) {
        return false;
    }
    $hosts = require $configPath;
    if (!is_array($hosts)) {
        return false;
    }
    // Ne suffit pas de vérifier que $hosts est un tableau : PHP coerce
    // silencieusement les valeurs non-chaînes passées à strtolower() (true
    // devient "1", 123 devient "123", null devient "") au lieu de lever une
    // erreur. Un fichier de configuration écrit à la main peut contenir de
    // telles valeurs par accident (virgule oubliée, copier-coller malheureux)
    // ; sans ce filtre, une instance nommée "1" ou "123" franchirait la
    // liste blanche sans qu'aucun hôte de ce nom n'y ait jamais été inscrit.
    $hosts = array_filter($hosts, 'is_string');
    return in_array(strtolower($host), array_map('strtolower', $hosts), true);
}

/**
 * Vrai si la chaîne, brute OU décodée en %XX, contient un octet de contrôle
 * (0x00-0x1F ou 0x7F — \r, \n, \0 compris). Un octet de contrôle littéral
 * est déjà détectable sur la forme brute ; un octet percent-encodé (%0d,
 * %00…) ne redevient un vrai octet de contrôle qu'après décodage — les
 * deux formes doivent être couvertes. Ce contrôle est fait explicitement
 * par ce script plutôt que de compter sur le fait que le wrapper HTTP de
 * PHP neutralise déjà ces octets en interne : ce dernier point est un
 * comportement d'implémentation vérifié par exécution (voir le rapport de
 * tâche), pas une garantie que ce code doit continuer d'emprunter sans la
 * documenter lui-même — un relais public déployé sur un hébergement
 * mutualisé ne doit jamais dépendre d'un filet de sécurité qu'il ne pose
 * pas lui-même.
 */
function containsControlCharacter(string $value): bool
{
    foreach ([$value, rawurldecode($value)] as $candidate) {
        if (preg_match('/[\x00-\x1f\x7f]/', $candidate) === 1) {
            return true;
        }
    }
    return false;
}

/**
 * Mode compte : l'URL amont est la racine WebDAV fournie par l'utilisateur,
 * suivie du chemin demandé, avec l'authentification Basic de son compte
 * (identifiant/mot de passe d'application — voir la spec).
 *
 * Contrôles indispensables AVANT toute concaténation : aucun caractère de
 * contrôle dans baseUrl (voir containsControlCharacter), schéma https, port
 * 443, hôte en liste blanche (les mêmes règles que le mode partage, via
 * isAllowedHost). Le chemin est ensuite vérifié segment par segment (sur
 * "/" uniquement : un "\" ne délimite jamais un segment ici, voir plus
 * bas) :
 * - aucun caractère de contrôle, brut ou percent-encodé ;
 * - aucun "\" littéral ou percent-encodé (%5c) : le découpage ne se fait
 *   que sur "/", donc un segment tel que "a\..\get" (aucun "/") passerait
 *   inaperçu du test d'égalité à ".." ci-dessous ; certains WebDAV cibles
 *   (Synology, kDrive…) traitent "\" comme un séparateur alors qu'un
 *   partage Nextcloud/Unix ne le fait pas — plutôt que de deviner le
 *   comportement du serveur amont, tout "\" est purement et simplement
 *   refusé (voir le rapport de tâche pour la justification de ce choix
 *   plutôt qu'une normalisation "\" -> "/") ;
 * - aucun segment ne vaut ".." — y compris percent-encodé (ex. "%2e%2e",
 *   que le serveur WebDAV amont décoderait lui-même en ".." au moment de
 *   traiter la requête).
 * Sans ces trois contrôles, une remontée sortirait du dossier que
 * l'utilisateur a choisi d'exposer. Chaque segment restant est réencodé
 * individuellement (comme en mode partage) avant d'être inséré dans l'URL,
 * pour ne jamais faire dépendre la sécurité de la requête HTTP finale d'un
 * fragment de chemin non maîtrisé.
 */
function buildAccountUrl(string $baseUrl, string $path): string
{
    if (containsControlCharacter($baseUrl)) {
        fail(400, 'control-character-not-allowed', 'Caractère de contrôle non autorisé.');
    }
    $parts = parse_url($baseUrl);
    if ($parts === false || ($parts['scheme'] ?? '') !== 'https' || !isset($parts['host']) || $parts['host'] === '') {
        fail(400, 'invalid-base-url', 'Adresse WebDAV invalide.');
    }
    if (isset($parts['port']) && $parts['port'] !== 443) {
        fail(403, 'port-not-allowed', 'Seul le port 443 est autorisé.');
    }
    if (!isAllowedHost($parts['host'])) {
        fail(403, 'instance-not-allowed', "Cet hébergeur n'est pas autorisé par ce proxy.");
    }
    $segments = array_filter(explode('/', $path), static fn ($s) => $s !== '' && $s !== '.');
    foreach ($segments as $segment) {
        if (containsControlCharacter($segment)) {
            fail(400, 'control-character-not-allowed', 'Caractère de contrôle non autorisé.');
        }
        // rawurldecode et non urldecode : le WebDAV amont décode le chemin
        // d'une requête HTTP selon les règles d'URI (%XX), pas selon celles
        // d'un corps de formulaire (qui traiterait aussi "+" comme un
        // espace) — comparer après le même décodage que fera le serveur
        // amont est ce qui rend ce contrôle fiable.
        $decoded = rawurldecode($segment);
        if (strpos($decoded, '\\') !== false) {
            fail(400, 'invalid-path', 'Chemin de fichier invalide.');
        }
        if ($decoded === '..') {
            fail(400, 'invalid-path', 'Chemin de fichier invalide.');
        }
    }
    $encodedPath = implode('/', array_map('rawurlencode', $segments));
    return rtrim($baseUrl, '/') . '/' . $encodedPath;
}

// Origines autorisées en contexte cross-origin. Ce fichier est déployé
// tel quel en production : n'y ajouter que des origines de production.
// NB : le front de production (q2.qcmcam.net) appelle ce proxy en
// same-origin, donc SANS en-tête Origin sur les GET/POST simples —
// l'absence d'Origin est un cas légitime et ne doit jamais être refusée
// (c'était le bug du 403 initial). Le contrôle d'origine ne s'applique
// qu'aux requêtes qui présentent un Origin, c'est-à-dire aux contextes
// réellement cross-origin.
// qcmcam.forge.apps.education.fr : GitLab Pages de ce dépôt — appelle le
// proxy en cross-origin puisque aucun PHP n'y est disponible (cf.
// nextcloudClient.ts, PROXY_ENDPOINT en adresse absolue vers qcmcam.net).
const ALLOWED_ORIGINS = [
    'https://q2.qcmcam.net',
    'https://qcmcam.forge.apps.education.fr',
];

const ALLOWED_METHODS = ['PROPFIND', 'GET', 'PUT', 'DELETE', 'MKCOL'];
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 Mo
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 Mo, cohérent avec la taille réelle des QCM
const UPSTREAM_TIMEOUT_SECONDS = 10;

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
    // Le corps relayé peut être n'importe quel contenu choisi par le
    // propriétaire du partage Nextcloud (potentiellement hostile) : ce
    // proxy ne sert jamais le Content-Type amont tel quel (voir plus bas),
    // et ajoute nosniff par défense en profondeur.
    header('X-Content-Type-Options: nosniff');
}

function fail(int $status, string $code, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    // "source":"proxy" distingue sans ambiguïté un refus du proxy d'une
    // erreur relayée de l'instance Nextcloud (diagnostic, cf. le 403
    // indéchiffrable qui a motivé cette refonte).
    echo json_encode(['source' => 'proxy', 'code' => $code, 'error' => $message]);
    exit;
}

sendCorsHeaders();

$requestMethod = $_SERVER['REQUEST_METHOD'] ?? '';

// Prévol CORS : répondre avant tout autre contrôle (le prévol ne porte
// ni en-tête applicatif ni corps).
if ($requestMethod === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Contrôle d'origine : uniquement lorsque l'en-tête est présent
// (contexte cross-origin). Son absence = same-origin ou client hors
// navigateur ; dans les deux cas c'est l'exigence X-Requested-With
// ci-dessous qui bloque les déclenchements involontaires — un Origin
// forgé hors navigateur ne prouvant de toute façon rien.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array($origin, ALLOWED_ORIGINS, true)) {
    fail(403, 'origin_not_allowed', 'Origine non autorisée.');
}

if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === '') {
    fail(403, 'missing_marker_header', 'En-tête X-Requested-With requis.');
}

if ($requestMethod !== 'POST') {
    fail(405, 'http_method_not_allowed', 'Méthode non autorisée (POST attendu).');
}

$rawBody = file_get_contents('php://input');
$params = json_decode((string) $rawBody, true);
if (!is_array($params)) {
    fail(400, 'invalid_json', 'Corps JSON invalide.');
}

$davMethod = strtoupper((string) ($params['method'] ?? ''));
// Champ absent = bundles déployés avant l'introduction du mode compte :
// le comportement doit rester rigoureusement celui du mode partage.
$mode = (string) ($params['mode'] ?? 'share');
$path = (string) ($params['path'] ?? '');
$content = (string) ($params['content'] ?? '');

if (!in_array($davMethod, ALLOWED_METHODS, true)) {
    fail(400, 'dav_method_not_allowed', 'Méthode WebDAV non autorisée.');
}

if ($davMethod === 'PUT' && strlen($content) > MAX_UPLOAD_BYTES) {
    fail(413, 'upload_too_large', 'Fichier trop volumineux (2 Mo maximum).');
}

if ($mode === 'account') {
    $baseUrl = (string) ($params['baseUrl'] ?? '');
    $username = (string) ($params['username'] ?? '');
    $password = (string) ($params['password'] ?? '');
    if ($username === '') {
        fail(400, 'missing-username', 'Identifiant manquant.');
    }
    // buildAccountUrl() applique tous les contrôles (schéma, port, hôte,
    // chemin) avant de renvoyer une URL ; elle appelle fail() elle-même en
    // cas de refus.
    $targetUrl = buildAccountUrl($baseUrl, $path);
    $authUser = $username;
    $authPassword = $password;
} else {
    $instance = (string) ($params['instance'] ?? '');
    $token = (string) ($params['token'] ?? '');
    $password = (string) ($params['password'] ?? '');

    if ($instance === '') {
        fail(400, 'invalid_instance', 'Instance manquante.');
    }

    if (!isAllowedHost($instance)) {
        fail(403, 'instance-not-allowed', "Cette instance n'est pas autorisée par ce proxy.");
    }

    if ($token === '' || preg_match('/^[A-Za-z0-9]+$/', $token) !== 1) {
        fail(400, 'invalid_token', 'Jeton de partage invalide.');
    }

    // Empêche toute traversée de chemin ; chaque segment est réencodé
    // individuellement pour former une URL sûre.
    $segments = array_filter(explode('/', $path), static fn ($s) => $s !== '' && $s !== '.' && $s !== '..');
    $encodedPath = implode('/', array_map('rawurlencode', $segments));

    $targetUrl = 'https://' . $instance . '/public.php/webdav/' . $encodedPath;
    $authUser = $token;
    $authPassword = $password;
}

$headers = [
    // Mot de passe vide (partage public sans mot de passe, cas de la
    // bibliothèque commune) ou mot de passe du partage/compte (stockage
    // personnel) — jamais journalisé, reçu uniquement via le corps JSON
    // POST ci-dessus.
    'Authorization: Basic ' . base64_encode($authUser . ':' . $authPassword),
    'User-Agent: QCMCam2-NextcloudProxy/1.0',
    // Sans Connection: close, les flux HTTP/1.1 de PHP peuvent rester
    // suspendus jusqu'au timeout en attendant la fermeture keep-alive.
    'Connection: close',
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
} elseif ($davMethod === 'PUT') {
    $headers[] = 'Content-Type: application/octet-stream';
    $requestBody = $content;
}

$contextOptions = [
    'http' => [
        'method' => $davMethod,
        'header' => implode("\r\n", $headers),
        'timeout' => UPSTREAM_TIMEOUT_SECONDS,
        'ignore_errors' => true, // conserve le corps même sur 4xx/5xx pour relayer le vrai statut
        'protocol_version' => 1.1,
        // Ne jamais suivre les redirections : une instance de la liste
        // blanche (dont n'importe qui peut créer un partage) pourrait
        // sinon rediriger ce proxy vers une URL arbitraire (SSRF). Les
        // 3xx éventuels sont relayés tels quels au client.
        'follow_location' => 0,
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
    fail(502, 'upstream_unreachable', 'Le partage Nextcloud est injoignable.');
}

// Une réponse exactement à la limite a très probablement été tronquée :
// mieux vaut une erreur franche qu'un XML/JSON coupé, indéchiffrable
// côté client.
if (strlen($body) >= MAX_RESPONSE_BYTES) {
    fail(502, 'upstream_too_large', 'Réponse du partage trop volumineuse.');
}

$upstreamStatus = 502;
foreach ($http_response_header ?? [] as $headerLine) {
    if (preg_match('#^HTTP/\S+\s+(\d{3})#', $headerLine, $m) === 1) {
        $upstreamStatus = (int) $m[1];
    }
}

http_response_code($upstreamStatus);
// Marqueur de provenance : permet au client (et au diagnostic manuel)
// de distinguer un statut relayé de Nextcloud d'un statut émis par le
// proxy lui-même (les refus du proxy portent "source":"proxy" en JSON).
header('X-Upstream-Status: ' . $upstreamStatus);
// Le Content-Type annoncé par l'instance Nextcloud n'est JAMAIS reflété
// tel quel : un partage public peut être créé par n'importe qui sur une
// instance de la liste blanche, qui contrôle donc entièrement ce
// Content-Type. Le réémettre laisserait un attaquant faire servir un
// fichier comme text/html depuis l'origine du proxy (qcmcam.net) — le
// front-end ne fait de toute façon jamais que .text() sur cette réponse
// (voir nextcloudClient.ts), un Content-Type précis n'est donc pas requis.
header('Content-Type: text/plain; charset=utf-8');
echo $body;
