import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import handler from '../assess.js'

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

const MOCK_ASSESSMENT = {
  criteria: [
    { id: 1, name: 'Floor Space', tier: 'spatial', passed: true, confidence: 0.85,
      reasoning: 'Adequate.', recommendation: '', source: 'MSF', standard: '>=4m²', requires_onsite: false }
  ],
  overall_verdict: 'APPROVED',
  verdict_reasoning: 'Site meets standards.',
}

describe('assess handler', () => {
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete process.env.ANTHROPIC_API_KEY
  })

  it('returns 405 for GET', async () => {
    const res = makeRes()
    await handler({ method: 'GET', body: {} }, res)
    expect(res._status()).toBe(405)
  })

  it('returns 400 when no images provided', async () => {
    const res = makeRes()
    await handler({ method: 'POST', body: { source_images: [], thumbnail_base64: '' } }, res)
    expect(res._status()).toBe(400)
  })

  it('returns 500 when ANTHROPIC_API_KEY missing', async () => {
    delete process.env.ANTHROPIC_API_KEY
    const res = makeRes()
    await handler({ method: 'POST', body: { source_images: ['abc'], thumbnail_base64: 'xyz' } }, res)
    expect(res._status()).toBe(500)
    expect(res._body().error).toContain('ANTHROPIC_API_KEY')
  })

  it('returns assessment data on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        content: [{ type: 'text', text: JSON.stringify(MOCK_ASSESSMENT) }],
      }),
    }))
    const res = makeRes()
    await handler({
      method: 'POST',
      body: { source_images: ['base64img'], thumbnail_base64: 'thumb', clinic_type: 'triage' },
    }, res)
    expect(res._body().overall_verdict).toBe('APPROVED')
    expect(res._body().criteria).toHaveLength(1)
  })
})
