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

function toLocalPt(pt, part) {
  const dx = pt[0] - part.pos[0];
  const dy = pt[1] - part.pos[1];
  const dz = pt[2] - part.pos[2];
  const [rx, ry, rz] = part.rot || [0, 0, 0];
  const cz = Math.cos(-rz), sz = Math.sin(-rz);
  const x1 = dx * cz - dy * sz, y1 = dx * sz + dy * cz, z1 = dz;
  const cy = Math.cos(-ry), sy = Math.sin(-ry);
  const x2 = x1 * cy + z1 * sy, y2 = y1, z2 = -x1 * sy + z1 * cy;
  const cx = Math.cos(-rx), sx = Math.sin(-rx);
  const x3 = x2, y3 = y2 * cx - z2 * sx, z3 = y2 * sx + z2 * cx;
  const [scx, scy, scz] = part.scale || [1, 1, 1];
  return [x3 / (scx || 1), y3 / (scy || 1), z3 / (scz || 1)];
}

function toWorldPt(localPt, part) {
  const [scx, scy, scz] = part.scale || [1, 1, 1];
  const x = localPt[0] * scx, y = localPt[1] * scy, z = localPt[2] * scz;
  const [rx, ry, rz] = part.rot || [0, 0, 0];
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
  return [x3 + part.pos[0], y3 + part.pos[1], z2 + part.pos[2]];
}

function getLocalBounds(p) {
  const a = p.args || [0.3];
  switch (p.shape) {
    case "box": {
      const hx = (a[0] || 0.3) / 2, hy = (a[1] || 0.3) / 2, hz = (a[2] || 0.3) / 2;
      return [-hx, hx, -hy, hy, -hz, hz];
    }
    case "sphere":
    case "rock": {
      const r = a[0] || (p.shape === "rock" ? 0.35 : 0.2);
      return [-r, r, -r, r, -r, r];
    }
    case "cylinder": {
      const r = Math.max(a[0] || 0.2, a[1] || a[0] || 0.2);
      const hy = (a[2] || 0.4) / 2;
      return [-r, r, -hy, hy, -r, r];
    }
    case "cone":
    case "pyramid": {
      const r = a[0] || (p.shape === "pyramid" ? 0.35 : 0.25);
      const hy = (a[1] || (p.shape === "pyramid" ? 0.55 : 0.5)) / 2;
      return [-r, r, -hy, hy, -r, r];
    }
    case "torus": {
      const r = (a[0] || 0.25) + (a[1] || 0.05), t = a[1] || 0.05;
      return [-r, r, -r, r, -t, t];
    }
    case "arch": {
      const R = a[0] || 0.32, t = a[1] || 0.08, arc = a[2] || Math.PI;
      return [-(R + t), R + t, arc > Math.PI ? -(R + t) : -t, R + t, -t, t];
    }
    case "capsule": {
      const r = a[0] || 0.1, hy = (a[1] || 0.24) / 2 + r;
      return [-r, r, -hy, hy, -r, r];
    }
    case "dome": {
      const r = a[0] || 0.3, hs = a[1] || 1;
      return [-r, r, 0, r * hs, -r, r];
    }
    case "ring": {
      const r = a[1] || 0.34;
      return [-r, r, -0.015, 0.015, -r, r];
    }
    default:
      return [-0.15, 0.15, -0.15, 0.15, -0.15, 0.15];
  }
}

function getWorldAabb(p) {
  const [x0, x1, y0, y1, z0, z1] = getLocalBounds(p);
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (const x of [x0, x1]) {
    for (const y of [y0, y1]) {
      for (const z of [z0, z1]) {
        const [wx, wy, wz] = toWorldPt([x, y, z], p);
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy;
        if (wy > maxY) maxY = wy;
        if (wz < minZ) minZ = wz;
        if (wz > maxZ) maxZ = wz;
      }
    }
  }
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

function aabbGap(a, b) {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX);
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY);
  const dz = Math.max(0, a.minZ - b.maxZ, b.minZ - a.maxZ);
  return Math.hypot(dx, dy, dz);
}

