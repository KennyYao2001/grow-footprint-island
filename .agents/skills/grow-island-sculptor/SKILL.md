---
name: grow-island-sculptor
description: >-
  Co-sculpt and live-iterate custom EYEZMAZE-style 3D travel landmarks for GROW Footprint Island
  and sync them in real time to the user's running web app (http://localhost:3000/) via
  data/antigravity-draft.json and data/trips.json. Use whenever the user uploads a travel photo,
  describes a landmark/place to turn into a 3D island asset, or asks to tweak/iterate a 3D sculpture
  or existing building on their GROW Island.
---

# GROW Island Live 3D Co-Sculptor Skill

Use this workflow whenever the user wants you to sculpt, preview, iterate, or plant a custom 3D travel landmark onto their GROW Footprint Island.

## Architecture: How Live Browser Sync Works
The web app (`http://localhost:3000/`) automatically polls two local JSON files with `Cache-Control: no-store`:
1. **`data/antigravity-draft.json`** (polled every ~2s by `IslandWorkspace.tsx` & `ApplePhotosImporter.tsx` via `GET /api/ai-asset/draft`):
   - Writing or updating this file automatically pops up a violet banner in the user's open browser (`✨ Antigravity 刚更新 3D 雕塑「xxx」vN · 点击 360° 预览 & 迭代 →`) and **hot-refreshes the 360° rotatable 3D preview turntable live** whenever `version` or `updatedAt` increases!
2. **`data/trips.json`** (polled every ~2.6s via `GET /api/trips`):
   - Directly updating or appending a trip in `data/trips.json` hot-refreshes the live 3D island in the browser without requiring a manual page reload.

---

## Step-by-Step Sculpting & Iteration Runbook

### Step 1 — Handle Any User-Provided Photo Losslessly
- If the user attached a photo in chat (path inside `.user_uploaded/`), inspect it directly with `read_file` to match its real architectural silhouette, roof shape, and color palette.
- Copy the original photo **losslessly (ZERO filters)** to `public/uploads/trip-ag-<timestamp>.<ext>` so the web UI can display it at `photoUrl: "/uploads/trip-ag-<timestamp>.<ext>"`.

### Step 2 — Choose `biome` & `trait` Using the Two-Axis Principle
Follow **「落位看物理环境（biome），气质升级看旅行体验（trait）」**:
- **`biome` (physical environment)**:
  - `mountain`: peaks, volcanoes, canyons, glaciers, mountain onsen, Mount Rushmore
  - `heritage`: ancient temples, ruins, historic towns, old castles, cathedrals
  - `city`: skyscrapers, modern towers, cafes, neon streets, night markets
  - `forest`: woods, lakes, oases, national parks, camping, meadows
  - `coast`: harbors, coastal landmarks (Sydney Opera House, Golden Gate, Santorini), beaches
  - `wonder`: pyramids, auroras, theme parks (Disneyland / Universal), hot-air balloons, surreal wonders
- **`trait` (travel experience)**:
  - `modern` (摩登都市) | `nature` (自然户外) | `culture` (人文古韵) | `ocean` (蔚蓝海风) | `alpine` (奇境探索) | `culinary` (街巷烟火)

### Step 3 — Sculpt the 3D Blueprint Using the 11 EYEZMAZE Primitives
Design **14 to 40 cohesive parts** (`AiSculpturePart[]`, max 48) in chunky, adorable, instantly recognizable EYEZMAZE toy proportions:

| `shape` | `args` | Best Uses |
| :--- | :--- | :--- |
| `box` | `[w, h, d]` | Walls, decks, pedestals, windows, beams, signage |
| `sphere` | `[r]` | Rounded foliage puffs, domes, flowers, glowing lanterns |
| `cylinder` | `[rTop, rBot, h, seg]` | Columns, towers, cliff bases, ponds, trunks |
| `cone` | `[r, h, seg]` | Pine trees, pagoda roofs, spires, mountain peaks |
| `torus` | `[r, tube]` | Rings, halos, ferris wheel rims, crater rims |
| `capsule` | `[r, len]` | Pillars, cacti, rounded chimneys, organic stems |
| `rock` | `[r]` | Faceted organic boulders & rocky cliffs |
| `arch` | `[r, tube, arcRad?]` | Bridges, triumphal arches, bell arches, colonnades (`arcRad` default `3.14159`) |
| `pyramid` | `[r, h]` | 4-sided pitched roofs, castle spires, pyramids, glass Louvre |
| `dome` | `[r, hScale?]` | Cathedral/mosque/observatory domes (hemisphere scaled vertically by `hScale`) |
| `ring` | `[innerR, outerR]` | Flat horizontal fountain rims, plazas, water collars |

