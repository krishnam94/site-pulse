"""
Mobile Clinic Site Planner - World Labs Hackathon
Transform any space into a visualized medical clinic using Marble API.
"""

import os
import json
import time
import base64
from flask import Flask, request, jsonify, render_template_string

# Configuration
API_KEY = os.environ.get("WLT_API_KEY")
API_BASE = "https://api.worldlabs.ai/marble/v1"

if not API_KEY:
    print("WARNING: Set WLT_API_KEY environment variable")
    print("  export WLT_API_KEY=your_api_key_here")

app = Flask(__name__)

# Simple HTML template
HTML_TEMPLATE = """
<!DOCTYPE html>
<html>
<head>
    <title>Mobile Clinic Site Planner</title>
    <style>
        * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
        body { max-width: 800px; margin: 0 auto; padding: 20px; background: #f5f5f5; }
        h1 { color: #1a1a1a; }
        .card { background: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
        label { display: block; margin-bottom: 8px; font-weight: 600; }
        select, input[type="file"] { width: 100%; padding: 10px; margin-bottom: 15px; border: 1px solid #ddd; border-radius: 4px; }
        button { background: #0066cc; color: white; border: none; padding: 12px 24px; border-radius: 4px; cursor: pointer; font-size: 16px; }
        button:hover { background: #0052a3; }
        button:disabled { background: #999; cursor: not-allowed; }
        .status { padding: 15px; border-radius: 4px; margin-top: 15px; }
        .status.loading { background: #fff3cd; }
        .status.success { background: #d4edda; }
        .status.error { background: #f8d7da; }
        .result { margin-top: 20px; }
        .result iframe { width: 100%; height: 500px; border: none; border-radius: 8px; }
        .preview { max-width: 300px; margin: 10px 0; border-radius: 4px; }
        .clinic-types { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 15px; }
        .clinic-type { padding: 15px; border: 2px solid #ddd; border-radius: 8px; cursor: pointer; text-align: center; }
        .clinic-type:hover { border-color: #0066cc; }
        .clinic-type.selected { border-color: #0066cc; background: #e6f0ff; }
        .clinic-type h3 { margin: 0 0 5px 0; font-size: 14px; }
        .clinic-type p { margin: 0; font-size: 12px; color: #666; }
    </style>
</head>
<body>
    <h1>Mobile Clinic Site Planner</h1>
    <p>Transform any space into a visualized medical clinic using World Labs Marble.</p>

    <div class="card">
        <label>1. Upload a photo of your space</label>
        <input type="file" id="photo" accept="image/*" onchange="previewImage(this)">
        <img id="preview" class="preview" style="display:none">

        <label>2. Select clinic type</label>
        <div class="clinic-types">
            <div class="clinic-type selected" data-type="triage" onclick="selectType(this)">
                <h3>Emergency Triage</h3>
                <p>Beds, curtains, vital signs equipment</p>
            </div>
            <div class="clinic-type" data-type="pharmacy" onclick="selectType(this)">
                <h3>Pharmacy/Dispensary</h3>
                <p>Medicine shelves, counter, storage</p>
            </div>
            <div class="clinic-type" data-type="consultation" onclick="selectType(this)">
                <h3>Consultation Room</h3>
                <p>Desk, exam table, privacy screens</p>
            </div>
            <div class="clinic-type" data-type="vaccination" onclick="selectType(this)">
                <h3>Vaccination Station</h3>
                <p>Chairs, cold storage, observation area</p>
            </div>
        </div>

        <label>
            <input type="checkbox" id="useDraft" checked>
            Use draft mode (faster, 30-45 seconds)
        </label>

        <button onclick="generateClinic()" id="generateBtn">Generate 3D Clinic</button>

        <div id="status" class="status" style="display:none"></div>
    </div>

    <div id="result" class="result" style="display:none">
        <div class="card">
            <h2>Your 3D Clinic Space</h2>
            <div style="padding: 40px; text-align: center; background: #f0f0f0; border-radius: 8px;">
                <p style="font-size: 18px; margin-bottom: 20px;">Your 3D clinic world is ready!</p>
                <a id="worldLink" href="#" target="_blank" style="display: inline-block; background: #0066cc; color: white; padding: 15px 30px; text-decoration: none; border-radius: 4px; font-size: 16px; font-weight: bold;">
                    Open 3D World in Marble Viewer →
                </a>
                <p style="margin-top: 15px; color: #666; font-size: 14px;">Navigate with mouse/keyboard • Click and drag to look around</p>
            </div>
        </div>
    </div>

    <script>
        let selectedType = 'triage';

        function previewImage(input) {
            if (input.files && input.files[0]) {
                const reader = new FileReader();
                reader.onload = e => {
                    document.getElementById('preview').src = e.target.result;
                    document.getElementById('preview').style.display = 'block';
                };
                reader.readAsDataURL(input.files[0]);
            }
        }

        function selectType(el) {
            document.querySelectorAll('.clinic-type').forEach(t => t.classList.remove('selected'));
            el.classList.add('selected');
            selectedType = el.dataset.type;
        }

        async function generateClinic() {
            const fileInput = document.getElementById('photo');
            const useDraft = document.getElementById('useDraft').checked;
            const btn = document.getElementById('generateBtn');
            const status = document.getElementById('status');

            if (!fileInput.files[0]) {
                alert('Please upload a photo first');
                return;
            }

            btn.disabled = true;
            status.style.display = 'block';
            status.className = 'status loading';
            status.textContent = 'Uploading image and starting generation...';

            const formData = new FormData();
            formData.append('photo', fileInput.files[0]);
            formData.append('clinic_type', selectedType);
            formData.append('use_draft', useDraft);

            try {
                const response = await fetch('/generate', {
                    method: 'POST',
                    body: formData
                });

                const data = await response.json();

                if (data.error) {
                    throw new Error(data.error);
                }

                status.className = 'status success';
                status.textContent = 'Generation complete! Opening in new tab...';

                document.getElementById('result').style.display = 'block';
                document.getElementById('worldLink').href = data.view_url;

                // Auto-open in new tab
                window.open(data.view_url, '_blank');

            } catch (error) {
                status.className = 'status error';
                status.textContent = 'Error: ' + error.message;
            } finally {
                btn.disabled = false;
            }
        }
    </script>
</body>
</html>
"""

