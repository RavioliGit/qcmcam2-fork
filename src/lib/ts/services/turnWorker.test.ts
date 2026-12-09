// [fork] Pruebas del Worker de credenciales TURN (turn-worker/worker.js), con la
// llamada a Cloudflare sustituida: ni red ni cuenta de Cloudflare.
import { describe, expect, it } from 'vitest'
import { handleForTests, normalizeIceServers } from '../../../../turn-worker/worker.js'

const ORIGIN = 'https://ravioligit.github.io'
const ENV = { TURN_KEY_ID: 'key-id', TURN_KEY_API_TOKEN: 'key-token' }

const CLOUDFLARE_RESPONSE = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:53?transport=udp',
        'turn:turn.cloudflare.com:3478?transport=tcp',
        'turns:turn.cloudflare.com:5349?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp'
      ],
      username: 'user',
      credential: 'pass'
    }
  ]
}

interface Call { url: string, init: RequestInit }

function fakeFetch (status: number, body: unknown, calls: Call[] = []) {
  return async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(JSON.stringify(body), { status })
  }
}

function request (method: string, headers: Record<string, string>) {
  return new Request('https://qcmcam-turn.example.workers.dev/', { method, headers })
}

describe('turn-worker', () => {
  it('entrega credenciales a un origen autorizado, sin las URLs del puerto 53', async () => {
    const calls: Call[] = []
    const res = await handleForTests(
      request('GET', { Origin: ORIGIN, 'X-Requested-With': 'qcmcam2' }), ENV, fakeFetch(201, CLOUDFLARE_RESPONSE, calls))
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const data = await res.json()
    expect(data.ttl).toBe(14400)
    const urls = data.iceServers.flatMap((s: { urls: string[] }) => s.urls)
    expect(urls).toContain('turns:turn.cloudflare.com:443?transport=tcp')
    expect(urls.some((u: string) => /:53(\?|$)/.test(u))).toBe(false)
    expect(urls).toContain('turns:turn.cloudflare.com:5349?transport=tcp')
    expect(data.iceServers[1]).toMatchObject({ username: 'user', credential: 'pass' })

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://rtc.live.cloudflare.com/v1/turn/keys/key-id/credentials/generate-ice-servers')
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer key-token')
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ ttl: 14400 })
  })

  it('rechaza un origen ajeno o ausente sin llamar a Cloudflare', async () => {
    const cases: Array<Record<string, string>> = [{ Origin: 'https://evil.example', 'X-Requested-With': 'x' }, { 'X-Requested-With': 'x' }]
    for (const headers of cases) {
      const calls: Call[] = []
      const res = await handleForTests(request('GET', headers), ENV, fakeFetch(201, CLOUDFLARE_RESPONSE, calls))
      expect(res.status).toBe(403)
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
      expect(calls).toHaveLength(0)
    }
  })

  it('responde al preflight de un origen autorizado', async () => {
    const res = await handleForTests(request('OPTIONS', { Origin: ORIGIN }), ENV, fakeFetch(201, {}))
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('X-Requested-With')
  })

  it('exige la cabecera X-Requested-With', async () => {
    const res = await handleForTests(request('GET', { Origin: ORIGIN }), ENV, fakeFetch(201, CLOUDFLARE_RESPONSE))
    expect(res.status).toBe(403)
  })

  it('respeta ALLOWED_ORIGINS y TURN_TTL_SECONDS', async () => {
    const env = { ...ENV, ALLOWED_ORIGINS: 'https://a.example, https://b.example/', TURN_TTL_SECONDS: '600' }
    const calls: Call[] = []
    const ok = await handleForTests(
      request('GET', { Origin: 'https://b.example', 'X-Requested-With': 'x' }), env, fakeFetch(201, CLOUDFLARE_RESPONSE, calls))
    expect(ok.status).toBe(200)
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ ttl: 600 })
    const ko = await handleForTests(request('GET', { Origin: ORIGIN, 'X-Requested-With': 'x' }), env, fakeFetch(201, CLOUDFLARE_RESPONSE))
    expect(ko.status).toBe(403)
  })

  it('devuelve 502 sin reenviar el error de Cloudflare, y 500 si falta configuración', async () => {
    const res = await handleForTests(
      request('GET', { Origin: ORIGIN, 'X-Requested-With': 'x' }), ENV, fakeFetch(401, { secret: 'detalle' }))
    expect(res.status).toBe(502)
    expect(await res.text()).not.toContain('detalle')
    const noConfig = await handleForTests(
      request('GET', { Origin: ORIGIN, 'X-Requested-With': 'x' }), {}, fakeFetch(201, CLOUDFLARE_RESPONSE))
    expect(noConfig.status).toBe(500)
  })

  it('acepta también la forma antigua de la API (iceServers como objeto)', () => {
    const servers = normalizeIceServers({ iceServers: { urls: ['turn:t:3478', 'turn:t:53'], username: 'u', credential: 'c' } })
    expect(servers).toEqual([{ urls: ['turn:t:3478'], username: 'u', credential: 'c' }])
  })
})