**3D Craft Rules**:
- Build upward from **`y = 0`** with a grounded base/plinth (`role: "base"`).
- Keep `pos[0]` (x) and `pos[2]` (z) within `[-0.95, 0.95]` and `pos[1]` (y) within `[0, 1.9]` (`buildAiSculpture3D` auto-normalizes scale and grounds at `y = 0`).
- Ensure adjacent parts connect cleanly (slight intentional overlap `0.02–0.05` prevents floating gaps).
- Use `emissive: "#RRGGBB"` ONLY on warm lamps, glowing windows, torches, or lanterns (`role: "light"`).
- Keep colors cheerful, clean EYEZMAZE tones (avoid muddy dark grays).

### EYEZMAZE `OutlineEffect` Fidelity & Anti-Pattern Guardrails (CRITICAL!)
Because the renderer applies bold Three.js `OutlineEffect` ink outlines to every mesh, follow these battle-tested rules so every first draft looks artisanal instead of clunky:
1. **Zero Nested-Sphere Clipping (Eyes & Details)**:
   - NEVER bury eyes or details inside a larger body capsule/sphere — `OutlineEffect` draws harsh black intersection rings and swallows the eye!
   - Always verify `distance(centerA, centerB) > rA + rB * 0.4` for facial features; mount eyeballs cleanly proud on top/front of snouts (`2` clean layers: white eyeball + proud dark pupil), never 3 nested concentric spheres.
2. **Real Botanical Silhouettes (NO Broccoli Spheres / NO Candy Sprinkles / NO Spiky Icicles)**:
   - **Wisteria / Hanging Flowers**: Never use raw upside-down cones (looks like icicles) or giant round top balls (looks like meatballs). Instead, expose the **wooden trellis beams**, drape slender climbing vines (`capsule`), and build hanging racemes as **3-tier tapering grape-like clusters** (deep violet top → lilac mid → pale pearl-lavender drooping tip) + tight overlapping multi-petal rosettes with tiny golden centers.
   - **Giant Sequoias vs. Alpine Firs**: Ancient Sequoias have a **massive, tall, bare cinnamon-red trunk** (bottom 60% branchless!) topped by a **high rounded old-growth billowing dome crown** (never a skinny pointy Christmas cone). Alpine firs use sleek 2–3 tier tapered cones.
   - **Granite Canyons (Kings Canyon / Yosemite)**: Use **sheer stepped monolith walls + faceted rocks + flat/domed granite crests** framing a true U-shaped valley — never skinny witch-hat cones.
3. **Multi-Landmark Sector Clearance (2-in-1 / 3-in-1 Dioramas)**:
   - Divide the `[-0.85, +0.85]` plinth into **strict non-overlapping sectors** (e.g., West / North-East / South) with at least `0.08–0.12` clearance between distinct features (rivers must stop cleanly before sand dunes; bridges must not collide with cliffs or dunes).
   - Never add floating suns or pasted-on decorative arches that lack real structural depth; add a **tiny scale cue** (e.g. a miniature wooden fence/signpost/bench) to make giant trees, mountains, or stadiums feel monumental!
4. **Pure Front Orientation (`+Z`)**:
   - Remember that cinematic auto-focus camera glides directly in front of the asset's **`+Z` face**! Always place faces, doorways, waterfalls, cruise bows, and main architectural facades facing `+Z`.

### Step 4 — Write `data/antigravity-draft.json` for Live 360° Preview & Iteration
Write (or update) `data/antigravity-draft.json` using this exact JSON structure:

```json
{
  "id": "ag-draft-<slug>",
  "version": 1,
  "updatedAt": 1796893000000,
  "prompt": "<user prompt>",
  "title": "<short Chinese title>",
  "location": "国家 · 地点",
  "targetYear": "2026",
  "photoUrl": "/uploads/trip-ag-xxx.jpg",
  "note": "",
  "blueprint": {
    "name": "简短中文模型名 (<=12字)",
    "biome": "coast",
    "trait": "ocean",
    "fallbackKind": "coastal-villa",
    "primaryColor": "#f8fafc",
    "secondaryColor": "#1d8fe1",
    "accentColor": "#f59e0b",
    "inferredLocation": "国家 · 地点",
    "upgradeReason": "一句中文解释「物理环境落位 + 旅行体验升级」",
    "aiReply": "亲切说明刚雕刻/刚修改了哪些 3D 细节",
    "suggestions": ["建议1", "建议2", "建议3"],
    "engine": "antigravity",
    "modelUsed": "Antigravity Co-Sculptor",
    "parts": [ ... ]
  },
  "history": [
    { "role": "user", "text": "..." },
    { "role": "assistant", "text": "..." }
  ]
}
```

