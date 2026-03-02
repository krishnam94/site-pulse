/**
 * Vercel Serverless Function: /api/validate
 *
 * Validates whether an AI-generated 3D world thumbnail is of sufficient
 * quality for spatial assessment. Sends the thumbnail to Claude for
 * evaluation.
 *
 * POST JSON body: { thumbnail_base64: string }
 * Returns: { usable: boolean, issues: string[], confidence: number, notes: string }
 */

import { callClaude, setCors, handlePreflight } from "./_lib/anthropic.js";

const VALIDATION_PROMPT = `Evaluate this AI-generated 3D environment for spatial assessment suitability.
Check: (1) Coherent interior space with distinguishable walls/floor/ceiling?
(2) Sufficient visual clarity to estimate room dimensions and proportions?
(3) Are key features (windows, doors, furniture) recognizable?
(4) Any rendering artifacts that would prevent reliable assessment?
Return valid JSON only (no markdown wrapping): {"usable": bool, "issues": string[], "confidence": float, "notes": string}`;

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
    const { thumbnail_base64 } = req.body || {};

    if (!thumbnail_base64) {
      return res.status(400).json({ error: "Missing required field: thumbnail_base64" });
    }

    const result = await callClaude({
      systemPrompt:
        "You are an AI-generated 3D environment quality assessor. Return only valid JSON, no markdown fences.",
      userText: VALIDATION_PROMPT,
      images: [{ base64: thumbnail_base64, mediaType: "image/png" }],
      maxTokens: 1024,
    });

    return res.status(200).json(result);
  } catch (error) {
    console.error("Validate error:", error);
    return res.status(500).json({ error: error.message });
  }
}
