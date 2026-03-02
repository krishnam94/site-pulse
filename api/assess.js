/**
 * Vercel Serverless Function: /api/assess
 *
 * Sends source photos and a generated 3D thumbnail to Claude for
 * WHO field clinic compliance assessment against international
 * humanitarian healthcare facility standards.
 *
 * POST JSON body: {
 *   source_images: string[],      // base64-encoded source photos
 *   thumbnail_base64: string,     // base64-encoded 3D world thumbnail
 *   clinic_type: string           // triage | pharmacy | consultation | vaccination
 * }
 */

import { callClaude, setCors, handlePreflight } from "./_lib/anthropic.js";

/**
 * Build the full assessment prompt with the clinic type and image count.
 */
function buildAssessmentPrompt(clinicType, imageCount) {
  return `You are a WHO field clinic compliance assessor. Analyze this space against international humanitarian healthcare facility standards.

CLINIC TYPE: ${clinicType}

You are provided with ${imageCount} source photo(s) of the site and a thumbnail of the AI-generated 3D environment. Use all images to inform your assessment.

Assess each criterion below. For each, provide:
- passed: boolean
- confidence: 0.0-1.0 (how certain based on visual evidence)
- reasoning: 2-3 technical sentences citing the specific standard
- recommendation: if failed, specific actionable fix (empty string if passed)
- source: the standard document referenced
- requires_onsite: boolean (true if visual assessment is insufficient)

TIER 1 — SPATIAL:
1. FLOOR SPACE: Estimate usable floor area per potential patient position. Standard: >=4 m² per bedridden patient (MSF CTC Guidelines). Consider: room geometry, obstructions, furniture footprint.
2. BED SPACING: Estimate centre-to-centre spacing between patient positions. Standard: >=2.5 m general ward (iHFG / NHS Scotland NIPCM). Consider: infection control buffer, staff access.
3. CIRCULATION WIDTH: Estimate primary aisle/corridor widths. Standard: >=2.0 m for patient bed/trolley transport (iHFG); >=1.6 m public (iHFG). Consider: bottlenecks, door clearances.
4. CEILING HEIGHT: Estimate floor-to-ceiling height from proportions. Standard: >=2.7 m patient areas (iHFG). Consider: ventilation volume, overhead equipment clearance.
5. EMERGENCY EGRESS: Count and assess exit routes. Standard: >=2 exits, <=30 m travel distance, >=900 mm clear door width (NFPA 101 / ADA). Consider: obstructions, exit signage potential.

TIER 2 — ENVIRONMENTAL:
6. NATURAL LIGHTING: Assess window area and placement. Standard: 100 lux minimum patient ward, 300 lux bedside tasks (EN 12464-1). Consider: window-to-floor ratio, room depth, glare risk.
7. VENTILATION POTENTIAL: Assess natural ventilation feasibility. Standard: 60 l/s/patient general ward, >=6 ACH existing buildings (WHO 2009). Consider: cross-ventilation, operable windows, room volume.
8. FUNCTIONAL ZONING: Can intake, treatment, storage, dirty utility be separated? Standard: one-way patient flow, clean→dirty airflow (iHFG / WHO IPC). Consider: room shape, entry points, partitioning potential.

TIER 3 — OPERATIONAL (flag for on-site verification):
9. WASH PROXIMITY: Any visible water/sanitation infrastructure? Standard: water point <30 m, toilets 1:20 inpatients (WHO WASH HCF 2015 / MSF). Note: visual assessment limited — flag for field verification.
10. ACCESSIBILITY: Assess physical accessibility. Standard: ramp gradient <=1:12, door >=900 mm, 1500 mm turning circle (ADA / iHFG). Consider: steps, narrow doorways, level changes.

Return valid JSON only (no markdown wrapping):
{
  "criteria": [
    {
      "id": 1,
      "name": "Floor Space",
      "tier": "spatial",
      "passed": true,
      "confidence": 0.85,
      "reasoning": "...",
      "recommendation": "...",
      "source": "MSF CTC Guidelines",
      "standard": ">=4 m² per bedridden patient",
      "requires_onsite": false
    }
  ],
  "overall_verdict": "APPROVED | CONDITIONAL | REJECTED",
  "verdict_reasoning": "2-3 sentences summarizing the assessment."
}

Verdict logic: APPROVED (8-10 pass) | CONDITIONAL (5-7 pass) | REJECTED (0-4 pass)`;
}

export default async function handler(req, res) {
  setCors(res)
  if (handlePreflight(req, res)) return

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY is not configured on the server." });
  }

  try {
    const {
      source_images = [],
      thumbnail_base64,
      clinic_type = "triage",
    } = req.body || {};

    if (!source_images.length && !thumbnail_base64) {
      return res.status(400).json({
        error: "Provide at least one source image or a thumbnail.",
      });
    }

    // Build image list: source photos first, then thumbnail
    const images = [];
    for (const img of source_images) {
      images.push({ base64: img, mediaType: "image/png" });
    }
    if (thumbnail_base64) {
      images.push({ base64: thumbnail_base64, mediaType: "image/png" });
    }

    const totalImages = images.length;
    const prompt = buildAssessmentPrompt(clinic_type, source_images.length);

    const assessment = await callClaude({
      systemPrompt:
        "You are a WHO field clinic compliance assessor. Return only valid JSON, no markdown fences.",
      userText: prompt,
      images,
      maxTokens: 4096,
    });

    return res.status(200).json(assessment);
  } catch (error) {
    console.error("Assess error:", error);
    return res.status(500).json({ error: error.message });
  }
}
