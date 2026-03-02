#!/usr/bin/env python3
"""
Generate clinic worlds from classroom images for the demo.
Run: python generate_clinic_worlds.py
"""

import os
import sys
import json
import time
import base64
from urllib import request, error

API_KEY = os.environ.get("WLT_API_KEY")
API_BASE = "https://api.worldlabs.ai/marble/v1"

# Image configs with prompts
SITES = {
    "wide_classroom": {
        "image_path": "wide_classroom.png",
        "name": "Site A - Village Hall",
        "prompt": """Rural African village classroom converted to emergency medical clinic.
Wide open room with high ceiling and large windows providing strong natural light.
Hospital beds arranged with generous 2-meter spacing between them.
Wide central aisle for stretcher access.
Intake desk near the entrance door.
Medical supply shelves along the walls.
IV stands next to each bed.
Clean white bed linens.
The room feels spacious and well-organized for medical care.
Keep the original room structure, windows, walls, and architectural features intact.""",
        "who_compliance": {
            "floorSpace": {"passed": True, "note": "Adequate spacing between beds"},
            "aisleWidth": {"passed": True, "note": "Wide central aisle for stretchers"},
            "lighting": {"passed": True, "note": "Large windows, good natural light"},
            "patientFlow": {"passed": True, "note": "Clear intake and treatment zones"},
            "emergencyAccess": {"passed": True, "note": "Unobstructed paths to exits"}
        },
        "verdict": "APPROVED"
    },
    "narrow_classroom": {
        "image_path": "narrow_classroom.png",
        "name": "Site B - Village Classroom",
        "prompt": """Transform this classroom into an overcrowded emergency medical clinic.
Add 6-8 white hospital beds with metal frames crammed tightly together.
Beds have white sheets and pillows, with IV stands next to each bed.
Narrow walking paths between beds, barely enough space to walk.
Medical supply boxes and equipment stacked against walls.
A small desk near entrance serves as cramped intake area.
Dim lighting from small windows creates poor visibility.
Keep the original room architecture - walls, windows, ceiling, floor.
The scene should clearly show a medical clinic setup that is too crowded.""",
        "who_compliance": {
            "floorSpace": {"passed": False, "note": "Beds too close together"},
            "aisleWidth": {"passed": False, "note": "Narrow aisles, stretcher access limited"},
            "lighting": {"passed": False, "note": "Small windows, insufficient light"},
            "patientFlow": {"passed": False, "note": "No clear separation of areas"},
            "emergencyAccess": {"passed": False, "note": "Crowded exit path"}
        },
        "verdict": "REJECTED"
    }
}

def api_fetch(path, method="GET", body=None):
    url = f"{API_BASE}/{path}"
    payload = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"WLT-Api-Key": API_KEY, "Content-Type": "application/json"}
    req = request.Request(url, data=payload, headers=headers, method=method)
    try:
        with request.urlopen(req) as response:
            return json.loads(response.read().decode("utf-8"))
    except error.HTTPError as exc:
        return {"error": exc.read().decode("utf-8"), "code": exc.code}

