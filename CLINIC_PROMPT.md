# Base Prompt for Clinic Site Generation

Use this prompt template when generating worlds from site photos. The prompt tells World Labs to transform the space into a medical clinic setup while preserving the original room structure.

---

## Base Prompt (Add to any image)

```
Transform this space into a field medical clinic triage area. Add hospital beds with
white linens arranged in the available floor space. Include IV stands next to beds,
medical supply carts, and privacy curtain dividers between patient areas. Add a
reception/intake desk near the entrance. Place medical supply shelving along the walls.
Keep the original room structure, windows, doors, and architectural features intact.
The scene should look like a realistic emergency medical facility setup.
```

---

## Shorter Version (for API text_prompt field)

```
Field medical clinic setup: hospital beds with IV stands, privacy curtains, intake
desk near entrance, medical supply shelves along walls. Keep original room structure.
```

---

## Usage with World Labs API

```python
import base64

# Read your site photo
with open("site_photo.jpg", "rb") as f:
    image_base64 = base64.b64encode(f.read()).decode("utf-8")

# Generate with clinic overlay prompt
result = api_fetch("worlds:generate", "POST", {
    "world_prompt": {
        "type": "image",
        "text_prompt": "Field medical clinic setup: hospital beds with IV stands, privacy curtains, intake desk near entrance, medical supply shelves along walls. Keep original room structure.",
        "disable_recaption": False,  # Let AI enhance the prompt
        "image_prompt": {
            "source": "data_base64",
            "data_base64": image_base64
        }
    },
    "model": "Marble 0.1-plus"  # Use plus for better quality
})
```

---

## Prompt Variations

### Minimal Setup (Quick Assessment)
```
Basic field clinic: hospital beds spaced apart, central aisle for stretchers,
medical supplies on tables. Preserve room layout.
```

### Full MSF-Style Setup
```
MSF-style emergency medical clinic: triage beds with 2m spacing, wide central
aisle for stretcher access, color-coded patient zones (red/yellow/green),
intake registration near entrance, PPE station, medical supply storage along
walls, emergency exit signs visible. Realistic field hospital aesthetic.
```

### Pediatric Clinic Variant
```
Pediatric field clinic: child-sized beds with colorful linens, play area corner,
vaccination station, growth measurement area, medical supplies at adult height,
child-safe environment. Keep original room structure.
```

---

## Tips for Best Results

1. **Use clear photos** - Well-lit, showing full room extent
2. **Multiple angles** - Generate from different photos for comparison
3. **Show doors/windows** - Important for WHO lighting and exit assessment
4. **Empty spaces preferred** - Less clutter = cleaner clinic setup generation
