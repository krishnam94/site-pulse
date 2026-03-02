# World Labs WL-HACK 01: Mobile Clinic Site Planner

## The Killer Demo Move

**Take a photo of the actual hackathon room and transform it into a mobile clinic in real-time.**

This single move will land hard in front of Fei-Fei Li because it demonstrates:
1. Image-to-3D in real-world conditions (not curated stock photos)
2. Practical humanitarian application of spatial intelligence
3. The "seeing into doing" transformation she talks about

---

## Your Pitch (2 Minutes)

### Opening (15 seconds)
"Every year, MSF and ICRC teams set up 10,000+ mobile clinics in schools, warehouses, and open fields. They call it 'a logistical nightmare' - because remote decision-makers can't see the space they're approving."

### Problem (30 seconds)
- Mobile health units described as "expensive to run" and a "logistical nightmare" by ICRC
- Challenges: transportation, coordination, site selection, health coverage
- Field teams use whatever free space is available - classrooms, playgrounds
- Remote coordinators approve layouts they've never seen
- Current process: photos + floor sketches + phone calls

### Solution (45 seconds)
"With Marble, a field coordinator snaps a photo of any space - a school gym, an abandoned warehouse, a tent - and in 5 minutes, headquarters can walk through a 3D visualization of that space configured as a triage area, pharmacy, or consultation room."

**Live Demo:** "Let me show you with this room right now."
1. Take photo of hackathon space
2. Generate 3D world via API
3. Show navigable environment
4. Overlay clinic zone markers

### Why This Wins (30 seconds)
- **Real problem**: 250,000+ patients/year treated by MSF mobile clinics alone
- **Perfect Marble use case**: image-to-3D, spatial visualization, remote collaboration
- **Practical scope**: achievable in 3-4 hours
- **Fei-Fei Li angle**: spatial intelligence enabling humanitarian decision-making

---

## Technical Architecture

### API Workflow

```
[Phone Photo] → [Upload to API] → [Generate World] → [Embed in Web Viewer]
                     ↓                    ↓
              media-assets:prepare    worlds:generate
                     ↓                    ↓
              Upload to signed URL   Poll operation
                     ↓                    ↓
              media_asset_id         world_id + assets
```

### Key API Endpoints

```
Base URL: https://api.worldlabs.ai/marble/v1
Auth Header: WLT-Api-Key: YOUR_API_KEY
```

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `media-assets:prepare_upload` | POST | Get signed URL for image upload |
| `worlds:generate` | POST | Start world generation |
| `operations/{id}` | GET | Poll for completion |
| `worlds/{id}` | GET | Get world details + assets |

### Models & Costs

| Model | Time | Cost | Use Case |
|-------|------|------|----------|
| Marble 0.1-mini (draft) | 30-45 sec | 230 credits (~$0.18) | Quick iteration |
| Marble 0.1-plus | ~5 min | 1,580 credits (~$1.26) | Final demo |

### Rate Limits
- 6 world generations per minute
- ~5 minutes per world generation
- Credits purchased via platform.worldlabs.ai (separate from marble.worldlabs.ai credits)

---

## Hour-by-Hour Build Plan

### Hour 1: Foundation (Setup + First Generation)

**Tasks:**
1. Set up environment
   ```bash
   cd /Users/krishnamgupta/Desktop/world_hackathon
   export WLT_API_KEY=your_key_here
   pip install requests flask
   ```

2. Test text-to-world generation
   ```bash
   python worldlabs-api-examples/generate-world-from-text.py "Emergency medical triage tent with examination tables and supply shelves"
   ```

3. Test image-to-world generation with a sample indoor photo

**Deliverable:** Confirmed API access, first successful world generation

### Hour 2: Core Demo App

**Build a simple Flask web app:**

