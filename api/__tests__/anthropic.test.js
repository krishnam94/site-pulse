import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { callClaude, imageBlock, setCors, handlePreflight } from '../_lib/anthropic.js'

describe('imageBlock', () => {
  it('returns a valid image content block', () => {
    const block = imageBlock('abc123')
    expect(block).toEqual({
      type: 'image',
      source: { type: 'base64', media_type: 'image/png', data: 'abc123' },
    })
  })

  it('strips data URI prefix', () => {
    const block = imageBlock('data:image/jpeg;base64,/9j/abc')
    expect(block.source.data).toBe('/9j/abc')
  })

  it('respects custom media type', () => {
    const block = imageBlock('abc', 'image/jpeg')
    expect(block.source.media_type).toBe('image/jpeg')
  })
})

describe('callClaude', () => {
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete process.env.ANTHROPIC_API_KEY
  })

  it('throws if ANTHROPIC_API_KEY is missing', async () => {
    delete process.env.ANTHROPIC_API_KEY
    await expect(callClaude({ userText: 'test', images: [] })).rejects.toThrow('ANTHROPIC_API_KEY')
  })

  it('parses clean JSON response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        content: [{ type: 'text', text: '{"usable": true, "issues": []}' }],
      }),
    }))
    const result = await callClaude({ userText: 'test', images: [] })
    expect(result).toEqual({ usable: true, issues: [] })
  })

  it('strips markdown fences from JSON response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        content: [{ type: 'text', text: '```json\n{"usable": true}\n```' }],
      }),
    }))
    const result = await callClaude({ userText: 'test', images: [] })
    expect(result.usable).toBe(true)
  })

  it('throws on malformed JSON response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        content: [{ type: 'text', text: 'not valid json here' }],
      }),
    }))
    await expect(callClaude({ userText: 'test', images: [] })).rejects.toThrow('Failed to parse JSON')
  })

  it('throws on API error response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: () => Promise.resolve('Unauthorized'),
    }))
    await expect(callClaude({ userText: 'test', images: [] })).rejects.toThrow('401')
  })
})

describe('setCors', () => {
  it('sets the correct headers', () => {
    const headers = {}
    const res = { setHeader: (k, v) => { headers[k] = v } }
    setCors(res)
    expect(headers['Access-Control-Allow-Origin']).toBe('*')
    expect(headers['Access-Control-Allow-Methods']).toContain('POST')
  })
})

describe('handlePreflight', () => {
  it('returns true and 204 for OPTIONS request', () => {
    let statusCode = null
    let ended = false
    const res = { status: (c) => ({ end: () => { ended = true; statusCode = c } }) }
    const result = handlePreflight({ method: 'OPTIONS' }, res)
    expect(result).toBe(true)
    expect(statusCode).toBe(204)
    expect(ended).toBe(true)
  })

  it('returns false for POST request', () => {
    const res = {}
    const result = handlePreflight({ method: 'POST' }, res)
    expect(result).toBe(false)
  })
})
