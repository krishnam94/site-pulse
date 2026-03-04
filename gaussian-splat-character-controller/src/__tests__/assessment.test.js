import { describe, it, expect } from 'vitest'
import { normalizeTier, getPassCount, calcVerdict, buildVerdictMessage, escHtml } from '../assessment.js'

describe('normalizeTier', () => {
  it('passes through integers unchanged', () => {
    expect(normalizeTier(1)).toBe(1)
    expect(normalizeTier(2)).toBe(2)
    expect(normalizeTier(3)).toBe(3)
  })

  it('maps string tiers to integers', () => {
    expect(normalizeTier('spatial')).toBe(1)
    expect(normalizeTier('environmental')).toBe(2)
    expect(normalizeTier('operational')).toBe(3)
  })

  it('defaults unknown strings to tier 3', () => {
    expect(normalizeTier('unknown')).toBe(3)
    expect(normalizeTier('')).toBe(3)
  })
})

describe('getPassCount', () => {
  const criteria = [
    { id: 1, passed: true },
    { id: 2, passed: true },
    { id: 3, passed: false },
    { id: 4, passed: false },
    { id: 5, passed: true },
  ]

  it('counts passing criteria with no overrides', () => {
    expect(getPassCount(criteria, {})).toBe(3)
  })

  it('applies override to flip a pass to fail', () => {
    expect(getPassCount(criteria, { 1: { passed: false } })).toBe(2)
  })

  it('applies override to flip a fail to pass', () => {
    expect(getPassCount(criteria, { 3: { passed: true } })).toBe(4)
  })

  it('returns 0 for empty criteria', () => {
    expect(getPassCount([], {})).toBe(0)
  })

  it('returns 0 for null/undefined criteria', () => {
    expect(getPassCount(null, {})).toBe(0)
    expect(getPassCount(undefined, {})).toBe(0)
  })
})

describe('calcVerdict', () => {
  it('returns APPROVED for 8+ passes', () => {
    expect(calcVerdict(8)).toBe('APPROVED')
    expect(calcVerdict(9)).toBe('APPROVED')
    expect(calcVerdict(10)).toBe('APPROVED')
  })

  it('returns CONDITIONAL for 5-7 passes', () => {
    expect(calcVerdict(5)).toBe('CONDITIONAL')
    expect(calcVerdict(6)).toBe('CONDITIONAL')
    expect(calcVerdict(7)).toBe('CONDITIONAL')
  })

  it('returns REJECTED for 0-4 passes', () => {
    expect(calcVerdict(0)).toBe('REJECTED')
    expect(calcVerdict(3)).toBe('REJECTED')
    expect(calcVerdict(4)).toBe('REJECTED')
  })

  it('boundary: 7 is CONDITIONAL, 8 is APPROVED', () => {
    expect(calcVerdict(7)).toBe('CONDITIONAL')
    expect(calcVerdict(8)).toBe('APPROVED')
  })

  it('boundary: 4 is REJECTED, 5 is CONDITIONAL', () => {
    expect(calcVerdict(4)).toBe('REJECTED')
    expect(calcVerdict(5)).toBe('CONDITIONAL')
  })
})

describe('buildVerdictMessage', () => {
  it('includes pass count and total in all verdicts', () => {
    expect(buildVerdictMessage('APPROVED', 9, 10)).toContain('9/10')
    expect(buildVerdictMessage('CONDITIONAL', 6, 10)).toContain('6/10')
    expect(buildVerdictMessage('REJECTED', 3, 10)).toContain('3/10')
  })

  it('uses correct language for each verdict', () => {
    expect(buildVerdictMessage('APPROVED', 8, 10)).toContain('meets')
    expect(buildVerdictMessage('CONDITIONAL', 6, 10)).toContain('modifications')
    expect(buildVerdictMessage('REJECTED', 3, 10)).toContain('does not meet')
  })
})

describe('escHtml', () => {
  it('escapes < and >', () => {
    expect(escHtml('<script>')).toBe('&lt;script&gt;')
  })

  it('escapes &', () => {
    expect(escHtml('A & B')).toBe('A &amp; B')
  })

  it('escapes quotes', () => {
    expect(escHtml('"hello"')).toBe('&quot;hello&quot;')
  })

  it('returns empty string for falsy input', () => {
    expect(escHtml(null)).toBe('')
    expect(escHtml(undefined)).toBe('')
    expect(escHtml('')).toBe('')
  })

  it('does not escape safe characters', () => {
    expect(escHtml('Hello World 123')).toBe('Hello World 123')
  })
})