def generate_world(site_id, config):
    print(f"\n{'='*60}")
    print(f"Generating: {config['name']}")
    print(f"{'='*60}")

    # Load image
    image_path = os.path.join(os.path.dirname(__file__), config["image_path"])
    print(f"Loading image: {image_path}")

    with open(image_path, "rb") as f:
        image_base64 = base64.b64encode(f.read()).decode("utf-8")

    print(f"Prompt: {config['prompt'][:100]}...")

    # Generate world
    result = api_fetch("worlds:generate", "POST", {
        "display_name": f"Clinic Demo - {config['name']}",
        "world_prompt": {
            "type": "image",
            "text_prompt": config["prompt"],
            "disable_recaption": False,  # Let AI enhance
            "image_prompt": {
                "source": "data_base64",
                "data_base64": image_base64
            }
        },
        "model": "Marble 0.1-plus"  # Use plus for better quality
    })

    if result.get("code"):
        print(f"[ERROR] Generation failed: {result}")
        return None

    operation_id = result.get("operation_id")
    if not operation_id:
        print(f"[ERROR] No operation_id: {result}")
        return None

    print(f"[OK] Operation started: {operation_id}")

    # Poll for completion
    start_time = time.time()
    while True:
        op = api_fetch(f"operations/{operation_id}")

        if op.get("code"):
            print(f"[ERROR] Poll failed: {op}")
            return None

        if op.get("done"):
            elapsed = time.time() - start_time
            world_id = op["response"]["world_id"]

            # Get world details
            world = api_fetch(f"worlds/{world_id}")

            spz_url = world.get("assets", {}).get("splats", {}).get("spz_urls", {}).get("full_res")
            thumbnail_url = world.get("assets", {}).get("thumbnail_url")

            print(f"\n[SUCCESS] Generated in {elapsed:.1f}s!")
            print(f"  World ID: {world_id}")
            print(f"  SPZ URL: {spz_url}")
            print(f"  Thumbnail: {thumbnail_url}")
            print(f"  View: https://marble.worldlabs.ai/world/{world_id}")

            return {
                "world_id": world_id,
                "spz_url": spz_url,
                "thumbnail_url": thumbnail_url,
                "config": config
            }

        elapsed = time.time() - start_time
        status = op.get("metadata", {}).get("progress", {}).get("status", "processing")
        print(f"  {status}... ({elapsed:.0f}s)")
        time.sleep(5)

def update_worlds_json(results):
    """Update worlds.json with new site data"""
    worlds_json_path = os.path.join(
        os.path.dirname(__file__),
        "gaussian-splat-character-controller/public/worlds.json"
    )

    # Read existing
    with open(worlds_json_path, "r") as f:
        data = json.load(f)

    # Update sites
    for site_id, result in results.items():
        if not result:
            continue

        config = result["config"]

        # Find or create site entry
        site_entry = None
        for site in data["sites"]:
            if site["id"] == site_id.replace("_classroom", ""):
                site_entry = site
                break

        if not site_entry:
            site_entry = {"id": site_id.replace("_classroom", "")}
            data["sites"].append(site_entry)

        # Update site data
        site_entry.update({
            "name": config["name"],
            "description": config["prompt"].split(".")[0],
            "thumbnail": result["thumbnail_url"],
            "sourceImages": [f"/source_images/{config['image_path']}"],
            "splat": {
                "url": result["spz_url"],
                "scale": 5,
                "position": [0, 0, 0],
                "rotation": 0,
                "rotationX": 3.14159
            },
            "collider": None,
            "spawn": {"position": [0, -3, 0]},
            "whoCompliance": config["who_compliance"],
            "verdict": config["verdict"],
            "verdictMessage": "Site meets WHO standards" if config["verdict"] == "APPROVED" else "Site does not meet WHO standards"
        })

    # Write back
    with open(worlds_json_path, "w") as f:
        json.dump(data, f, indent=2)

    print(f"\n[OK] Updated {worlds_json_path}")

def main():
    if not API_KEY:
        print("[ERROR] WLT_API_KEY not set")
        print("Run: export WLT_API_KEY=your_key")
        sys.exit(1)

    print("="*60)
    print("Mobile Clinic World Generator")
    print("="*60)
    print(f"API Key: {API_KEY[:8]}...{API_KEY[-4:]}")

    results = {}

    for site_id, config in SITES.items():
        result = generate_world(site_id, config)
        results[site_id] = result

    # Print summary
    print("\n" + "="*60)
    print("GENERATION COMPLETE")
    print("="*60)

    for site_id, result in results.items():
        if result:
            print(f"\n{result['config']['name']}:")
            print(f'  SPZ: {result["spz_url"]}')
            print(f'  Thumbnail: {result["thumbnail_url"]}')

    # Update worlds.json
    update_worlds_json(results)

    # Copy source images
    source_dir = os.path.join(
        os.path.dirname(__file__),
        "gaussian-splat-character-controller/public/source_images"
    )
    os.makedirs(source_dir, exist_ok=True)

    import shutil
    for site_id, config in SITES.items():
        src = os.path.join(os.path.dirname(__file__), config["image_path"])
        dst = os.path.join(source_dir, config["image_path"])
        shutil.copy2(src, dst)
        print(f"[OK] Copied {config['image_path']} to public/source_images/")

    print("\n" + "="*60)
    print("Done! Restart dev server to see changes.")
    print("="*60)

if __name__ == "__main__":
    main()
