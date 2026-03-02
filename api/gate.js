/**
 * Vercel Serverless Function: /api/gate
 *
 * Returns remaining generation credits for an email today.
 * Read-only - does NOT consume a credit. Credit is consumed by /api/generate.
 *
 * POST JSON body: { email: string }
 * Returns: { allowed: boolean, remaining: number, total: number }
 *
 * If Upstash is not configured (dev mode), all requests return allowed: true.
 */

import { getRemainingUses, DAILY_LIMIT } from './_lib/redis.js'
import { setCors, handlePreflight } from './_lib/anthropic.js'

export default async function handler(req, res) {
  setCors(res)
  if (handlePreflight(req, res)) return

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' })
  }

  try {
    const { email } = req.body || {}
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: "Missing or invalid 'email' field." })
    }

    const { allowed, remaining } = await getRemainingUses(email)
    return res.status(200).json({ allowed, remaining, total: DAILY_LIMIT })
  } catch (error) {
    console.error('Gate error:', error)
    return res.status(500).json({ error: error.message })
  }
}