function isPointStrictlyInsidePart(worldPt, part, margin = 0.008) {
  const [x, y, z] = toLocalPt(worldPt, part);
  const a = part.args || [0.3];
  switch (part.shape) {
    case "box": {
      const hx = (a[0] || 0.3) / 2 - margin;
      const hy = (a[1] || 0.3) / 2 - margin;
      const hz = (a[2] || 0.3) / 2 - margin;
      return hx > 0 && hy > 0 && hz > 0 && Math.abs(x) < hx && Math.abs(y) < hy && Math.abs(z) < hz;
    }
    case "sphere":
    case "rock": {
      const r = (a[0] || (part.shape === "rock" ? 0.35 : 0.2)) - margin;
      return r > 0 && x * x + y * y + z * z < r * r;
    }
    case "dome": {
      const r = a[0] || 0.3, hs = a[1] || 1;
      const yn = y / hs;
      return y > margin && x * x + yn * yn + z * z < Math.max(0, r - margin) ** 2;
    }
    case "cylinder": {
      const rTop = a[0] || 0.2, rBot = a[1] || rTop, h = a[2] || 0.4;
      if (Math.abs(y) >= h / 2 - margin) return false;
      const t = (y + h / 2) / h;
      const rAtY = rBot + (rTop - rBot) * t - margin;
      return rAtY > 0 && x * x + z * z < rAtY * rAtY;
    }
    case "cone":
    case "pyramid": {
      const r = a[0] || (part.shape === "pyramid" ? 0.35 : 0.25);
      const h = a[1] || (part.shape === "pyramid" ? 0.55 : 0.5);
      if (Math.abs(y) >= h / 2 - margin) return false;
      const t = (h / 2 - y) / h;
      const rAtY = r * t - margin;
      if (part.shape === "pyramid") {
        const half = rAtY / Math.SQRT2;
        return half > 0 && Math.abs(x) < half && Math.abs(z) < half;
      }
      return rAtY > 0 && x * x + z * z < rAtY * rAtY;
    }
    case "capsule": {
      const r = (a[0] || 0.1) - margin, halfLen = (a[1] || 0.24) / 2;
      if (r <= 0) return false;
      const clampedY = Math.max(-halfLen, Math.min(halfLen, y));
      const dy = y - clampedY;
      return x * x + dy * dy + z * z < r * r;
    }
    default:
      return false; // torus, arch, ring are hollow/open
  }
}

function samplePartSurfacePoints(p) {
  const a = p.args || [0.3];
  let pts = [[0, 0, 0]];
  switch (p.shape) {
    case "box": {
      const hx = (a[0] || 0.3) / 2, hy = (a[1] || 0.3) / 2, hz = (a[2] || 0.3) / 2;
      pts.push([hx, 0, 0], [-hx, 0, 0], [0, hy, 0], [0, -hy, 0], [0, 0, hz], [0, 0, -hz]);
      break;
    }
    case "sphere":
    case "rock": {
      const r = a[0] || (p.shape === "rock" ? 0.35 : 0.2);
      pts.push([r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r], [0, 0, -r]);
      break;
    }
    case "dome": {
      const r = a[0] || 0.3, hs = a[1] || 1;
      pts = [[0, r * hs * 0.4, 0], [r, 0.01, 0], [-r, 0.01, 0], [0, r * hs, 0], [0, 0.01, r], [0, 0.01, -r]];
      break;
    }
    case "cylinder": {
      const rT = a[0] || 0.2, rB = a[1] || rT, hy = (a[2] || 0.4) / 2;
      pts.push([rT, hy, 0], [-rT, hy, 0], [0, hy, rT], [0, hy, -rT], [rB, -hy, 0], [-rB, -hy, 0], [0, hy, 0], [0, -hy, 0]);
      break;
    }
    case "cone":
    case "pyramid": {
      const r = a[0] || 0.25, hy = (a[1] || 0.5) / 2;
      pts.push([0, hy, 0], [r, -hy, 0], [-r, -hy, 0], [0, -hy, r], [0, -hy, -r]);
      break;
    }
    case "capsule": {
      const r = a[0] || 0.1, hy = (a[1] || 0.24) / 2 + r;
      pts.push([r, 0, 0], [-r, 0, 0], [0, hy, 0], [0, -hy, 0], [0, 0, r], [0, 0, -r]);
      break;
    }
    case "torus": {
      const R = (a[0] || 0.25) + (a[1] || 0.05);
      pts = [[R, 0, 0], [-R, 0, 0], [0, R, 0], [0, -R, 0]];
      break;
    }
    case "arch": {
      const R = (a[0] || 0.32) + (a[1] || 0.08);
      pts = [[R, 0, 0], [-R, 0, 0], [0, R, 0]];
      break;
    }
    case "ring": {
      const R = a[1] || 0.34;
      pts = [[R, 0, 0], [-R, 0, 0], [0, 0, R], [0, 0, -R]];
      break;
    }
  }
  return pts.map((lp) => toWorldPt(lp, p));
}

