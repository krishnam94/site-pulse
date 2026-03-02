/**
 * Vercel Serverless Function: /api/poll
 *
 * Check the status of a Marble world generation operation.
 * Called every 5 seconds by the frontend until done: true.
 *
 * POST JSON body: { operation_id: string }
 * Returns:
 *   - { done: false } if still processing
 *   - { done: true, world_id, view_url, splat_url, thumbnail_url, collider_url } when complete
 *   - { done: true, error: string } if the operation failed
 */

import { setCors, handlePreflight } from './_lib/anthropic.js'

const API_BASE = 'https://api.worldlabs.ai/marble/v1'

async function marbleRequest(path) {
  const res = await fetch(`${API_BASE}/${path}`, {
    headers: {
      'WLT-Api-Key': process.env.WLT_API_KEY,
      'Content-Type': 'application/json',
    },
  })
  if (!res.ok) {
    const errorText = await res.text()
    throw new Error(`Marble API ${res.status}: ${errorText}`)
  }
  return res.json()
}

export default async function handler(req, res) {
  setCors(res)
  if (handlePreflight(req, res)) return

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' })
  }

  if (!process.env.WLT_API_KEY) {
    return res.status(500).json({ error: 'WLT_API_KEY is not configured on the server.' })
  }

  try {
    const { operation_id } = req.body || {}
    if (!operation_id) {
      return res.status(400).json({ error: 'Missing required field: operation_id' })
    }

    const op = await marbleRequest(`operations/${operation_id}`)

    if (!op.done) {
      return res.status(200).json({ done: false })
    }

    if (op.error) {
      return res.status(200).json({ done: true, error: JSON.stringify(op.error) })
    }

    const worldId = op.response?.world_id
    if (!worldId) {
      return res.status(200).json({ done: true, error: 'Generation completed but no world_id returned.' })
    }

    // Fetch world details
    const world = await marbleRequest(`worlds/${worldId}`)

    // The Marble API returns spz in assets.splats.spz_urls.full_res
    // Fall back to top-level spz_urls[0] if that path doesn't exist
    const splatUrl =
      world.assets?.splats?.spz_urls?.full_res ||
      world.spz_urls?.[0] ||
      null

    return res.status(200).json({
      done: true,
      world_id: worldId,
      view_url: `https://marble.worldlabs.ai/world/${worldId}`,
      splat_url: splatUrl,
      thumbnail_url: world.thumbnail_url || null,
      collider_url: world.collider_mesh_url || null,
    })
  } catch (error) {
    console.error('Poll error:', error)
    return res.status(500).json({ error: error.message })
  }
}
