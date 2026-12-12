---
description: Core engineering guardrails, EYEZMAZE visual invariants, 8-world collision rules, and Co-Sculptor workflow for GROW Footprint Island.
---

# GROW Footprint Island — Workspace Rules (`AGENTS.md`)

Follow these project-specific invariants in every conversation in this workspace:

## 1. Runtime & Compatibility
- **Node 18.12.1 / Next.js `13.5.6`**: Do NOT upgrade Next.js past 13.x and NEVER use `instanceof File` in API routes (breaks on Node 18).
- **Backup Checkpoint**: Preserve git tag `checkpoint-v1-clay-3d` and `backups/checkpoint-v1-clay-3d.tar.gz` untouched.

## 2. Visual & Product Invariants
- **Art Style**: Authentic EYEZMAZE *GROW Island* × Studio Ghibli cel-shaded toy diorama (`MeshToonMaterial` + 64px warm-key/cool-shadow gradient + Three.js `OutlineEffect`).
  - Always keep `outlineEffect.autoClear = true` and call `renderer.clear()` before `outlineEffect.render(scene, camera)` every frame (prevents WebGL buffer smearing).
  - Always disable ink outlines (`disableOutlineOnObject` / `userData.outlineParameters = { visible: false }`) on transparent/FX/particle/sky/ocean/hitbox/shadow meshes.
  - On `LatheGeometry` peaks, color ridges by azimuth sector (`Math.atan2(vz, vx)`), never by vertex index mod (avoids checkerboard artifacts).
- **Pure Lossless Photos**: Each stop holds 1–2 original photos with **ZERO photo filters**.
- **MAX Family Progression**: 2 Adults + 2 Kids (`LV.0` Yellow adult with camera → `LV.6` Pink adult + heart → `LV.12` Peach-orange kid → `LV.16/MAX` Sky-blue kid). All Onkys are faceless chibi clay figures with 2-segment articulated bendable arms.
- **Test vs. Real Islands**: `Demo 1` and `Demo 2` are dedicated test islands (`date: "Demo 1 · MM"` / `"Demo 2 · MM"`). Keep real numeric years (`2024`, `2025`, `2026`, ...) clean for real travel logs.

## 3. 8 Island Worlds & Collision Single Source of Truth
- `src/lib/collisionRules.ts` (`ISLAND_BLUEPRINTS`, `getExactTerrainHeight`, `sampleRailwayPoint`, `runFullCollisionAudit`) is the **single source of truth** shared by live 3D rendering (`GrowIsland3D.tsx` / `grow3dBuilders.ts`) and the audit script (`scripts/audit-collisions.mjs`).
- Keep `src/lib/collisionRules.ts` **100% free of `three` and runtime imports** (use `import type` only!) because `scripts/audit-collisions.mjs` transpiles it standalone in a VM.
- **World Surroundings Logic**:
  - `floating-cloud` has NO ocean (pure sky + 3D Sea of Clouds + East Sky-Airship Pier).
  - `desert-oasis` has NO ocean (rolling golden sand-dune sea + SE Caravan Sand-Skiff Post).
  - Inland water islands (`twin-crescent` lake, `canyon-terrace` river, `volcanic-hotspring` caldera) use airy open water + 2–3 small cute EYEZMAZE vignettes (no bulky background walls).

## 4. Universal 6 Biomes & AI Placement Rule
- **6 Biomes (`biome`, chosen by physical environment — 落位看物理环境)**:
  - `mountain` (山川 · 地貌) | `heritage` (古迹 · 人文) | `city` (都市 · 烟火) | `forest` (生态 · 田园) | `coast` (滨水 · 港湾) | `wonder` (奇观 · 梦境)
  - Supports island-themed world-view aliases via `getBiomeDisplayMeta(biome, archetype)` in `src/types/footprint.ts`.
- **6 Traits (`trait`, chosen by travel experience — 气质升级看旅行体验)**:
  - `modern` (摩登都市) | `nature` (自然户外) | `culture` (人文古韵) | `ocean` (蔚蓝海风) | `alpine` (奇境探索) | `culinary` (街巷烟火)

## 5. Co-Sculptor Live Workflow & Mandatory Verification Gate
- Whenever the user asks to **sculpt, iterate, or plant a custom 3D landmark / photo asset** onto their island, activate and follow the workspace skill `.agents/skills/grow-island-sculptor/SKILL.md` so edits sync live into the browser via `data/antigravity-draft.json` (or `data/trips.json`).
- **12-Slot Smart Overflow + Per-Model Click + Chronological Build Playback**:
  - `src/lib/islandSlots.ts` (`allocateIslandTripSlots`) allocates up to **12 collision-verified physical slots** per island with `pinnedAt` → `createdAt` descending priority and automatic cross-biome empty-slot borrowing; trips beyond 12 stay in archive and can be pinned onto the island via `PATCH /api/trips`.
  - Clicking/hovering/double-clicking 3D landmarks targets the **individual model (`userData.tripId`)**, not the whole biome.
  - Replay (`▶`) builds models **chronologically 1-by-1 by travel date (`playbackTripIds`)**, sending Hero Onky straight to each newly built model.
- After ANY code, 3D layout, terrain, sculpture draft, or `data/trips.json` change, ALWAYS run the unified verification gate:
  ```bash
  npm run verify
  ```
  (`test:collisions` + `test:invariants` + `tsc --noEmit` — ALL must exit `0` with 0 violations!)
