/**
 * Pure logic functions for WHO clinic assessment.
 * Extracted from main.js to enable unit testing.
 * These functions take state as arguments rather than reading appState directly.
 */

/** Map tier string (from API) or tier number (from mock) to the container number 1/2/3. */
export function normalizeTier(tier) {
  if (typeof tier === 'number') return tier
  const map = { spatial: 1, environmental: 2, operational: 3 }
  return map[tier] ?? 3
}

/**
 * Count criteria that pass, accounting for user overrides.
 * @param {Array} criteria - Array of criterion objects with { id, passed }
 * @param {Object} overrides - Map of criterionId -> { passed: boolean }
 */
export function getPassCount(criteria, overrides) {
  if (!criteria || criteria.length === 0) return 0
  return criteria.reduce((count, c) => {
    const override = overrides[c.id]
    const passed = override ? override.passed : c.passed
    return count + (passed ? 1 : 0)
  }, 0)
}

/**
 * Calculate the overall verdict based on pass count.
 * APPROVED: 8+ pass, CONDITIONAL: 5-7, REJECTED: 0-4
 */
export function calcVerdict(passCount) {
  if (passCount >= 8) return 'APPROVED'
  if (passCount >= 5) return 'CONDITIONAL'
  return 'REJECTED'
}

/**
 * Build the verdict message string.
 */
export function buildVerdictMessage(verdict, passCount, total) {
  if (verdict === 'APPROVED') {
    return `${passCount}/${total} criteria passed. Site meets WHO/MSF/Sphere standards for mobile clinic deployment.`
  }
  if (verdict === 'CONDITIONAL') {
    return `${passCount}/${total} criteria passed. Site may be suitable with modifications. Address failing criteria before deployment.`
  }
  return `Only ${passCount}/${total} criteria passed. Site does not meet minimum standards. Consider alternative locations.`
}

/** Simple HTML escape to prevent XSS from API response data. */
export function escHtml(str) {
  if (!str) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