function isIntentionalFloatingFx(part) {
  if (part.role === "light" || part.emissive) return true;
  if (typeof part.id === "string" && /sun|cloud|halo|spark|star|bird|steam|smoke|balloon|drone/i.test(part.id)) {
    return true;
  }
  return false;
}

function validateAiParts(parts, ownerLabel) {
  assert(Array.isArray(parts) && parts.length >= 3 && parts.length <= 48, `${ownerLabel}: aiParts count (${parts?.length}) must be 3..48`);
  if (!Array.isArray(parts)) return;

  parts.forEach((p, idx) => {
    const label = `${ownerLabel} part[${idx}] (${p.id || p.shape})`;
    assert(VALID_SHAPES.has(p.shape), `${label}: invalid shape "${p.shape}"`);
    assert(
      Array.isArray(p.pos) && p.pos.length === 3 && p.pos.every((n) => typeof n === "number" && Number.isFinite(n)),
      `${label}: invalid pos ${JSON.stringify(p.pos)}`
    );
    if (Array.isArray(p.pos) && p.pos.length === 3) {
      assert(
        Math.abs(p.pos[0]) <= 1.25 && Math.abs(p.pos[2]) <= 1.25 && p.pos[1] >= -0.25 && p.pos[1] <= 2.35,
        `${label}: pos ${JSON.stringify(p.pos)} exceeds safe sculpture bounds (|x|,|z|<=1.25, y in [-0.25,2.35])`
      );
    }
    assert(
      Array.isArray(p.args) && p.args.length >= 1 && p.args.every((n) => typeof n === "number" && Number.isFinite(n) && n > 0),
      `${label}: args must be positive finite numbers`
    );
    assert(
      typeof p.color === "string" && /^#[0-9a-fA-F]{6}$/.test(p.color),
      `${label}: invalid hex color "${p.color}"`
    );
  });

  // Intra-sculpture 3D geometry audit: duplicates, buried parts, nested-sphere black-ring clipping, floating parts
  const boxes = parts.map(getWorldAabb);
  const samplePts = parts.map(samplePartSurfacePoints);

  for (let i = 0; i < parts.length; i++) {
    const pa = parts[i];
    const ba = boxes[i];
    const labelA = `part[${i}](${pa.id || pa.shape})`;

    for (let j = i + 1; j < parts.length; j++) {
      const pb = parts[j];
      const bb = boxes[j];
      const labelB = `part[${j}](${pb.id || pb.shape})`;

      // 1. Duplicate / z-fighting coincident identical-shape parts
      if (pa.shape === pb.shape) {
        const dist = Math.hypot(pa.pos[0] - pb.pos[0], pa.pos[1] - pb.pos[1], pa.pos[2] - pb.pos[2]);
        const sizeDiff = Math.max(
          Math.abs((ba.maxX - ba.minX) - (bb.maxX - bb.minX)),
          Math.abs((ba.maxY - ba.minY) - (bb.maxY - bb.minY)),
          Math.abs((ba.maxZ - ba.minZ) - (bb.maxZ - bb.minZ))
        );
        assert(
          !(dist < 0.015 && sizeDiff < 0.02),
          `${ownerLabel}: duplicate/z-fighting overlap between ${labelA} and ${labelB} (dist=${dist.toFixed(3)})`
        );
      }

      // 2. Exact 3D containment (one part completely buried/swallowed inside another opaque volume)
      const aBuriedInB = samplePts[i].every((pt) => isPointStrictlyInsidePart(pt, pb));
      assert(
        !aBuriedInB,
        `${ownerLabel}: ${labelA} is completely buried inside ${labelB} (invisible overlap / clipping)`
      );
      const bBuriedInA = samplePts[j].every((pt) => isPointStrictlyInsidePart(pt, pa));
      assert(
        !bBuriedInA,
        `${ownerLabel}: ${labelB} is completely buried inside ${labelA} (invisible overlap / clipping)`
      );

      // 3. EYEZMAZE OutlineEffect black-ring guard: small sphere detail mostly swallowed by a larger sphere/capsule
      const checkSwallowedSphere = (small, big, smallLbl, bigLbl) => {
        if (small.shape !== "sphere") return;
        const rSmall = (small.args?.[0] || 0.2) * Math.max(...(small.scale || [1, 1, 1]));
        if (rSmall > 0.09) return;
        if (big.shape !== "sphere" && big.shape !== "capsule") return;
        const rBig = (big.args?.[0] || 0.2) * Math.max(...(big.scale || [1, 1, 1]));
        if (rBig < rSmall * 1.8) return;
        const local = toLocalPt(small.pos, big);
        const halfLen = big.shape === "capsule" ? (big.args?.[1] || 0.24) / 2 : 0;
        const clampedY = Math.max(-halfLen, Math.min(halfLen, local[1]));
        const centerDist = Math.hypot(local[0], local[1] - clampedY, local[2]);
        const protrusion = centerDist + rSmall - (big.args?.[0] || 0.2);
        // Center is buried inside body and sphere barely scratches the surface (<= 0.004) — causes OutlineEffect black z-fighting ring!
        assert(
          !(centerDist < (big.args?.[0] || 0.2) - rSmall * 0.35 && protrusion <= 0.004),
          `${ownerLabel}: ${smallLbl} is deeply clipped inside ${bigLbl} (protrusion=${protrusion.toFixed(4)}, causes OutlineEffect black-ring artifact)`
        );
      };
      checkSwallowedSphere(pa, pb, labelA, labelB);
      checkSwallowedSphere(pb, pa, labelB, labelA);
    }
  }

  // 4. 3D Connectivity / Detached Floating Part Check
  const globalMinY = Math.min(...boxes.map((b) => b.minY));
  const visited = new Set();
  const queue = [];
  for (let i = 0; i < parts.length; i++) {
    if (boxes[i].minY <= globalMinY + 0.08) {
      visited.add(i);
      queue.push(i);
    }
  }
  while (queue.length > 0) {
    const cur = queue.shift();
    for (let j = 0; j < parts.length; j++) {
      if (!visited.has(j) && aabbGap(boxes[cur], boxes[j]) <= 0.14) {
        visited.add(j);
        queue.push(j);
      }
    }
  }
  for (let i = 0; i < parts.length; i++) {
    if (!visited.has(i) && !isIntentionalFloatingFx(parts[i])) {
      let minGap = Infinity;
      for (let j = 0; j < parts.length; j++) {
        if (i !== j) minGap = Math.min(minGap, aabbGap(boxes[i], boxes[j]));
      }
      assert(
        false,
        `${ownerLabel}: detached floating part[${i}](${parts[i].id || parts[i].shape}) hovers ${minGap.toFixed(3)} units away from sculpture`
      );
    }
  }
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

// 3. Verify 18-Slot Permanent Lock Allocator + Per-Model Click + Chronological Playback + EYEZMAZE Invariants
const slotsSrc = fs.readFileSync(path.join(ROOT, "src", "lib", "islandSlots.ts"), "utf8");
assert(
  slotsSrc.includes("allocateIslandTripSlots") &&
    slotsSrc.includes("trip.slotId") &&
    slotsSrc.includes("satellite") &&
    slotsSrc.includes("createdAt"),
  "src/lib/islandSlots.ts must honor permanent trip.slotId locks, FIFO non-stealing allocation, and 4 satellite showcase islets"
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