CLINIC_PROMPTS = {
    "triage": "Emergency medical triage area with hospital beds, privacy curtains, vital signs monitors, and clear pathways for stretchers. Medical supply cart nearby.",
    "pharmacy": "Medical pharmacy and dispensary with organized medicine shelves, prescription counter, refrigerated storage unit, and inventory management area.",
    "consultation": "Medical consultation room with doctor's desk, patient chair, examination table, privacy screen, and medical equipment on walls.",
    "vaccination": "Vaccination station with comfortable chairs, cold storage refrigerator for vaccines, observation waiting area, and medical supply table."
}


def api_request(path, method="GET", body=None):
    """Make API request to World Labs."""
    import urllib.request
    import urllib.error

    url = f"{API_BASE}/{path}"
    headers = {
        "WLT-Api-Key": API_KEY,
        "Content-Type": "application/json"
    }

    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)

    try:
        with urllib.request.urlopen(req) as response:
            return json.loads(response.read().decode())
    except urllib.error.HTTPError as e:
        error_body = e.read().decode()
        raise Exception(f"API Error {e.code}: {error_body}")


@app.route('/')
def index():
    return render_template_string(HTML_TEMPLATE)


@app.route('/generate', methods=['POST'])
def generate():
    """Generate a 3D clinic visualization from an uploaded photo."""
    if not API_KEY:
        return jsonify({"error": "API key not configured. Set WLT_API_KEY environment variable."})

    try:
        # Get uploaded image
        photo = request.files.get('photo')
        if not photo:
            return jsonify({"error": "No photo uploaded"})

        clinic_type = request.form.get('clinic_type', 'triage')
        use_draft = request.form.get('use_draft', 'true') == 'true'

        # Convert image to base64
        image_bytes = photo.read()
        image_b64 = base64.b64encode(image_bytes).decode('utf-8')

        # Get the appropriate prompt
        clinic_prompt = CLINIC_PROMPTS.get(clinic_type, CLINIC_PROMPTS['triage'])

        # Generate world
        print(f"Generating {clinic_type} clinic (draft={use_draft})...")

        result = api_request("worlds:generate", "POST", {
            "display_name": f"Clinic Site - {clinic_type.title()}",
            "world_prompt": {
                "type": "image",
                "image_prompt": {
                    "source": "data_base64",
                    "data_base64": image_b64
                },
                "text_prompt": clinic_prompt
            },
            "model": "Marble 0.1-mini" if use_draft else "Marble 0.1-plus"
        })

        operation_id = result.get("operation_id")
        if not operation_id:
            return jsonify({"error": "No operation ID returned"})

        print(f"Operation started: {operation_id}")

        # Poll for completion
        max_attempts = 120  # 10 minutes max
        for attempt in range(max_attempts):
            op = api_request(f"operations/{operation_id}")

            if op.get("done"):
                if op.get("error"):
                    return jsonify({"error": op["error"]})

                world_id = op["response"]["world_id"]
                view_url = f"https://marble.worldlabs.ai/world/{world_id}"

                print(f"Generation complete: {view_url}")

                return jsonify({
                    "world_id": world_id,
                    "view_url": view_url,
                    "status": "complete"
                })

            print(f"Still processing... (attempt {attempt + 1})")
            time.sleep(5)

        return jsonify({"error": "Generation timed out"})

    except Exception as e:
        print(f"Error: {e}")
        return jsonify({"error": str(e)})


@app.route('/worlds')
def list_worlds():
    """List all generated worlds."""
    if not API_KEY:
        return jsonify({"error": "API key not configured"})

    try:
        result = api_request("worlds:list", "POST", {})
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)})


if __name__ == '__main__':
    print("\n" + "="*50)
    print("Mobile Clinic Site Planner")
    print("="*50)
    print("\nBefore running, set your API key:")
    print("  export WLT_API_KEY=your_api_key_here")
    print("\nGet your API key at: https://platform.worldlabs.ai")
    print("\nStarting server at http://localhost:5001")
    print("="*50 + "\n")

    app.run(debug=True, port=5001, host='127.0.0.1')
