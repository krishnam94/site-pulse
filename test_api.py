#!/usr/bin/env python3
"""
Quick API test script - validates your World Labs API key works.
Run: python test_api.py
"""

import os
import sys
import json
import time
from urllib import request, error

API_KEY = os.environ.get("WLT_API_KEY")
API_BASE = "https://api.worldlabs.ai/marble/v1"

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
    print("\n" + "="*50)
    print("World Labs API Test")
    print("="*50)

    # Check API key
    if not API_KEY:
        print("\n[ERROR] WLT_API_KEY environment variable not set")
        print("\nTo fix:")
        print("  1. Go to https://platform.worldlabs.ai")
        print("  2. Create/copy your API key")
        print("  3. Run: export WLT_API_KEY=your_key_here")
        print("  4. Run this script again")
        sys.exit(1)

    print(f"\n[OK] API key found: {API_KEY[:8]}...{API_KEY[-4:]}")

    # Test 1: List worlds (validates API key)
    print("\n[TEST] Checking API access...")
    result = api_fetch("worlds:list", method="POST", body={})

    if "error" in result:
        print(f"[ERROR] API request failed: {result}")
        sys.exit(1)

    print("[OK] API access confirmed")

    # Test 2: Generate a simple world (optional)
    print("\n" + "-"*50)
    response = input("\nGenerate a test world? (uses ~230 credits) [y/N]: ")

    if response.lower() != 'y':
        print("\nSkipped generation. Your API is working!")
        print("\nNext steps:")
        print("  1. cd clinic_planner")
        print("  2. pip install flask")
        print("  3. python app.py")
        return

    print("\n[GENERATING] Creating test world: 'Medical triage tent'")
    print("This will take 30-45 seconds with draft mode...")

    result = api_fetch("worlds:generate", "POST", {
        "display_name": "API Test - Medical Tent",
        "world_prompt": {
            "type": "text",
            "text_prompt": "Emergency medical triage tent with examination beds and supply shelves"
        },
        "model": "Marble 0.1-mini"  # Draft mode for speed
    })

    if "error" in result and result.get("code"):
        print(f"[ERROR] Generation failed: {result}")
        sys.exit(1)

    operation_id = result.get("operation_id")
    if not operation_id:
        print(f"[ERROR] No operation_id in response: {result}")
        sys.exit(1)

    print(f"[OK] Operation started: {operation_id}")

    # Poll for completion
    start_time = time.time()
    while True:
        op = api_fetch(f"operations/{operation_id}")

        if "error" in op:
            print(f"[ERROR] Poll failed: {op}")
            sys.exit(1)

        if op.get("done"):
            elapsed = time.time() - start_time
            world_id = op["response"]["world_id"]
            view_url = f"https://marble.worldlabs.ai/world/{world_id}"

            print(f"\n[SUCCESS] World generated in {elapsed:.1f} seconds!")
            print(f"\n  View your world: {view_url}")
            print("\nYour API is fully working. Ready for the hackathon!")
            break

        elapsed = time.time() - start_time
        print(f"  Processing... ({elapsed:.0f}s elapsed)")
        time.sleep(5)

if __name__ == "__main__":
    main()
