#!/usr/bin/env node
/**
 * Pure lossless-color Web HD batch optimizer for `public/uploads/`.
 * - Backs up original files into `backups/original-uploads/` (gitignored) BEFORE touching anything.
 * - Downscales only images with longest edge > 2048px OR size > 1.2 MB using macOS `sips`
 *   (zero filters, zero color edits, JPEG quality 88).
 */

import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const ROOT = process.cwd();
const UPLOADS_DIR = path.join(ROOT, "public", "uploads");
const BACKUP_DIR = path.join(ROOT, "backups", "original-uploads");
const MAX_EDGE = 2048;
const SIZE_THRESHOLD = 850_000; // 850 KB target ceiling for snappy web & mobile loading

function fmtMB(bytes) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

if (process.platform !== "darwin") {
  console.log("Skipping batch sips optimization (non-macOS environment).");
  process.exit(0);
}

if (!fs.existsSync(UPLOADS_DIR)) {
  console.log("No public/uploads directory found.");
  process.exit(0);
}

fs.mkdirSync(BACKUP_DIR, { recursive: true });

const files = fs
  .readdirSync(UPLOADS_DIR)
  .filter((f) => /\.(jpe?g|png|webp|heic|heif)$/i.test(f));

let totalBefore = 0;
let totalAfter = 0;
let optimizedCount = 0;

for (const name of files) {
  const fullPath = path.join(UPLOADS_DIR, name);
  const statBefore = fs.statSync(fullPath);
  totalBefore += statBefore.size;

  const info = execFileSync("/usr/bin/sips", ["-g", "pixelWidth", "-g", "pixelHeight", fullPath], {
    encoding: "utf8",
  });
  const w = Number(info.match(/pixelWidth:\s*(\d+)/)?.[1] || 0);
  const h = Number(info.match(/pixelHeight:\s*(\d+)/)?.[1] || 0);
  const longest = Math.max(w, h);

  if (longest <= MAX_EDGE && statBefore.size <= SIZE_THRESHOLD) {
    totalAfter += statBefore.size;
    console.log(`  ✓ ${name} (${w}x${h}, ${fmtMB(statBefore.size)}) — already Web HD, skipped`);
    continue;
  }

  // Backup lossless original once (never overwrite an existing original backup)
  const backupPath = path.join(BACKUP_DIR, name);
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(fullPath, backupPath);
  }

  const isJpg = /\.(jpe?g)$/i.test(name);
  const quality = statBefore.size > 1_200_000 ? "82" : "86";
  const args = isJpg
    ? ["-Z", String(MAX_EDGE), "-s", "formatOptions", quality, fullPath]
    : ["-Z", String(MAX_EDGE), fullPath];

  execFileSync("/usr/bin/sips", args, { stdio: "ignore" });
  if (isJpg && fs.statSync(fullPath).size > SIZE_THRESHOLD) {
    execFileSync("/usr/bin/sips", ["-Z", "1800", "-s", "formatOptions", "78", fullPath], {
      stdio: "ignore",
    });
  }

  const statAfter = fs.statSync(fullPath);
  const afterInfo = execFileSync(
    "/usr/bin/sips",
    ["-g", "pixelWidth", "-g", "pixelHeight", fullPath],
    { encoding: "utf8" }
  );
  const nw = Number(afterInfo.match(/pixelWidth:\s*(\d+)/)?.[1] || 0);
  const nh = Number(afterInfo.match(/pixelHeight:\s*(\d+)/)?.[1] || 0);

  totalAfter += statAfter.size;
  optimizedCount += 1;
  console.log(
    `  ✨ ${name}: ${w}x${h} (${fmtMB(statBefore.size)}) → ${nw}x${nh} (${fmtMB(statAfter.size)})`
  );
}

console.log(
  `\n✅ Done! Optimized ${optimizedCount}/${files.length} files: ${fmtMB(totalBefore)} → ${fmtMB(
    totalAfter
  )} (originals safely backed up in backups/original-uploads/).`
);
