#!/usr/bin/env node
/**
 * Builds the 100% read-only Public Showcase static bundle (`out/`) for GitHub Pages / Cloudflare / Vercel.
 *
 * Why stash `src/app/api` temporarily?
 * - Local Studio Edition (`npm run dev`) uses Next.js API routes for photo uploads, AI 3D sculpting,
 *   and Antigravity live sync.
 * - Next.js 13.5 `output: "export"` forbids dynamic API route handlers in static exports.
 * - Moving `src/app/api` into `.static-build-stash/api` inside a guaranteed `try / finally` block
 *   builds a zero-backend, zero-key, read-only static site into `out/` and restores `src/app/api` automatically.
 */

import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";

const ROOT = process.cwd();
const API_DIR = path.join(ROOT, "src", "app", "api");
const STASH_ROOT = path.join(ROOT, ".static-build-stash");
const STASH_API = path.join(STASH_ROOT, "api");
const OUT_DIR = path.join(ROOT, "out");

let stashed = false;

function restoreApiDir() {
  if (stashed && fs.existsSync(STASH_API) && !fs.existsSync(API_DIR)) {
    fs.renameSync(STASH_API, API_DIR);
    stashed = false;
  }
  if (fs.existsSync(STASH_ROOT)) {
    try {
      fs.rmSync(STASH_ROOT, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}

for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => {
    restoreApiDir();
    process.exit(1);
  });
}

try {
  // Recover if an earlier run crashed before restoring
  if (!fs.existsSync(API_DIR) && fs.existsSync(STASH_API)) {
    fs.renameSync(STASH_API, API_DIR);
  }

  if (fs.existsSync(API_DIR)) {
    fs.mkdirSync(STASH_ROOT, { recursive: true });
    fs.renameSync(API_DIR, STASH_API);
    stashed = true;
  }

  fs.rmSync(OUT_DIR, { recursive: true, force: true });

  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
  console.log(
    `\n🏝️  Building Public Harmless Showcase (read-only static export)${
      basePath ? ` [basePath=${basePath}]` : " [basePath=/]"
    }...\n`
  );

  const nextBin = path.join(
    ROOT,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "next.cmd" : "next"
  );

  const result = spawnSync(nextBin, ["build"], {
    cwd: ROOT,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_PUBLIC_MODE: "true",
      NEXT_PUBLIC_STATIC_EXPORT: "true",
      NEXT_PUBLIC_BASE_PATH: basePath,
    },
  });

  if (result.status !== 0) {
    process.exitCode = result.status ?? 1;
  } else {
    const indexHtml = path.join(OUT_DIR, "index.html");
    if (!fs.existsSync(indexHtml)) {
      console.error("❌ Static export completed but out/index.html was not found.");
      process.exitCode = 1;
    } else {
      // Ensure GitHub Pages serves `_next/` static chunks without Jekyll filtering
      fs.writeFileSync(path.join(OUT_DIR, ".nojekyll"), "");

      // Prune orphan or Demo-only images from `out/uploads/` (never touches local `public/uploads/`)
      try {
        const tripsPath = path.join(ROOT, "data", "trips.json");
        const outUploads = path.join(OUT_DIR, "uploads");
        if (fs.existsSync(tripsPath) && fs.existsSync(outUploads)) {
          const allTrips = JSON.parse(fs.readFileSync(tripsPath, "utf8"));
          const usedUploads = new Set();
          for (const t of allTrips) {
            if (/^demo\b/i.test(String(t.date || "").trim())) continue;
            for (const ph of t.photos || []) {
              const url = String(ph.url || "");
              if (url.startsWith("/uploads/")) {
                usedUploads.add(path.basename(url));
              }
            }
          }
          let pruned = 0;
          for (const fname of fs.readdirSync(outUploads)) {
            if (!usedUploads.has(fname)) {
              fs.rmSync(path.join(outUploads, fname), { force: true });
              pruned += 1;
            }
          }
          if (pruned > 0) {
            console.log(`🧹 Pruned ${pruned} unused/Demo upload file(s) from ./out/uploads/`);
          }
        }
      } catch {
        // Non-fatal
      }

      console.log(
        `\n✅ Public Showcase static bundle ready at ./out/ (100% read-only, zero API routes, zero secrets).\n`
      );
    }
  }
} finally {
  restoreApiDir();
}
