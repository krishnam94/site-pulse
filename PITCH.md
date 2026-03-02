# Mobile Clinic Site Planner
**AI 3D site assessment from one photo — for crisis response and planned remote clinics.**

---

## 2-min script

| Time | Say / Do |
|------|----------|
| **0:00** | **Problem:** Field teams—MSF, WHO, NGOs—still assess clinic sites with tape measures and 2D photos. Hours per site, no standard. Same for planned visits: scouts travel just to check a classroom. |
| **0:20** | **Solution:** One photo → AI generates a walkable 3D in under a minute. You assess from anywhere. We plug in WHO-style rules: floor space, aisle width, light, flow → instant APPROVED or REJECTED. |
| **0:35** | **Demo:** [Show upload → pick clinic type → Generate → "Click to Enter" → quick walkthrough of one site. Optional: switch to second site, show different verdict.] |
| **1:35** | **Impact:** 10x more sites in the same time; pre-approve next month’s vaccination sites without sending a scout. Built with World Labs Marble + Gaussian splats. |

---

## The Problem (keep it short)

- **Crisis:** Manual walkthroughs, 2D photos, hours per site, no standard. Every hour counts.
- **Planned visits:** Scouts travel to inspect schools and halls; no way to pre-approve remotely. Wasted trips, inconsistent criteria.

**Result:** Delayed deployment, uneven quality.

---

## Our Solution

**One photo → 3D walkthrough in ~60 seconds.**

1. Snap a photo of a potential site (classroom, hall, warehouse).
2. AI generates an explorable 3D world (World Labs Marble).
3. Walk through (WASD + mouse), check WHO-style compliance → **APPROVED / REJECTED**.

Works for **crisis** (evaluate sites the day you arrive) and **planned clinics** (pre-approve sites for next month’s visit, no scout trip).

---

## Demo flow (what to show)

1. **Upload** — drop image or pick a pre-generated site.
2. **Clinic type** — Triage / Pharmacy / Consultation / Vaccination.
3. **Generate 3D Clinic** — wait ~30–45 s.
4. **Click to Enter** — walk through, show space and lighting.
5. *(If you have two sites)* — contrast APPROVED (wide, lit) vs REJECTED (narrow, dark).

---

## Impact (one line each)

- **Before:** 2–3 hours per site or scout trips; subjective; paper.
- **After:** ~5 min per site, remote; standardized checklist; 3D evidence.

**Crisis:** 10x more sites, same time. **Planned:** Cut scout travel, align criteria, schedule with confidence.

---

## Try it

**http://localhost:3000** — upload a photo or pick a demo site → Generate → walk through.

*One photo. One minute. Site assessed.*
