# SitePulse

Check the pulse of any field clinic site - AI-powered 3D assessment against WHO standards.

Upload a photo of any space, generate an immersive 3D walkthrough, and get a WHO-grounded compliance verdict in under 60 seconds.

## The Problem

Field coordinators need to assess potential clinic sites (classrooms, warehouses, tents) for WHO compliance before deploying medical teams. Today this requires sending scouts to each location - slow, expensive, and doesn't scale.

## How It Works

1. **Upload** a photo of any space
2. **Generate** a navigable 3D world via World Labs Marble API (30-60 seconds)
3. **Walk through** the space in first-person with physics-based controls
4. **Get a verdict** - Claude AI evaluates 10 WHO-grounded criteria across 3 tiers
5. **Download** a PDF assessment report

10x more sites assessed in the same time. Pre-approve sites for next month's deployment without sending a scout.

## Demo

Two pre-generated sites are included (no API key required):

- **Site A - Village Hall (APPROVED)**: spacious gymnasium conversion, wide aisles (2.4m+), good natural lighting, adequate bed spacing
- **Site B - Village Classroom (REJECTED)**: cramped classroom, narrow passages, insufficient spacing (1.2m between beds), limited egress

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

10 criteria grounded in established humanitarian and healthcare facility standards:

| Tier | Criteria | Assessable from |
|------|----------|----------------|
| **Spatial** | Floor space, bed spacing, circulation width, ceiling height, emergency egress | 3D walkthrough |
| **Environmental** | Natural lighting, ventilation potential, functional zoning | Images + walkthrough |
| **Operational** | WASH proximity, accessibility | Flagged for on-site verification |

**Verdict**: APPROVED (8-10 pass) / CONDITIONAL (5-7) / REJECTED (0-4)

### Source Standards

| Standard | Used for | Reference |
|----------|----------|-----------|
| [WHO EMT Blue Book](https://extranet.who.int/emt/sites/default/files/BlueBook2021.pdf) (2021) | Facility classification, triage flow | WHO Emergency Medical Teams |
| [Sphere Handbook](https://spherestandards.org/wp-content/uploads/Sphere-Handbook-2018-EN.pdf) (2018) | Minimum shelter area (3.5 m²/person) | Humanitarian Charter |
| [MSF Public Health Engineering](https://medicalguidelines.msf.org/) (2010) | Bed space (4 m²/patient), CTC layout | MSF Field Guidelines |
| [iHFG Space Standards](https://healthfacilityguidelines.com/) | Bed spacing (2.5m), corridor widths, ceiling height | International Health Facility Guidelines |
| [WHO WASH in HCF](https://iris.who.int/bitstream/handle/10665/154588/9789241508476_eng.pdf) (2015) | Water access, sanitation ratios | WHO/UNICEF |
| [WHO Natural Ventilation](https://apps.who.int/iris/bitstream/handle/10665/44167/9789241547857_eng.pdf) (2009) | Ventilation (60 l/s/patient) | Infection Prevention and Control |
| EN 12464-1 | Lighting levels (100 lux general ward) | European Lighting Standard |
| [ADA Standards](https://www.access-board.gov/ada/guides/chapter-4-ramps-and-curb-ramps/) | Ramp gradients, door widths, wheelchair access | US Access Board |

Full standards reference with all 15 source documents: [`WHO_TECHNICAL_STANDARDS.md`](WHO_TECHNICAL_STANDARDS.md)

## Architecture

```
Photo Upload
    |
    v
/api/generate --> World Labs Marble API --> operation_id
    |                                            |
    |         /api/poll (every 5s) <-------------+
    |              |
    |              v (splat_url ready)
    |
    +---> /api/validate --> Claude quality gate
    |              |
    |              v (quality OK)
    |
    +---> 3D Walkthrough (Three.js + Spark + Rapier3D)
    |
    +---> /api/assess --> Claude 10-criterion evaluation
                   |
                   v
              Verdict + PDF Report
```

**Key patterns:**
- Async generation with frontend polling (Vercel timeout workaround)
- Atomic Redis rate limiting (INCR+EXPIRE in single pipeline)
- Quality gate prevents wasted Claude calls on failed 3D generations
- All API responses sanitized with `escHtml()` to prevent XSS
- Tier normalization handles API strings and mock data integers

## Project Structure

```
gaussian-splat-character-controller/   # Frontend
  src/
    main.js            # App logic, walkthrough, assessment UI
    assessment.js      # Pure logic (verdict, tiers, escaping)
    style.css          # Dark theme UI
    __tests__/         # Frontend unit tests
  public/
    worlds.json        # Pre-generated demo site configs

api/                                   # Vercel serverless functions
  generate.js          # Photo -> Marble API -> operation_id
  poll.js              # GET /operations/{id} -> done + world data
  gate.js              # Read-only rate limit check
  assess.js            # Claude 10-criterion WHO assessment
  validate.js          # Claude world quality gate
  _lib/
    anthropic.js       # Claude client + CORS helpers
    redis.js           # Upstash rate limiting (atomic pipeline)
  __tests__/           # API unit tests

vercel.json            # Build config + API rewrites
WHO_TECHNICAL_STANDARDS.md  # Full WHO/MSF/Sphere reference
```

## Quick Start

```bash
# Frontend (demo sites work without API keys)
cd gaussian-splat-character-controller
npm install
npm run dev
```

Open `http://localhost:5173`. Pre-generated demo sites work without any API keys.

### Full functionality

Set environment variables:

| Variable | Description |
|----------|-------------|
| `WLT_API_KEY` | World Labs Marble API key |
| `ANTHROPIC_API_KEY` | Anthropic Claude API key |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |

## Testing

```bash
cd gaussian-splat-character-controller
npx vitest run --root ..
# 43 tests: assessment logic, API handlers, rate limiting, Claude integration
```

## Controls

| Input | Action |
|-------|--------|
| **Click** | Lock pointer / enter walkthrough |
| **WASD** | Move |
| **Shift** | Sprint |
| **Space** | Jump |
| **Mouse** | Look (pointer locked) |
| **ESC** | Pause menu |

## Built at World Labs Hackathon (Feb 2026)

Built in a weekend. The 3D generation, AI assessment pipeline, rate limiting, testing, and Vercel deployment were all done during the hackathon. The WHO standards research and assessment framework were developed to ground the AI verdicts in legitimate humanitarian guidelines.

## Limitations

SitePulse is a **pre-screening and triage tool**, not a replacement for on-site assessment.

- **3D worlds are AI-generated approximations**, not photogrammetric reconstructions. World Labs Marble is a generative world model - it creates plausible 3D scenes from images, not precise spatial replicas.
- **Spatial dimensions are directional estimates**, not measurements. Distances, areas, and heights inferred from generated worlds should not be treated as ground truth.
- **All assessments require on-site verification** before any clinical deployment decision. The tool helps prioritize which sites to visit first, not which sites to skip.
- **Tier 3 criteria (WASH proximity, accessibility) cannot be reliably assessed from images** and are flagged for field verification.
- **Single-image input limits coverage.** Areas not visible in the source photo are hallucinated by the model - upload multiple angles for better coverage.

Use SitePulse to screen 10 candidate sites from your desk and shortlist 3 for a field visit - not to approve a site without one.

## License

MIT
