/**
 * Shared Redis helpers using Upstash REST API.
 * gate.js uses getRemainingUses (read-only, informational).
 * generate.js uses consumeUse (atomic INCR + EXPIRE, actual credit consumption).
 */

const DAILY_LIMIT = 5
const TTL_SECONDS = 86400 // 24 hours

function isRedisConfigured() {
  return !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN)
}

function todayKey(email) {
  const date = new Date().toISOString().split('T')[0]
  return `gate:${email.trim().toLowerCase()}:${date}`
}

async function redisExec(command) {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  })
  if (!response.ok) {
    throw new Error(`Upstash error ${response.status}: ${await response.text()}`)
  }
  const data = await response.json()
  return data.result
}

async function redisPipeline(commands) {
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  const response = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  })
  if (!response.ok) {
    throw new Error(`Upstash pipeline error ${response.status}: ${await response.text()}`)
  }
  const data = await response.json()
  return data.map((r) => r.result)
}

/**
 * Get remaining uses for an email today (read-only, does NOT consume a credit).
 * Used by gate.js to show the user how many they have left.
 */
async function getRemainingUses(email) {
  if (!isRedisConfigured()) {
    return { count: 0, remaining: DAILY_LIMIT, allowed: true }
  }
  const key = todayKey(email)
  const raw = await redisExec(['GET', key])
  const count = parseInt(raw || '0', 10)
  return {
    count,
    remaining: Math.max(0, DAILY_LIMIT - count),
    allowed: count < DAILY_LIMIT,
  }
}

/**
 * Atomically consume one generation credit for an email.
 * Uses a pipeline to INCR and set EXPIRE in a single round-trip.
 * Used by generate.js — this is where credits are actually consumed.
 */
async function consumeUse(email) {
  if (!isRedisConfigured()) {
    return { allowed: true, remaining: DAILY_LIMIT, count: 0 }
  }
  const key = todayKey(email)
  const [count] = await redisPipeline([
    ['INCR', key],
    ['EXPIRE', key, String(TTL_SECONDS)],
  ])
  const allowed = count <= DAILY_LIMIT
  const remaining = Math.max(0, DAILY_LIMIT - count)
  return { allowed, remaining, count }
}

export { getRemainingUses, consumeUse, DAILY_LIMIT, isRedisConfigured }
