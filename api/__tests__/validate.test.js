import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../validate.js'

function makeRes() {
  const headers = {}
  let statusCode = 200
  let body = null
  return {
    setHeader: (k, v) => { headers[k] = v },
    status: (code) => {
      statusCode = code
      return { json: (b) => { body = b; statusCode = code; return b }, end: () => {} }
    },
    json: (b) => { body = b; return b },
    _status: () => statusCode,
    _body: () => body,
  }
}

describe('validate handler', () => {
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete process.env.ANTHROPIC_API_KEY
  })

  it('returns 400 when thumbnail missing', async () => {
    const res = makeRes()
    await handler({ method: 'POST', body: {} }, res)
    expect(res._status()).toBe(400)
  })

  it('returns validation result on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        content: [{ type: 'text', text: '{"usable": true, "issues": [], "confidence": 0.9, "notes": "Good"}' }],
      }),
    }))
    const res = makeRes()
    await handler({ method: 'POST', body: { thumbnail_base64: 'abc123' } }, res)
    expect(res._body().usable).toBe(true)
    expect(res._body().confidence).toBe(0.9)
  })

  it('returns 500 on Claude API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve('Internal error'),
    }))
    const res = makeRes()
    await handler({ method: 'POST', body: { thumbnail_base64: 'abc' } }, res)
    expect(res._status()).toBe(500)
  })
})
