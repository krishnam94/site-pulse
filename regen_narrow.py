#!/usr/bin/env python3
"""Quick regeneration of narrow classroom only."""

import os
import sys
import json
import time
import base64
from urllib import request, error

API_KEY = os.environ.get("WLT_API_KEY")
API_BASE = "https://api.worldlabs.ai/marble/v1"

PROMPT = """Transform this classroom into an overcrowded emergency medical clinic.
Add 6-8 white hospital beds with metal frames crammed tightly together.
Beds have white sheets and pillows, with IV stands next to each bed.
Narrow walking paths between beds, barely enough space to walk.
Medical supply boxes and equipment stacked against walls.
A small desk near entrance serves as cramped intake area.
Dim lighting from small windows creates poor visibility.
Keep the original room architecture - walls, windows, ceiling, floor.
The scene should clearly show a medical clinic setup that is too crowded."""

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

def main():
    if not API_KEY:
        print("[ERROR] WLT_API_KEY not set")
        sys.exit(1)

    print("=" * 60)
    print("Regenerating: Site B - Village Classroom")
    print("=" * 60)

    # Load image
    image_path = os.path.join(os.path.dirname(__file__), "narrow_classroom.png")
    print(f"Loading: {image_path}")

    with open(image_path, "rb") as f:
        image_base64 = base64.b64encode(f.read()).decode("utf-8")

    print(f"Prompt: {PROMPT[:80]}...")

    # Generate
    result = api_fetch("worlds:generate", "POST", {
        "display_name": "Clinic Demo - Narrow Classroom v2",
        "world_prompt": {
            "type": "image",
            "text_prompt": PROMPT,
            "disable_recaption": True,  # Use our prompt exactly
            "image_prompt": {
                "source": "data_base64",
                "data_base64": image_base64
            }
        },
        "model": "Marble 0.1-plus"
    })

    if result.get("code"):
        print(f"[ERROR] {result}")
        sys.exit(1)

    operation_id = result.get("operation_id")
    print(f"[OK] Started: {operation_id}")

    # Poll
    start = time.time()
    while True:
        op = api_fetch(f"operations/{operation_id}")
        if op.get("code"):
            print(f"[ERROR] {op}")
            sys.exit(1)

        if op.get("done"):
            world_id = op["response"]["world_id"]
            world = api_fetch(f"worlds/{world_id}")

            spz = world.get("assets", {}).get("splats", {}).get("spz_urls", {}).get("full_res")
            thumb = world.get("assets", {}).get("thumbnail_url")

            print(f"\n[SUCCESS] Generated in {time.time()-start:.0f}s")
            print(f"  SPZ: {spz}")
            print(f"  Thumbnail: {thumb}")
            print(f"  View: https://marble.worldlabs.ai/world/{world_id}")

            # Update worlds.json
            worlds_path = os.path.join(
                os.path.dirname(__file__),
                "gaussian-splat-character-controller/public/worlds.json"
            )
            with open(worlds_path, "r") as f:
                data = json.load(f)

            for site in data["sites"]:
                if site["id"] == "narrow":
                    site["splat"]["url"] = spz
                    site["thumbnail"] = thumb
                    break

            with open(worlds_path, "w") as f:
                json.dump(data, f, indent=2)

            print(f"\n[OK] Updated worlds.json")
            print("Refresh browser to see changes!")
            return

        elapsed = time.time() - start
        print(f"  Processing... ({elapsed:.0f}s)")
        time.sleep(5)

if __name__ == "__main__":
    main()
