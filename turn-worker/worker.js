// [fork] Worker de Cloudflare que entrega credenciales TURN temporales al fork
// de QCMCam 2 (escaneo con el móvil). Ver turn-worker/README.md.
//
// Por qué existe: el TURN del proyecto original solo entrega credenciales a sus
// propios dominios (proxy/turncredentials.php, lista ALLOWED_ORIGINS). Desde
// GitHub Pages la petición se rechaza y la aplicación se queda solo con STUN,
// que no atraviesa la red de un centro escolar (ordenador por cable + móvil con
// datos). Este Worker hace el mismo papel que turncredentials.php, pero con el
// servicio TURN de Cloudflare (Realtime) y para los dominios del fork.
//
// La clave de la API de TURN nunca sale de aquí: el navegador solo recibe un
// usuario y una contraseña que caducan (TTL), como hace el PHP original.
//
// Configuración (Cloudflare → Workers → este Worker → Settings → Variables):
//   TURN_KEY_ID         (texto)  id de la clave TURN (Realtime → TURN Server)
//   TURN_KEY_API_TOKEN  (secreto) token de esa clave TURN
//   ALLOWED_ORIGINS     (texto, opcional) orígenes separados por comas;
//                       por defecto DEFAULT_ALLOWED_ORIGINS
//   TURN_TTL_SECONDS    (texto, opcional) validez de las credenciales;
//                       por defecto DEFAULT_TTL_SECONDS
//
// Archivo autónomo, sin dependencias ni paso de compilación: se puede pegar tal
// cual en el editor del panel de Cloudflare o desplegar con `wrangler deploy`.

const CLOUDFLARE_TURN_API = 'https://rtc.live.cloudflare.com/v1/turn/keys'

export const DEFAULT_ALLOWED_ORIGINS = ['https://ravioligit.github.io']

// Una mañana de clase entera con la aplicación abierta. La aplicación vuelve a
// pedir credenciales antes de que caduquen para cada nueva conexión
// (peerServerConfig.ts), así que no hace falta más.
export const DEFAULT_TTL_SECONDS = 4 * 3600
const MAX_TTL_SECONDS = 48 * 3600

function allowedOrigins (env) {
  const raw = typeof env.ALLOWED_ORIGINS === 'string' ? env.ALLOWED_ORIGINS : ''
  const list = raw.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter((o) => o !== '')
  return list.length > 0 ? list : DEFAULT_ALLOWED_ORIGINS
}

function ttlSeconds (env) {
  const n = Number.parseInt(String(env.TURN_TTL_SECONDS ?? ''), 10)
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_TTL_SECONDS
  return Math.min(n, MAX_TTL_SECONDS)
}

function corsHeaders (origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin'
  }
}

function json (status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Cada respuesta lleva credenciales con fecha de caducidad: ninguna caché
      // intermedia debe volver a servirla.
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders
    }
  })
}

function fail (status, code, message, extraHeaders = {}) {
  return json(status, { source: 'turn-worker', code, error: message }, extraHeaders)
}

// Los navegadores bloquean el puerto 53 (Chrome y Firefox lo tienen en su
// lista de puertos prohibidos): esas URLs solo harían perder tiempo a ICE.
function isUsableUrl (url) {
  return typeof url === 'string' && !/:53(\?|$)/.test(url)
}

// Cloudflare devuelve `iceServers` como lista (generate-ice-servers) o, en la
// API antigua (generate), como un único objeto. Se normaliza a una lista de
// entradas válidas para RTCPeerConnection, sin las URLs inutilizables.
export function normalizeIceServers (data) {
  if (data === null || typeof data !== 'object') return []
  const raw = Array.isArray(data.iceServers) ? data.iceServers : [data.iceServers]
  const servers = []
  for (const entry of raw) {
    if (entry === null || typeof entry !== 'object') continue
    const urls = (Array.isArray(entry.urls) ? entry.urls : [entry.urls]).filter(isUsableUrl)
    if (urls.length === 0) continue
    const server = { urls }
    if (typeof entry.username === 'string') server.username = entry.username
    if (typeof entry.credential === 'string') server.credential = entry.credential
    servers.push(server)
  }
  return servers
}

async function handle (request, env, fetchImpl) {
  const origin = (request.headers.get('Origin') ?? '').replace(/\/+$/, '')
  const allowed = origin !== '' && allowedOrigins(env).includes(origin)
  const cors = allowed ? corsHeaders(origin) : {}

  // Siempre se exige un origen de la lista: este Worker no tiene página propia,
  // así que una llamada legítima viene siempre de otro origen (petición CORS).
  if (!allowed) return fail(403, 'origin_not_allowed', 'Origen no autorizado.')

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
  if (request.method !== 'GET' && request.method !== 'POST') {
    return fail(405, 'method_not_allowed', 'Método no permitido.', cors)
  }
  // Igual que turncredentials.php: otra web no puede poner esta cabecera sin un
  // preflight CORS, y ese preflight se rechaza arriba.
  if ((request.headers.get('X-Requested-With') ?? '') === '') {
    return fail(403, 'missing_marker_header', 'Falta la cabecera X-Requested-With.', cors)
  }

  const keyId = typeof env.TURN_KEY_ID === 'string' ? env.TURN_KEY_ID.trim() : ''
  const token = typeof env.TURN_KEY_API_TOKEN === 'string' ? env.TURN_KEY_API_TOKEN.trim() : ''
  if (keyId === '' || token === '') {
    return fail(500, 'missing_config', 'Faltan TURN_KEY_ID o TURN_KEY_API_TOKEN en el Worker.', cors)
  }

  const ttl = ttlSeconds(env)
  let upstream
  try {
    upstream = await fetchImpl(
      `${CLOUDFLARE_TURN_API}/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl })
      }
    )
  } catch (e) {
    return fail(502, 'upstream_unreachable', 'No se pudo contactar con el TURN de Cloudflare.', cors)
  }
  if (!upstream.ok) {
    // No se reenvía el cuerpo de Cloudflare: podría contener detalles de la cuenta.
    return fail(502, 'upstream_error', `El TURN de Cloudflare respondió ${upstream.status}.`, cors)
  }
  let data
  try {
    data = await upstream.json()
  } catch (e) {
    return fail(502, 'upstream_invalid', 'Respuesta ilegible del TURN de Cloudflare.', cors)
  }
  const iceServers = normalizeIceServers(data)
  if (!iceServers.some((s) => s.username !== undefined)) {
    return fail(502, 'upstream_invalid', 'El TURN de Cloudflare no devolvió credenciales.', cors)
  }
  return json(200, { iceServers, ttl }, cors)
}

export default {
  async fetch (request, env) {
    return await handle(request, env, fetch)
  }
}

// Solo para las pruebas (src/lib/ts/services/turnWorker.test.ts): permite
// sustituir la llamada a Cloudflare.
export { handle as handleForTests }