```python
# app.py - Clinic Site Planner
from flask import Flask, request, jsonify, render_template
import requests
import base64
import time
import os

app = Flask(__name__)
API_KEY = os.environ.get("WLT_API_KEY")
API_BASE = "https://api.worldlabs.ai/marble/v1"

def api_request(path, method="GET", body=None):
    headers = {"WLT-Api-Key": API_KEY, "Content-Type": "application/json"}
    url = f"{API_BASE}/{path}"
    if method == "POST":
        return requests.post(url, json=body, headers=headers).json()
    return requests.get(url, headers=headers).json()

@app.route('/generate', methods=['POST'])
def generate_clinic():
    # Get uploaded image
    image = request.files['photo']
    image_b64 = base64.b64encode(image.read()).decode()

    # Add clinic context via text prompt
    clinic_type = request.form.get('clinic_type', 'general triage')

    # Generate world
    result = api_request("worlds:generate", "POST", {
        "display_name": f"Clinic Site - {clinic_type}",
        "world_prompt": {
            "type": "image",
            "image_prompt": {
                "source": "data_base64",
                "data_base64": image_b64
            },
            "text_prompt": f"Medical clinic setup with {clinic_type} area, examination tables, medical supply shelves, and clear pathways"
        },
        "model": "Marble 0.1-mini"  # Use draft for speed
    })

    operation_id = result["operation_id"]

    # Poll for completion
    while True:
        op = api_request(f"operations/{operation_id}")
        if op.get("done"):
            world_id = op["response"]["world_id"]
            return jsonify({
                "world_id": world_id,
                "view_url": f"https://marble.worldlabs.ai/world/{world_id}",
                "status": "complete"
            })
        time.sleep(5)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
```

**Deliverable:** Working upload → generate → view flow

### Hour 3: Polish + Zone Overlay

**Enhancements:**
1. Add clinic type selector (Triage, Pharmacy, Consultation, Vaccination)
2. Add loading state with progress indicator
3. Embed the Marble viewer directly (worlds are viewable at their URL)
4. Create side-by-side: original photo vs 3D clinic visualization

**Optional Stretch Goals:**
- Multiple clinic configurations for same space
- Export collider mesh for layout planning
- Add zone labels/annotations in the UI

### Hour 4: Demo Prep + Buffer

**Demo Script:**
1. Open app on laptop
2. Take photo of hackathon room with phone, transfer to laptop
3. Upload photo, select "Emergency Triage"
4. Show loading (30-45 seconds with draft mode)
5. Navigate the 3D space
6. "Imagine you're in Geneva, and your field team just sent this from South Sudan"

**Backup Plan:**
- Pre-generate 3 worlds before demo in case of API issues
- Have screenshots/video recording of successful generations

---

## Image Prompt Best Practices

### What Works Well
- Indoor spaces with clear depth (rooms, warehouses, gyms)
- Multiple spatial elements (floors, walls, furniture)
- Good lighting, sharp focus
- 1024x1024+ resolution, under 20MB

### What to Avoid
- Extreme close-ups
- People/faces in frame
- Blurry or dark images
- Text/logos in frame

### Pro Tip
Crop images carefully to avoid flat patches at borders. The AI will creatively expand beyond visible content.

---

## Export Capabilities

| Format | Size | Use Case |
|--------|------|----------|
| SPZ (Gaussian splat) | ~2M splats | Web viewing |
| PLY | ~2M splats | Blender/Houdini |
| Collider Mesh (GLB) | 100-200k tris | Physics/layout |
| High-Quality Mesh (GLB) | 600k-1M tris | Production |
| 360 Panorama (PNG) | 2560x1280 | Reference |

Coordinate system: OpenCV (+x left, +y down, +z forward)
For OpenGL software: scale Y and Z by -1

---

## Why This Wins in Front of Fei-Fei Li

