# Mobile Clinic Site Planner

AI-powered 3D site assessment tool for humanitarian field clinics. Upload a photo of any space, generate an immersive 3D walkthrough, and get a WHO-grounded compliance verdict in under 60 seconds.

## The Problem

Field coordinators need to assess potential clinic sites (classrooms, warehouses, tents) for WHO compliance before deploying medical teams. Today this requires sending scouts to each location - slow, expensive, and doesn't scale.

## The Solution

1. **Upload** a photo of any space
2. **Generate** a navigable 3D world via World Labs Marble API (30-60 seconds)
3. **Walk through** the space in first-person with physics-based controls
4. **Get a verdict** - Claude AI evaluates 10 WHO-grounded criteria across 3 tiers
5. **Download** a PDF assessment report

10x more sites assessed in the same time. Pre-approve sites for next month's deployment without sending a scout.

## Demo

**Site A - Village Hall (APPROVED)**
Spacious gymnasium conversion. Wide aisles (2.4m+), good natural lighting, adequate bed spacing.

**Site B - Village Classroom (REJECTED)**
Cramped classroom. Narrow passages, insufficient spacing (1.2m between beds), limited egress.

Both demo sites work without API keys.

## Tech Stack

| Layer | Tech |
|-------|------|
| 3D Rendering | Three.js + Spark.js (Gaussian splats) |
| Physics | Rapier3D (character controller, collisions) |
| 3D Generation | World Labs Marble API (image-to-3D) |
| AI Assessment | Claude Sonnet (10-criterion WHO compliance) |
| Backend | Vercel Serverless (Node.js) |
| Rate Limiting | Upstash Redis (atomic INCR+EXPIRE pipeline) |
| PDF Export | jsPDF (client-side report generation) |
| Testing | Vitest (43 tests) |

## WHO Assessment Framework

10 criteria grounded in WHO EMT Blue Book 2021, MSF CTC Guidelines, Sphere Handbook 2018, and iHFG standards.

**Tier 1 - Spatial** (visually assessable from 3D walkthrough):
- Floor space (7.5m per bed, MSF)
- Bed spacing (2.5m centre-to-centre, iHFG)
- Circulation width (1.2-2.0m for stretchers)
- Ceiling height (2.7m minimum)
- Emergency egress (2 exits, <30m travel distance)

**Tier 2 - Environmental** (partially assessable):
- Natural lighting (100 lux minimum, EN 12464-1)
- Ventilation potential (60 l/s/patient, WHO)
- Functional zoning (one-way flow)

**Tier 3 - Operational** (flagged for on-site verification):
- WASH proximity (water <30m, toilets 1:20)
- Accessibility (ramps, door widths, wheelchair turning)

**Verdict**: APPROVED (8-10 pass) / CONDITIONAL (5-7) / REJECTED (0-4)

## Architecture

```
Photo Upload
    │
    ▼
/api/generate ──► World Labs Marble API ──► operation_id
    │                                            │
    │         /api/poll (every 5s) ◄─────────────┘
    │              │
    │              ▼ (splat_url ready)
    │
    ├──► /api/validate ──► Claude quality gate
    │              │
    │              ▼ (quality OK)
    │
    ├──► 3D Walkthrough (Three.js + Spark + Rapier3D)
    │
    └──► /api/assess ──► Claude 10-criterion evaluation
                   │
                   ▼
              Verdict + PDF Report
```

**Key patterns:**
- Async generation with frontend polling (Vercel timeout workaround)
- Atomic Redis rate limiting (INCR+EXPIRE in single pipeline)
- Quality gate prevents wasted Claude calls on failed 3D generations
- All API responses sanitized with `escHtml()` to prevent XSS
- Tier normalization handles API strings and mock data integers

## Quick Start

```bash
# Frontend (demo sites work without API keys)
cd gaussian-splat-character-controller
npm install
npm run dev

# Full functionality requires env vars:
# WLT_API_KEY, ANTHROPIC_API_KEY, UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN
```

## Testing

```bash
cd gaussian-splat-character-controller
npx vitest run --root ..
# 43 tests: assessment logic, API handlers, rate limiting, Claude integration
```

## Project Structure

```
├── gaussian-splat-character-controller/
│   ├── src/
│   │   ├── main.js              # Core app (scene, physics, UI flow)
│   │   ├── assessment.js        # Pure logic (verdict, tiers, escaping)
│   │   └── __tests__/           # Frontend unit tests
│   ├── public/
│   │   ├── worlds.json          # Pre-generated demo site configs
│   │   ├── source_images/       # Reference photos
│   │   └── *.spz                # Gaussian splat data
│   └── package.json
├── api/                         # Vercel serverless functions
│   ├── generate.js              # Photo to 3D world
│   ├── poll.js                  # Check generation status
│   ├── assess.js                # Claude WHO assessment
│   ├── validate.js              # Claude quality gate
│   ├── gate.js                  # Rate limit check
│   ├── _lib/
│   │   ├── anthropic.js         # Claude client + CORS helpers
│   │   └── redis.js             # Upstash rate limiting
│   └── __tests__/               # API unit tests
├── clinic_planner/              # Flask prototype (alternate UI)
├── vercel.json                  # Deployment config
└── WHO_TECHNICAL_STANDARDS.md   # Full reference (15 source documents)
```

## Built at World Labs Hackathon (Feb 2026)

Built in a weekend. The 3D generation, AI assessment pipeline, rate limiting, testing, and Vercel deployment were all done during the hackathon. The WHO standards research and assessment framework were developed to ground the AI verdicts in legitimate humanitarian guidelines.

## License

MIT
