#!/usr/bin/env python3
"""
Generate two contrasting clinic worlds for the demo.
Run: python generate_demo_worlds.py

This will generate:
1. APPROVED site - spacious warehouse
2. REJECTED site - cramped classroom
"""

import os
import sys
import json
import time
from urllib import request, error

API_KEY = os.environ.get("WLT_API_KEY")
API_BASE = "https://api.worldlabs.ai/marble/v1"

PROMPTS = {
    "approved": """Spacious medical triage area in a well-lit gymnasium or warehouse. Hospital beds arranged with generous spacing (2+ meters apart). Wide central aisle for stretcher access. Large windows providing natural light. Clear zones: intake area near entrance, treatment beds in center, supply storage along walls. Professional medical setup with IV stands and privacy curtains.""",

    "rejected": """Cramped makeshift medical area in a small dark room. Hospital beds pushed close together with narrow passages between them. Limited natural light, small windows. Equipment and supplies scattered throughout blocking walkways. Mixed patient and storage areas with no clear organization. Cluttered emergency exit path."""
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

def generate_world(name, prompt):
    print(f"\n{'='*50}")
    print(f"Generating {name.upper()} site...")
    print(f"{'='*50}")
    print(f"Prompt: {prompt[:80]}...")

    result = api_fetch("worlds:generate", "POST", {
        "display_name": f"Clinic Demo - {name.title()}",
        "world_prompt": {
            "type": "text",
            "text_prompt": prompt
        },
        "model": "Marble 0.1-mini"  # Use mini for speed, change to plus for quality
    })

    if "error" in result and result.get("code"):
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

        if op.get("error") and op.get("code"):
            print(f"[ERROR] Poll failed: {op}")
            return None

        if op.get("done"):
            elapsed = time.time() - start_time
            world_id = op["response"]["world_id"]

            # Get world details
            world = api_fetch(f"worlds/{world_id}")

            print(f"\n[SUCCESS] {name.upper()} world generated in {elapsed:.1f}s!")
            print(f"  World ID: {world_id}")
            print(f"  SPZ URL: {world.get('gaussian_splat_url', 'N/A')}")
            print(f"  Collider URL: {world.get('collision_mesh_url', 'N/A')}")
            print(f"  View: https://marble.worldlabs.ai/world/{world_id}")

            return {
                "world_id": world_id,
                "splat_url": world.get("gaussian_splat_url"),
                "collider_url": world.get("collision_mesh_url"),
                "view_url": f"https://marble.worldlabs.ai/world/{world_id}"
            }

        elapsed = time.time() - start_time
        print(f"  Processing... ({elapsed:.0f}s elapsed)")
        time.sleep(5)

def main():
    if not API_KEY:
        print("[ERROR] WLT_API_KEY environment variable not set")
        print("\nRun: export WLT_API_KEY=your_key_here")
        sys.exit(1)

    print("="*50)
    print("Mobile Clinic Demo World Generator")
    print("="*50)
    print(f"API Key: {API_KEY[:8]}...{API_KEY[-4:]}")

    results = {}

    for name, prompt in PROMPTS.items():
        result = generate_world(name, prompt)
        if result:
            results[name] = result

    # Output summary for updating worlds.json
    print("\n" + "="*50)
    print("SUMMARY - Copy these URLs to worlds.json")
    print("="*50)

    if "approved" in results:
        print(f"\nAPPROVED site:")
        print(f'  "url": "{results["approved"]["splat_url"]}"')
        if results["approved"]["collider_url"]:
            print(f'  "collider_url": "{results["approved"]["collider_url"]}"')

    if "rejected" in results:
        print(f"\nREJECTED site:")
        print(f'  "url": "{results["rejected"]["splat_url"]}"')
        if results["rejected"]["collider_url"]:
            print(f'  "collider_url": "{results["rejected"]["collider_url"]}"')

    print("\n" + "="*50)
    print("Done! Update gaussian-splat-character-controller/public/worlds.json")
    print("="*50)

if __name__ == "__main__":
    main()