> **CRITICAL FOR LIVE ITERATION**: Every time the user asks for an edit (e.g. "屋顶再高一点 / 加暖光灯 / 换配色"):
> 1. Read the existing `data/antigravity-draft.json`.
> 2. Modify `blueprint.parts` (preserving existing structure while applying the requested changes).
> 3. **Increment `version` by `+1`** AND set **`updatedAt` to the current epoch ms (`Date.now()`)**.
> 4. Append the user's request + your new reply to `history`.
> The browser will automatically hot-reload the 3D turntable within ~2 seconds!

### Step 5 — Mandatory Automated Verification Gate (Static Geometry + Collisions)
- Always run **`npm run verify`** after writing `data/antigravity-draft.json`, updating `data/trips.json`, or modifying any 3D/TypeScript file. It automatically checks:
  1. All 5,200+ 3D island-level geometric collision rules across all 8 island archetypes (`test:collisions`),
  2. **15,000+ intra-sculpture & data invariants (`test:invariants`)**:
     - Valid JSON schema & 11-primitive DSL bounds (`|x|,|z| <= 1.25`, `y in [-0.25, 2.35]`),
     - **Duplicate / z-fighting coincident parts detector**,
     - **Exact 3D analytical containment detector** (catches any part completely buried/swallowed inside another opaque primitive),
     - **EYEZMAZE `OutlineEffect` nested-sphere black-ring clipping guard**,
     - **3D connectivity graph floating-part detector** (catches accidentally detached structural pieces),
     - All 6 biomes' 12-slot overflow allocator & EYEZMAZE WebGL invariants,
  3. Zero TypeScript compilation errors (`tsc --noEmit`).

### Step 6 — Automated 360° Visual Self-Check Loop (Before User Handoff!)
For every **new sculpture** or **major silhouette/layout overhaul**, perform a fast visual self-inspection via the `browser` subagent **before** presenting the draft to the user (skip only for tiny pure-color tweaks):
1. After `npm run verify` passes, invoke the `browser` subagent to open `http://localhost:3000/` and click the violet live draft banner (`✨ Antigravity 刚更新 3D 雕塑...`) so the 360° `MiniAssetPreview3D` turntable modal opens.
2. Inside the browser, call `window.__setMiniPreviewView(yaw, camY, camZ)` to inspect 4 deterministic angles cleanly without motion blur:
   - **Front (`+Z` hero view)**: `window.__setMiniPreviewView(0, 2.05, 4.35)`
   - **3/4 Left**: `window.__setMiniPreviewView(0.75, 2.05, 4.35)`
   - **3/4 Right**: `window.__setMiniPreviewView(-0.75, 2.05, 4.35)`
   - **High Overview**: `window.__setMiniPreviewView(0.2, 3.85, 2.55)`
3. Inspect the rendered screenshots against this **5-Point Visual Rubric**:
   - **Instant Recognizability**: Does the silhouette clearly read as the real landmark at first glance?
   - **Front Orientation (`+Z`)**: Does the hero face / main facade point directly at the Front (`yaw = 0`) camera?
   - **Zero Clipping / Ugly Ink Rings**: Are eyes, flowers, arches, roofs, and adjacent sectors free of harsh black `OutlineEffect` intersection blobs?
   - **Clean Proportions & Breathing Room**: Is there clear separation between elements (no cluttered pile-up or ungrounded floating fragments)?
   - **Cheerful EYEZMAZE Palette**: Crisp toy-like contrast, no muddy blobs.
4. If you spot ANY visual flaw, fix `data/antigravity-draft.json` (`version + 1`, new `updatedAt`), re-run `npm run verify`, and re-verify once in the browser before replying to the user!

### Step 7 — Direct Planting into `data/trips.json` (Optional)
- Normally, after your visual self-check passes, let the user inspect the live 360° draft in their browser and click **「确认种上小岛并触发升级」** (which saves to `data/trips.json` and deletes `data/antigravity-draft.json`).
- If the user explicitly asks you to **plant it directly** or **edit an already-planted building** on an island:
  - Read `data/trips.json`, update/append the `FootprintTrip` (putting `aiParts` inside `customAsset.aiParts`), save `data/trips.json`, and remove `data/antigravity-draft.json` if consumed.
  - Run `npm run verify`; the open browser will auto-sync the live 3D island within ~2.6 seconds!
