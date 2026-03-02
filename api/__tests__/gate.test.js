import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../gate.js'

function makeRes() {
  const headers = {}
  let statusCode = 200
  let body = null
  return {
    _headers: headers,
    _status: () => statusCode,
    _body: () => body,
    setHeader: (k, v) => { headers[k] = v },
    status: (code) => {
      statusCode = code
      return { json: (b) => { body = b; return b }, end: () => {} }
    },
    json: (b) => { body = b; return b },
  }
}

describe('gate handler', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    delete process.env.UPSTASH_REDIS_REST_URL
    delete process.env.UPSTASH_REDIS_REST_TOKEN
  })

  it('returns allowed: true in dev mode (no Redis)', async () => {
    const res = makeRes()
    await handler({ method: 'POST', body: { email: 'test@example.com' } }, res)
    expect(res._body().allowed).toBe(true)
    expect(res._body().total).toBe(5)
  })

  it('returns 400 for missing email', async () => {
    const res = makeRes()
    await handler({ method: 'POST', body: {} }, res)
    expect(res._status()).toBe(400)
  })

  it('returns 405 for GET request', async () => {
    const res = makeRes()
    await handler({ method: 'GET', body: {} }, res)
    expect(res._status()).toBe(405)
  })

  it('returns remaining count from Redis when configured', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: '2' }), // user has used 2 of 5
    }))
    const res = makeRes()
    await handler({ method: 'POST', body: { email: 'test@example.com' } }, res)
    expect(res._body().remaining).toBe(3)
    expect(res._body().allowed).toBe(true)
  })

  it('returns allowed: false when limit exhausted', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io'
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ result: '5' }), // user has used all 5
    }))
    const res = makeRes()
    await handler({ method: 'POST', body: { email: 'test@example.com' } }, res)
    expect(res._body().allowed).toBe(false)
    expect(res._body().remaining).toBe(0)
  })
})
