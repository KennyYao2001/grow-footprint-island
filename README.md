# 🏝️ GROW Footprint Island · 足迹成长岛

An interactive 3D EYEZMAZE *GROW Island* × Studio Ghibli cel-shaded travel footprint diorama built with Next.js + Three.js.

## Dual-Mode Architecture（本地创作版 × 线上无害展示版）

This single repository cleanly powers two modes:

| Mode | Command / Env | Capabilities |
| --- | --- | --- |
| **Local Studio Edition**（本地开发创作版） | `npm run dev` (`NEXT_PUBLIC_PUBLIC_MODE` unset) | Full photo upload, Route A multi-LLM 3D sculptor, Route C Antigravity live co-sculpting, pin/delete, local `data/trips.json` persistence |
| **Public Showcase Edition**（线上公开只读展示版） | `npm run build:public` (`NEXT_PUBLIC_PUBLIC_MODE=true`) | 100% read-only static 3D diorama — rotate/zoom 8 island worlds, click any 3D model to view lossless photos, replay chronological builds (`▶`), toggle combos & secret endings, export postcards. **Zero upload UI, zero AI chat, zero API routes, zero secrets.** |

## Quick Start (Local Studio)

```bash
npm install
npm run dev
# Open http://localhost:3000
```

Optionally copy `.env.example` to `.env.local` if you want to configure in-browser LLM keys for local 3D sculpting.

## Build & Deploy Public Showcase (GitHub Pages)

1. Push this repo to GitHub (`main` branch).
2. In your GitHub repo go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. The included workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) automatically runs `npm run verify` and `npm run build:public` (with automatic `NEXT_PUBLIC_BASE_PATH` detection) and publishes the static `out/` bundle.

You can also test the exact static export locally at any time:

```bash
npm run build:public
```

## Mandatory Verification Gate

Every terrain, 3D model, slot, or trip data change is verified by:

```bash
npm run verify
```

This runs:
- `npm run test:collisions` — 5,174+ 3D bounding-box & terrain/rail/water collision checks across all 8 island worlds
- `npm run test:invariants` — data & UI invariants (12-slot allocation, valid custom blueprints, asset paths)
- `npx tsc --noEmit` — full TypeScript type check
