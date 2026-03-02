/**
 * Shared helper for calling the Anthropic Claude API.
 * Used by assess.js and validate.js to avoid code duplication.
 */

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_MODEL = "claude-sonnet-4-6";
const ANTHROPIC_VERSION = "2023-06-01";

/**
 * Build an image content block for the Claude API.
 * @param {string} base64Data - Base64-encoded image data (no data URI prefix).
 * @param {string} [mediaType="image/png"] - MIME type of the image.
 * @returns {object} Claude image content block.
 */
function imageBlock(base64Data, mediaType = "image/png") {
  // Strip data URI prefix if present
  const data = base64Data.includes(",")
    ? base64Data.split(",")[1]
    : base64Data;

  return {
    type: "image",
    source: {
      type: "base64",
      media_type: mediaType,
      data,
    },
  };
}

/**
 * Call Claude with a prompt and optional images, returning the parsed JSON from its response.
 *
 * @param {object} options
 * @param {string} options.systemPrompt - System-level instruction (optional).
 * @param {string} options.userText - The user text prompt.
 * @param {Array<{base64: string, mediaType?: string}>} [options.images] - Images to include.
 * @param {number} [options.maxTokens=4096] - Max tokens for the response.
 * @returns {Promise<object>} Parsed JSON from Claude's response.
 */
async function callClaude({ systemPrompt, userText, images = [], maxTokens = 4096 }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY environment variable is not set.");
  }

  // Build content array: images first, then text
  const content = [];
  for (const img of images) {
    content.push(imageBlock(img.base64, img.mediaType || "image/png"));
  }
  content.push({ type: "text", text: userText });

  const body = {
    model: ANTHROPIC_MODEL,
    max_tokens: maxTokens,
    messages: [{ role: "user", content }],
  };

  if (systemPrompt) {
    body.system = systemPrompt;
  }

  const response = await fetch(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Anthropic API error ${response.status}: ${errorText}`);
  }

  const result = await response.json();

  // Extract text from the first text content block
  const textBlock = result.content?.find((b) => b.type === "text");
  if (!textBlock) {
    throw new Error("No text content in Claude response.");
  }

  // Parse JSON from the response, stripping any markdown fences
  const raw = textBlock.text.trim();
  const jsonStr = raw.startsWith("```")
    ? raw.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "")
    : raw;

  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    throw new Error(`Failed to parse JSON from Claude response: ${e.message}\nRaw: ${raw}`);
  }
}

/** Set CORS headers on a Vercel response. */
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

/**
 * Handle OPTIONS preflight. Returns true if the request was a preflight (caller should return).
 */
function handlePreflight(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return true
  }
  return false
}

export { callClaude, imageBlock, setCors, handlePreflight };
