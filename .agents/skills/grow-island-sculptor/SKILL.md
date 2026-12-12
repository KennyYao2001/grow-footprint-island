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

### Step 5 — Direct Planting into `data/trips.json` (Optional)
- Normally, let the user inspect the live 360° draft in the browser and click **「确认种上小岛并触发升级」** (which saves to `data/trips.json` and deletes `data/antigravity-draft.json`).
- If the user explicitly asks you to **plant it directly** or **edit an already-planted building** on an island:
  - Read `data/trips.json`, update/append the `FootprintTrip` (putting `aiParts` inside `customAsset.aiParts`), save `data/trips.json`, and remove `data/antigravity-draft.json` if consumed.
  - The open browser will auto-sync the live 3D island within ~2.6 seconds!

### Step 6 — Mandatory Automated Verification Gate
- Always run **`npm run verify`** after writing `data/antigravity-draft.json`, updating `data/trips.json`, or modifying any 3D/TypeScript file. It automatically checks:
  1. All 5,100+ 3D geometric collision rules across all 8 islands (`test:collisions`),
  2. Valid JSON schema, 11-primitive DSL bounds, all 6 biomes' Dual-Slot & `createdAt`-newest-first rendering (`test:invariants`),
  3. Zero TypeScript compilation errors (`tsc --noEmit`).