### Her Core Thesis
From her Substack ["From Words to Worlds"](https://drfeifei.substack.com/p/from-words-to-worlds-spatial-intelligence):
- "Spatial intelligence is where visual intelligence is going"
- "Transforming seeing into doing, understanding into reasoning"
- She's spent her career on visual understanding → now 3D

### What Your Demo Shows
1. **Practical spatial intelligence**: Not just generating pretty scenes, but enabling real-world decisions
2. **Image understanding → 3D reasoning**: Exactly her research trajectory
3. **Humanitarian impact**: High-stakes decision making improved by spatial AI
4. **Real-time demonstration**: Not pre-rendered, live in the room

### The Narrative
"You built ImageNet to teach machines to see. Now Marble teaches them to understand space. This demo shows that understanding enabling better decisions for people who save lives."

---

## Risk Mitigations

| Risk | Mitigation |
|------|------------|
| API down | Pre-generate 3 backup worlds |
| Slow generation | Use Marble 0.1-mini (30-45s) |
| Rate limited | Space requests, have backups |
| Bad image quality | Bring a good camera app, test beforehand |
| WiFi issues | Mobile hotspot backup |
| Demo crash | Have video recording of successful run |

---

## Pre-Hackathon Checklist

- [ ] Get API key from platform.worldlabs.ai
- [ ] Purchase credits ($5 minimum = 6,250 credits = ~27 draft generations)
- [ ] Test API access with sample generation
- [ ] Install dependencies: `pip install requests flask`
- [ ] Download/prepare sample indoor photos for testing
- [ ] Test the example scripts in worldlabs-api-examples/
- [ ] Prepare 2-minute pitch (practice it!)
- [ ] Charge laptop, bring charger
- [ ] Have mobile hotspot ready as backup

---

## Quick Reference: API Code

### Text-to-World
```python
import requests
import os

API_KEY = os.environ.get("WLT_API_KEY")
headers = {"WLT-Api-Key": API_KEY, "Content-Type": "application/json"}

# Generate
resp = requests.post(
    "https://api.worldlabs.ai/marble/v1/worlds:generate",
    headers=headers,
    json={
        "display_name": "My Clinic",
        "world_prompt": {
            "type": "text",
            "text_prompt": "Emergency medical tent with triage beds"
        },
        "model": "Marble 0.1-mini"
    }
)
operation_id = resp.json()["operation_id"]

# Poll
import time
while True:
    op = requests.get(
        f"https://api.worldlabs.ai/marble/v1/operations/{operation_id}",
        headers=headers
    ).json()
    if op.get("done"):
        print(op["response"]["world_marble_url"])
        break
    time.sleep(5)
```

### Image-to-World
```python
import base64

with open("photo.jpg", "rb") as f:
    image_b64 = base64.b64encode(f.read()).decode()

resp = requests.post(
    "https://api.worldlabs.ai/marble/v1/worlds:generate",
    headers=headers,
    json={
        "display_name": "Site Survey",
        "world_prompt": {
            "type": "image",
            "image_prompt": {
                "source": "data_base64",
                "data_base64": image_b64
            },
            "text_prompt": "Medical clinic with examination area"
        },
        "model": "Marble 0.1-mini"
    }
)
```

---

## Resources

- **API Examples Repo**: `/Users/krishnamgupta/Desktop/world_hackathon/worldlabs-api-examples/`
- **API Docs**: https://docs.worldlabs.ai/api
- **Platform (API Keys)**: https://platform.worldlabs.ai
- **Marble Studio**: https://marble.worldlabs.ai

---

## The Problem is Real (Citations)

- ["expensive to run" and a "logistical nightmare"](https://pmc.ncbi.nlm.nih.gov/articles/PMC11905705/) - ICRC on mobile health units
- [MSF treats 250,000+ via mobile clinics](https://www.doctorswithoutborders.org/) annually
- [Facility location is key challenge in humanitarian logistics](https://www.sciencedirect.com/science/article/pii/S2212420916302576)
- [3D visualization preferred over 2D for location planning](https://www.sciencedirect.com/science/article/abs/pii/S0198971514001124)

---

Good luck. Go build something that matters.
