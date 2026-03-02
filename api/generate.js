/**
 * Vercel Serverless Function: /api/generate
 *
 * Starts a 3D world generation from a site photo and clinic type.
 * Returns immediately with operation_id - poll /api/poll for completion.
 *
 * POST JSON body: { image_base64: string, clinic_type: string, use_draft: boolean, email: string }
 * Returns: { operation_id: string }
 */

import { consumeUse } from './_lib/redis.js'
import { setCors, handlePreflight } from './_lib/anthropic.js'

const API_BASE = 'https://api.worldlabs.ai/marble/v1'

const CLINIC_PROMPTS = {
  triage: `Interior of a field medical triage facility. Open floor plan approximately 12m x 8m. Hospital beds arranged in two rows with 2.5m centre-to-centre spacing, separated by privacy curtains on ceiling-mounted rails. Central aisle 2.4m wide for stretcher trolley access. Large windows on two walls providing natural daylight (100+ lux at bed level). Concrete or tiled floor, easy to clean and disinfect. Double-door emergency exit visible at far end (900mm+ clear width). Nurse station with line-of-sight to all beds. Medical supply cart positioned between bed rows. Wall-mounted hand hygiene stations. Ceiling height approximately 3m. Realistic documentary photography style.`,
  pharmacy: `Interior of a medical pharmacy and dispensary room, approximately 6m x 4m. Floor-to-ceiling shelving units along two walls with organized medicine storage. Prescription counter (1m height) separating dispensing area from patient-facing zone. Refrigerated cold chain storage unit for vaccines and temperature-sensitive medications. Lockable cabinet for controlled substances. Well-lit workspace (500 lux minimum per EN 12464-1). Clean preparation surface. Inventory management area with desk. Good natural ventilation. Non-porous flooring. Realistic documentary photography style.`,
  consultation: `Interior of a medical consultation room, approximately 4m x 3.5m. Doctor's desk with two chairs (patient and clinician). Examination table/couch against wall with privacy curtain. Wall-mounted diagnostic equipment (blood pressure monitor, otoscope). Handwashing sink near entrance. Natural light from window supplemented by overhead lighting (1000 lux at examination area). Door width 900mm+. Smooth, cleanable floor surface. Ceiling height >=2.7m. Realistic documentary photography style.`,
  vaccination: `Interior of a vaccination station in a community hall, approximately 10m x 8m. Zoned layout: registration desk near entrance, 4 vaccination chairs with privacy screens (2m spacing), cold chain refrigerator (2-8°C) near prep area, sharps disposal bins at each station, 15-minute observation waiting area with chairs (visible from nurse station). One-way patient flow: entry → register → vaccinate → observe → exit. Emergency supplies (epinephrine kit) visible. Good natural lighting. Wide aisles for wheelchair access (>=1.2m). Realistic documentary photography style.`,
}

async function marbleRequest(path, method = 'GET', body = null) {
  const url = `${API_BASE}/${path}`
  const options = {
    method,
    headers: {
      'WLT-Api-Key': process.env.WLT_API_KEY,
      'Content-Type': 'application/json',
    },
  }
  if (body) options.body = JSON.stringify(body)
  const res = await fetch(url, options)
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
    const { image_base64, clinic_type = 'triage', use_draft = true, email } = req.body || {}

    if (!image_base64) {
      return res.status(400).json({ error: 'Missing required field: image_base64' })
    }

    // Rate limit check (consumes one credit atomically)
    if (email) {
      const { allowed, remaining } = await consumeUse(email)
      if (!allowed) {
        return res.status(429).json({
          error: 'Daily generation limit reached. Try again tomorrow.',
          remaining: 0,
        })
      }
    }

    const cleanBase64 = image_base64.includes(',') ? image_base64.split(',')[1] : image_base64
    const clinicPrompt = CLINIC_PROMPTS[clinic_type] || CLINIC_PROMPTS.triage
    const model = use_draft ? 'Marble 0.1-mini' : 'Marble 0.1-plus'
    const displayName = `Clinic Site - ${clinic_type.charAt(0).toUpperCase() + clinic_type.slice(1)}`

    const result = await marbleRequest('worlds:generate', 'POST', {
      display_name: displayName,
      world_prompt: {
        type: 'image',
        image_prompt: { source: 'data_base64', data_base64: cleanBase64 },
        text_prompt: clinicPrompt,
      },
      model,
    })

    const operationId = result.operation_id
    if (!operationId) {
      return res.status(502).json({ error: 'No operation_id returned from Marble API.' })
    }

    // Return immediately - frontend polls /api/poll for completion
    return res.status(200).json({ operation_id: operationId })
  } catch (error) {
    console.error('Generate error:', error)
    return res.status(500).json({ error: error.message })
  }
}
