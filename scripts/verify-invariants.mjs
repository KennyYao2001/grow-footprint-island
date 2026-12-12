import fs from "node:fs";
import path from "node:path";

/**
 * =========================================================================
 * GROW FOOTPRINT ISLAND — AUTOMATED RENDER, DATA & ARCHITECTURAL INVARIANTS
 * Prevents silent regressions across conversations:
 *   1. Valid JSON + lossless photos + valid 11-primitive 3D aiParts in data/trips.json & draft
 *   2. ALL 6 biomes support createdAt-newest-first + Dual-Slot custom 3D showcase
 *   3. EYEZMAZE OutlineEffect buffer-clear & Node 18 compatibility invariants
 * =========================================================================
 */

const ROOT = process.cwd();
const VALID_BIOMES = new Set(["mountain", "heritage", "city", "forest", "coast", "wonder"]);
const VALID_SHAPES = new Set([
  "box",
  "sphere",
  "cylinder",
  "cone",
  "torus",
  "capsule",
  "rock",
  "arch",
  "pyramid",
  "dome",
  "ring",
]);

const errors = [];
let checks = 0;

function assert(cond, msg) {
  checks++;
  if (!cond) errors.push(msg);
}

function validateAiParts(parts, ownerLabel) {
  assert(Array.isArray(parts) && parts.length >= 3 && parts.length <= 48, `${ownerLabel}: aiParts count (${parts?.length}) must be 3..48`);
  if (!Array.isArray(parts)) return;
  parts.forEach((p, idx) => {
    assert(VALID_SHAPES.has(p.shape), `${ownerLabel} part[${idx}] (${p.id}): invalid shape "${p.shape}"`);
    assert(
      Array.isArray(p.pos) && p.pos.length === 3 && p.pos.every((n) => typeof n === "number" && Number.isFinite(n)),
      `${ownerLabel} part[${idx}] (${p.id}): invalid pos ${JSON.stringify(p.pos)}`
    );
    assert(
      Array.isArray(p.args) && p.args.length >= 1 && p.args.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0),
      `${ownerLabel} part[${idx}] (${p.id}): args must be positive finite numbers`
    );
    assert(
      typeof p.color === "string" && /^#[0-9a-fA-F]{6}$/.test(p.color),
      `${ownerLabel} part[${idx}] (${p.id}): invalid hex color "${p.color}"`
    );
  });
}

// 1. Validate data/trips.json
const tripsPath = path.join(ROOT, "data", "trips.json");
assert(fs.existsSync(tripsPath), "data/trips.json is missing");
if (fs.existsSync(tripsPath)) {
  const trips = JSON.parse(fs.readFileSync(tripsPath, "utf8"));
  assert(Array.isArray(trips) && trips.length > 0, "data/trips.json must be a non-empty array");
  trips.forEach((t, i) => {
    const tag = `trips[${i}] (${t.title || t.id})`;
    assert(typeof t.id === "string" && t.id.length > 0, `${tag}: missing id`);
    assert(typeof t.title === "string" && t.title.trim().length > 0, `${tag}: missing title`);
    assert(VALID_BIOMES.has(t.biome), `${tag}: invalid biome "${t.biome}"`);
    assert(Array.isArray(t.photos) && t.photos.length >= 1 && t.photos.length <= 2, `${tag}: must have 1-2 original photos`);
    if (t.customAsset?.aiParts) {
      validateAiParts(t.customAsset.aiParts, tag);
    }
  });
}

// 2. Validate data/antigravity-draft.json (when present)
const draftPath = path.join(ROOT, "data", "antigravity-draft.json");
if (fs.existsSync(draftPath)) {
  const draft = JSON.parse(fs.readFileSync(draftPath, "utf8"));
  assert(typeof draft.version === "number" && draft.version >= 1, "draft: version must be >= 1");
  assert(typeof draft.updatedAt === "number" && draft.updatedAt > 0, "draft: updatedAt must be a positive timestamp");
  assert(draft.blueprint && VALID_BIOMES.has(draft.blueprint.biome), `draft: invalid biome "${draft.blueprint?.biome}"`);
  validateAiParts(draft.blueprint?.parts, `draft(${draft.blueprint?.name})`);
}

// 3. Verify 12-Slot Smart Overflow Allocator + Per-Model Click + Chronological Playback + EYEZMAZE Invariants
const slotsSrc = fs.readFileSync(path.join(ROOT, "src", "lib", "islandSlots.ts"), "utf8");
assert(
  slotsSrc.includes("allocateIslandTripSlots") && slotsSrc.includes("pinnedAt") && slotsSrc.includes("createdAt"),
  "src/lib/islandSlots.ts must prioritize pinnedAt then createdAt descending with smart cross-biome overflow borrowing"
);
const grow3dSrc = fs.readFileSync(path.join(ROOT, "src", "components", "GrowIsland3D.tsx"), "utf8");
assert(
  grow3dSrc.includes("island.slotAllocation.placed") && grow3dSrc.includes("userData.tripId") && grow3dSrc.includes("onSelectTripRef"),
  "GrowIsland3D.tsx must render placed trips individually with userData.tripId and per-model click raycasting"
);
assert(
  grow3dSrc.includes("outlineEffect.autoClear = true") && grow3dSrc.includes("renderer.clear()"),
  "GrowIsland3D.tsx must preserve outlineEffect.autoClear = true and renderer.clear() before outlineEffect.render()"
);
const workspaceSrc = fs.readFileSync(path.join(ROOT, "src", "components", "IslandWorkspace.tsx"), "utf8");
assert(
  workspaceSrc.includes("playbackTripIds") && workspaceSrc.includes("handleSelectTripOnIsland") && workspaceSrc.includes("handlePinTrip"),
  "IslandWorkspace.tsx must wire chronological playbackTripIds, per-model selection, and pin-to-island curation"
);

// 4. Verify Node 18 compatibility (NO `instanceof File` in API routes)
const apiDir = path.join(ROOT, "src", "app", "api");
function scanApi(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanApi(full);
    else if (entry.name.endsWith(".ts")) {
      const content = fs.readFileSync(full, "utf8");
      assert(!content.includes("instanceof File"), `${path.relative(ROOT, full)} uses 'instanceof File' which breaks on Node 18!`);
    }
  }
}
scanApi(apiDir);

console.log("=================================================================");
console.log("  GROW ISLAND RENDER, DATA & ARCHITECTURE INVARIANT CHECK");
console.log("=================================================================");
console.log(`  Total invariant checks : ${checks}`);
console.log(`  Failures detected      : ${errors.length}`);

if (errors.length > 0) {
  console.error("\n❌ INVARIANT FAILURES:");
  errors.forEach((e) => console.error(`  • ${e}`));
  process.exit(1);
}

console.log("\n✅ ALL RENDER, DATA & ARCHITECTURE INVARIANTS PASSED!\n");
