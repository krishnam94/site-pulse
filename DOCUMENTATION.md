# Mobile Clinic Site Planner - Documentation

## Project Overview

A 3D walkthrough tool for evaluating potential mobile clinic sites against WHO field clinic standards. Site coordinators can upload photos of locations, generate 3D environments, and assess WHO compliance during an immersive first-person walkthrough.

---

## What We Built

### Core Features

1. **Landing Page** (`index.html`)
   - Image upload with drag-and-drop support
   - Pre-generated demo site cards with thumbnails
   - WHO compliance badges (Compliant / Non-Compliant)

2. **3D Walkthrough** (`src/main.js`)
   - First-person character controller with physics (Rapier3D)
   - Gaussian splat rendering (Spark.js)
   - Post-processing effects (bloom, vignette, chromatic aberration)
   - WASD movement, mouse look, shift to run, space to jump

3. **WHO Compliance Overlay**
   - Side panel showing 5 key WHO specifications
   - Checkmarks (pass) or X marks (fail) for each criterion
   - Source images display (when available)

4. **Verdict System**
   - APPROVED / REJECTED verdict after walkthrough
   - "Try Other Site" quick switching
   - Back to menu option

---

## Technical Architecture

### Files Structure

```
gaussian-splat-character-controller/
├── index.html              # Landing page with site selector
├── src/
│   ├── main.js            # Core app logic, Three.js, physics
│   └── style.css          # All UI styling
├── public/
│   ├── worlds.json        # Site configurations
│   ├── models/            # Collider meshes (.glb)
│   └── thumbnails/        # Site preview images
```

### Key Technologies

| Technology | Purpose |
|------------|---------|
| Three.js | 3D rendering engine |
| Spark.js (@sparkjsdev/spark) | Gaussian splat rendering |
| Rapier3D | Physics engine (character controller, collisions) |
| Vite | Build tool and dev server |
| World Labs Marble API | 3D world generation from images/text |

### World Configuration (`worlds.json`)

```json
{
  "id": "site-id",
  "name": "Display Name",
  "splat": {
    "url": "https://cdn.marble.worldlabs.ai/..._sand.spz",
    "scale": 5,
    "position": [0, 0, 0],
    "rotation": 0,
    "rotationX": 3.14159  // Flip 180° if upside down
  },
  "collider": null,  // Or { "url": "/models/collider.glb", ... }
  "spawn": {
    "position": [0, -3, 0]  // Adjust Y for ground level
  },
  "whoCompliance": { ... },
  "verdict": "APPROVED" | "REJECTED"
}
```

---

## Lessons Learned

### 1. Splat Orientation
- World Labs splats may load upside down
- **Fix**: Set `rotationX: 3.14159` (180°) in config

### 2. Ground Plane for Physics
- Generated worlds don't include collision meshes
- **Fix**: Create a Rapier cuboid collider at spawn height
- Ground surface = `spawn.y - 0.5` (accounts for collider thickness)

### 3. Spawn Position Tuning
- Default y=2 is often too high (bird's eye view)
- **Fix**: Lower spawn to y=-3 or adjust per-world
- Camera is at `spawn.y + 1.125` (eye height)

### 4. Physics Timing
- Ground collider must exist before character spawns
- **Fix**: Call `world.step()` after creating collider, before setting character position

### 5. World Labs API Response Structure
- SPZ URLs are in `assets.splats.spz_urls.full_res`
- Thumbnails in `assets.thumbnail_url`
- Collider meshes often `null` (not generated)

---

## World Labs API Usage

### Generate World from Text
```python
result = api_fetch("worlds:generate", "POST", {
    "display_name": "My World",
    "world_prompt": {
        "type": "text",
        "text_prompt": "Description of the scene..."
    },
    "model": "Marble 0.1-mini"  # or "Marble 0.1-plus" for quality
})
```

### Generate World from Image
```python
result = api_fetch("worlds:generate", "POST", {
    "world_prompt": {
        "type": "image",
        "text_prompt": "Optional description overlay",
        "image_prompt": {
            "source": "data_base64",
            "data_base64": base64_image_string
        }
    },
    "model": "Marble 0.1-mini"
})
```

### Poll for Completion
```python
while True:
    op = api_fetch(f"operations/{operation_id}")
    if op.get("done"):
        world_id = op["response"]["world_id"]
        break
    time.sleep(5)
```

### Get World Details
```python
world = api_fetch(f"worlds/{world_id}")
spz_url = world["assets"]["splats"]["spz_urls"]["full_res"]
```

---

## Running the App

```bash
cd gaussian-splat-character-controller
npm install
npm run dev -- --port 3000
```

Open http://localhost:3000

---

## Demo Flow (User-Driven Assessment)

1. **Landing**: User sees upload area + pre-generated demo sites
2. **Select Site**: Click a site card to load
3. **Loading**: Shows progress while fetching splat
4. **Walkthrough**: First-person exploration with interactive WHO checklist
5. **Assessment**: User checks off each WHO requirement as they verify it
   - Floor Space (7.5m²/bed)
   - Aisle Width (1.2m min)
   - Natural Lighting
   - Patient Flow Zones
   - Emergency Access
6. **Submit**: Click "Submit Assessment" to see verdict based on user's checks
   - **APPROVED**: All 5 requirements checked
   - **CONDITIONAL**: 3-4 requirements checked
   - **REJECTED**: 0-2 requirements checked
7. **Compare**: "Try Other Site" to quickly switch

---

## Generated Demo Worlds

### Approved Site (Warehouse)
- **World ID**: `15bec260-1a2b-4506-8d2b-114543641e08`
- **Prompt**: Spacious medical triage in gymnasium/warehouse, wide aisles, large windows
- **SPZ**: `https://cdn.marble.worldlabs.ai/15bec260-1a2b-4506-8d2b-114543641e08/b7d65fd4-a4cb-41b0-8428-1133d501e924_sand.spz`

### Rejected Site (Classroom)
- **World ID**: `999f3b67-513d-4ee4-9548-7ad57482dfab`
- **Prompt**: Cramped makeshift medical area, narrow passages, cluttered exits
- **SPZ**: `https://cdn.marble.worldlabs.ai/999f3b67-513d-4ee4-9548-7ad57482dfab/d4d5a6fb-3197-40d7-91a2-b607b766be76_sand.spz`

---

## Future Improvements

1. **User-driven WHO assessment** - Let verifiers check/uncheck criteria themselves
2. **Measurement tools** - Ruler/tape measure for aisle widths
3. **Annotation system** - Mark problem areas in 3D
4. **Report generation** - Export PDF assessment report
5. **Multiple camera views** - Overview mode vs first-person
