// [fork] Credenciales TURN que el móvil pasa al ordenador (ver peerServerConfig.ts).
import { describe, expect, it } from 'vitest'
import { sanitizeRelayedIceServers, turnServersToRelay } from './peerServerConfig'

const CLOUDFLARE_TURN = {
  urls: [
    'turn:turn.cloudflare.com:3478?transport=udp',
    'turns:turn.cloudflare.com:443?transport=tcp'
  ],
  username: 'u',
  credential: 'c'
}

describe('credenciales TURN reenviadas por el móvil', () => {
  it('el móvil envía solo las entradas con credenciales', () => {
    const relay = turnServersToRelay([
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: ['stun:stun.cloudflare.com:3478'] },
      CLOUDFLARE_TURN
    ])
    expect(relay).toEqual([CLOUDFLARE_TURN])
  })

  it('el ordenador acepta el TURN de Cloudflare', () => {
    expect(sanitizeRelayedIceServers({ iceServers: [CLOUDFLARE_TURN] })).toEqual([CLOUDFLARE_TURN])
  })

  it('el ordenador rechaza otros relés, entradas sin credenciales y basura', () => {
    expect(sanitizeRelayedIceServers({ iceServers: [{ ...CLOUDFLARE_TURN, urls: ['turn:evil.example:3478'] }] })).toEqual([])
    expect(sanitizeRelayedIceServers({ iceServers: [{ ...CLOUDFLARE_TURN, urls: ['turn:turn.cloudflare.com.evil.example:3478'] }] })).toEqual([])
    expect(sanitizeRelayedIceServers({ iceServers: [{ urls: CLOUDFLARE_TURN.urls }] })).toEqual([])
    expect(sanitizeRelayedIceServers({ iceServers: [{ ...CLOUDFLARE_TURN, urls: [] }] })).toEqual([])
    expect(sanitizeRelayedIceServers({ iceServers: [{ ...CLOUDFLARE_TURN, credential: 'x'.repeat(600) }] })).toEqual([])
    expect(sanitizeRelayedIceServers(undefined)).toEqual([])
    expect(sanitizeRelayedIceServers('x')).toEqual([])
    expect(sanitizeRelayedIceServers({ iceServers: 'x' })).toEqual([])
  })

  it('limita el número de entradas aceptadas', () => {
    const many = Array.from({ length: 10 }, () => CLOUDFLARE_TURN)
    expect(sanitizeRelayedIceServers({ iceServers: many })).toHaveLength(4)
  })
})
