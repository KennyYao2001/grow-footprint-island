import * as THREE from "three";
import {
  AiSculpturePart,
  ARCHETYPE_META,
  ClayLandmarkId,
  ComboId,
  IslandArchetype,
  ProceduralAssetRecipe,
  SecretEndingId,
} from "@/types/footprint";
import {
  getIslandBlueprint,
  isInsideTrainTunnel,
  sampleRailwayPoint,
  SCENE_LAYOUT,
} from "./collisionRules";

/**
 * =========================================================================
 * EYEZMAZE GROW ISLAND CEL-SHADED TOON & WARM INK-LINE STYLE ENGINE
 * Converts PBR/Standard materials into crisp 3-band Flash vector cel-shading
 * while cleanly excluding transparent/FX/sky/ocean materials from ink outlines.
 * =========================================================================
 */
let cachedToonGradient: THREE.DataTexture | null = null;

export function getEyezmazeToonGradient(): THREE.DataTexture {
  if (cachedToonGradient) return cachedToonGradient;
  // Silky Ghibli × EYEZMAZE 64px warm-key / cool-shadow toon ramp (soft-stepped cel bands, zero muddy gray!)
  const width = 64;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const t = i / (width - 1);
    let r: number;
    let g: number;
    let b: number;
    if (t < 0.34) {
      // Soft cool-sky tinted shadow band (with subtle bounce lift at darkest edge)
      const k = t / 0.34;
      r = 178 + k * 14;
      g = 188 + k * 14;
      b = 208 + k * 12;
    } else if (t < 0.44) {
      // Smooth velvet cel transition from shadow -> sunlit midtone
      const k = (t - 0.34) / 0.1;
      const s = k * k * (3 - 2 * k);
      r = 192 + s * 46;
      g = 202 + s * 36;
      b = 220 + s * 14;
    } else if (t < 0.78) {
      // Clean warm-lit cel midtone
      const k = (t - 0.44) / 0.34;
      r = 238 + k * 12;
      g = 238 + k * 11;
      b = 234 + k * 8;
    } else {
      // Sun-kissed creamy highlight rim
      const k = (t - 0.78) / 0.22;
      const s = k * k * (3 - 2 * k);
      r = 250 + s * 5;
      g = 249 + s * 5;
      b = 242 + s * 6;
    }
    data[i * 4] = Math.round(Math.min(255, r));
    data[i * 4 + 1] = Math.round(Math.min(255, g));
    data[i * 4 + 2] = Math.round(Math.min(255, b));
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonGradient = tex;
  return tex;
}

const EYEZMAZE_INK_LINE_MAT = new THREE.LineBasicMaterial({
  color: 0x16100b,
  transparent: false,
});

/** Adds bold EYEZMAZE hand-drawn ink crease lines onto cliffs & mountains! */
export function addCliffCreaseLines(mesh: THREE.Mesh, thresholdAngle = 15) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lines = new THREE.LineSegments(edges, EYEZMAZE_INK_LINE_MAT);
  lines.scale.setScalar(1.005);
  mesh.add(lines);
}

/** Soft painted oval ground contact shadow (authentic EYEZMAZE Flash grounding, zero ugly cross-grass shadow streaks!) */
let cachedContactShadowTex: THREE.CanvasTexture | null = null;
export function createContactShadowDisc(radiusX: number, radiusZ = radiusX, opacity = 0.34): THREE.Mesh {
  if (!cachedContactShadowTex && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0.0, "rgba(22, 42, 6, 0.92)");
    g.addColorStop(0.62, "rgba(22, 42, 6, 0.55)");
    g.addColorStop(1.0, "rgba(22, 42, 6, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    cachedContactShadowTex = new THREE.CanvasTexture(c);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: cachedContactShadowTex ?? undefined,
    color: cachedContactShadowTex ? 0xffffff : 0x1e3a0a,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  mat.userData = { outlineParameters: { visible: false } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** Hand-painted pastel wildflower meadow patch (matches bottom-right of EYEZMAZE GROW Island!) */
let cachedMeadowPatchTex: THREE.CanvasTexture | null = null;
function getMeadowPatchTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  if (cachedMeadowPatchTex) return cachedMeadowPatchTex;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0.0, "rgba(246, 252, 185, 0.85)");
  g.addColorStop(0.65, "rgba(218, 242, 130, 0.55)");
  g.addColorStop(1.0, "rgba(180, 224, 60, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  // Scatter cute tiny white/lemon storybook blossoms inside the sunlit patch
  for (let i = 0; i < 42; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt(i / 42) * 46;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    ctx.fillStyle = i % 3 === 0 ? "#fffef5" : "#fef9c3";
    ctx.beginPath();
    ctx.arc(x, y, 2.2 + (i % 2) * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  cachedMeadowPatchTex = new THREE.CanvasTexture(c);
  cachedMeadowPatchTex.colorSpace = THREE.SRGBColorSpace;
  return cachedMeadowPatchTex;
}

/** Hand-painted EYEZMAZE warm chartreuse grass gradient texture (bright sunlit top -> richer olive rim) */
function createPaintedGrassTexture(baseHex: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const base = new THREE.Color(baseHex);
  const bright = base.clone().offsetHSL(0.01, 0.04, 0.06);
  const dark = base.clone().offsetHSL(-0.015, 0.02, -0.09);
  const g = ctx.createRadialGradient(128, 128, 18, 128, 128, 126);
  g.addColorStop(0.0, `#${bright.getHexString()}`);
  g.addColorStop(0.68, `#${base.getHexString()}`);
  g.addColorStop(1.0, `#${dark.getHexString()}`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an ORGANIC hand-sculpted wavy cliff wall with alternating warm-tan / dark-umber rock panels
 * + bold black ink vertical cliff cracks + overhanging lush grass cap with dark-olive shadow lip!
 */
function buildOrganicEyezmazeTerrace(opts: {
  topR: number;
  botR: number;
  cliffH: number;
  grassH: number;
  segments: number;
  wobble: number;
  seed: number;
  cliffHex: number;
  grassHex: number;
  scaleX?: number;
  scaleZ?: number;
  radiusFn?: (ang: number, r: number) => number;
}): THREE.Group {
  const {
    topR,
    botR,
    cliffH,
    grassH,
    segments,
    wobble,
    seed,
    cliffHex,
    grassHex,
    scaleX = 1,
    scaleZ = 1,
    radiusFn,
  } = opts;
  const g = new THREE.Group();

  const organicRadius = (ang: number, r: number) =>
    radiusFn
      ? radiusFn(ang, r)
      : r * (1 + wobble * (Math.sin(ang * 3 + seed) * 0.52 + Math.cos(ang * 5 - seed * 1.7) * 0.32 + Math.sin(ang * 7 + seed * 0.6) * 0.16));

  // 1. Organic faceted cliff cylinder with alternating warm-tan / darker-umber vertical rock strata!
  const cliffGeo = new THREE.CylinderGeometry(topR, botR, cliffH, segments, 1, false);
  const nonIdxCliff = cliffGeo.toNonIndexed();
  const pos = nonIdxCliff.attributes.position;
  const colArr = new Float32Array(pos.count * 3);
  const baseCol = new THREE.Color(cliffHex);
  const lightCol = baseCol.clone().offsetHSL(0.01, 0.02, 0.08);
  const darkCol = baseCol.clone().offsetHSL(-0.01, 0.03, -0.09);

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const r0 = Math.hypot(vx, vz);
    if (r0 > 0.01) {
      const ang = Math.atan2(vz, vx);
      const nr = organicRadius(ang, r0);
      pos.setX(i, (vx / r0) * nr);
      pos.setZ(i, (vz / r0) * nr);
    }
    // Continuous vertical ridge/slab color by azimuth sector (ZERO checkerboard!)
    const angForCol = Math.atan2(vz, vx);
    const sector = Math.floor((((angForCol + Math.PI) / (Math.PI * 2)) * segments + 0.5) % segments);
    const slabCol = sector % 3 === 0 ? lightCol : sector % 3 === 1 ? baseCol : darkCol;
    const underShade = vy > cliffH * 0.18 ? 0.88 : 1.0;
    colArr[i * 3] = slabCol.r * underShade;
    colArr[i * 3 + 1] = slabCol.g * underShade;
    colArr[i * 3 + 2] = slabCol.b * underShade;
  }
  nonIdxCliff.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  nonIdxCliff.computeVertexNormals();

  const cliffMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    vertexColors: true,
    gradientMap: getEyezmazeToonGradient(),
  });
  const cliffMesh = new THREE.Mesh(nonIdxCliff, cliffMat);
  cliffMesh.position.y = cliffH / 2;
  cliffMesh.castShadow = true;
  cliffMesh.receiveShadow = true;
  addCliffCreaseLines(cliffMesh, 12);
  g.add(cliffMesh);

  // 2. Dark-olive overhanging grass shadow lip hugging right under the grass cap!
  const lipGeo = new THREE.CylinderGeometry(topR * 1.032, topR * 1.01, grassH * 0.55, segments * 2, 1, false);
  const lipPos = lipGeo.attributes.position;
  for (let i = 0; i < lipPos.count; i++) {
    const vx = lipPos.getX(i);
    const vz = lipPos.getZ(i);
    const r0 = Math.hypot(vx, vz);
    if (r0 > 0.01) {
      const ang = Math.atan2(vz, vx);
      const nr = organicRadius(ang, r0);
      lipPos.setX(i, (vx / r0) * nr);
      lipPos.setZ(i, (vz / r0) * nr);
    }
  }
  lipGeo.computeVertexNormals();
  const lipColor = new THREE.Color(grassHex).offsetHSL(-0.02, 0.05, -0.17);
  const lipMesh = new THREE.Mesh(
    lipGeo,
    new THREE.MeshToonMaterial({ color: lipColor, gradientMap: getEyezmazeToonGradient() })
  );
  lipMesh.position.y = cliffH + grassH * 0.22;
  g.add(lipMesh);

  // 3. Vibrant overhanging scalloped grass cap with hand-painted radial warmth!
  const grassGeo = new THREE.CylinderGeometry(topR * 1.035, topR * 1.045, grassH * 0.65, segments * 2, 1, false);
  const gPos = grassGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const vx = gPos.getX(i);
    const vz = gPos.getZ(i);
    const r0 = Math.hypot(vx, vz);
    if (r0 > 0.01) {
      const ang = Math.atan2(vz, vx);
      const nr = organicRadius(ang, r0);
      gPos.setX(i, (vx / r0) * nr);
      gPos.setZ(i, (vz / r0) * nr);
    }
  }
  grassGeo.computeVertexNormals();
  const grassTex = createPaintedGrassTexture(grassHex);
  const grassMesh = new THREE.Mesh(
    grassGeo,
    new THREE.MeshToonMaterial({
      color: grassTex ? 0xffffff : grassHex,
      map: grassTex ?? null,
      gradientMap: getEyezmazeToonGradient(),
    })
  );
  // Exact top surface at local y = cliffH + grassH so parent sets position.y = targetTopY - (cliffH + grassH)!
  grassMesh.position.y = cliffH + grassH - (grassH * 0.65) / 2;
  grassMesh.receiveShadow = true;
  g.add(grassMesh);

  g.scale.set(scaleX, 1, scaleZ);
  return g;
}

/**
 * Iconic EYEZMAZE GROW Island Surface Storytelling Details:
 * 1. Crisp black-ink-bordered pale-sand ring road loop (just like the reference image!)
 * 2. Billowing dark-emerald cartoon tree canopy & chunky trunk hugging the northern highland cliff!
 * 3. Terracotta-rimmed sky-blue alpine crater pond perched beside the peak!
 * 4. Soft pastel wildflower meadow patches & chunky ink-outlined wooden rail fence!
 */
function buildEyezmazeSignatureDetails(archetype: IslandArchetype): THREE.Group {
  const details = new THREE.Group();
  const bp = getIslandBlueprint(archetype);

  // A. Ink-bordered pale-beige (or icy/sandy) ring path strictly flush on flat meadow grass (y = 0.456)
  // along the exact exposed portal-to-portal railway arc (NEVER floats in mid-air or clips the highland wall!)
  const [eastPortalAng, westPortalAng] = bp.railway.portalAngles;
  const exposedStart = eastPortalAng;
  const exposedEnd = westPortalAng + Math.PI * 2;
  const pathSteps = 56;
  const innerPts: THREE.Vector3[] = [];
  const outerPts: THREE.Vector3[] = [];
  const roadVerts: number[] = [];
  const halfW = 0.24;
  const getExposedPt = (i: number) => {
    const ang = exposedStart + (i / pathSteps) * (exposedEnd - exposedStart);
    const pt = getRailwayPoint(ang, archetype);
    const nextPt = getRailwayPoint(ang + 0.03, archetype);
    const tx = nextPt.x - pt.x;
    const tz = nextPt.z - pt.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;
    return { pt, nx, nz };
  };

  for (let i = 0; i < pathSteps; i++) {
    const a = getExposedPt(i);
    const b = getExposedPt(i + 1);
    if (isInsideTrainTunnel(a.pt.x, a.pt.z, archetype) && isInsideTrainTunnel(b.pt.x, b.pt.z, archetype)) {
      continue;
    }
    const yGround = 0.456;
    const aIn = new THREE.Vector3(a.pt.x - a.nx * halfW, yGround, a.pt.z - a.nz * halfW);
    const aOut = new THREE.Vector3(a.pt.x + a.nx * halfW, yGround, a.pt.z + a.nz * halfW);
    const bIn = new THREE.Vector3(b.pt.x - b.nx * halfW, yGround, b.pt.z - b.nz * halfW);
    const bOut = new THREE.Vector3(b.pt.x + b.nx * halfW, yGround, b.pt.z + b.nz * halfW);
    roadVerts.push(
      aIn.x, aIn.y, aIn.z, aOut.x, aOut.y, aOut.z, bOut.x, bOut.y, bOut.z,
      aIn.x, aIn.y, aIn.z, bOut.x, bOut.y, bOut.z, bIn.x, bIn.y, bIn.z
    );
    innerPts.push(new THREE.Vector3(aIn.x, yGround + 0.005, aIn.z));
    outerPts.push(new THREE.Vector3(aOut.x, yGround + 0.005, aOut.z));
  }

  if (roadVerts.length > 0) {
    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.computeVertexNormals();
    const roadColor =
      archetype === "winter-glacier"
        ? 0xcbe8f6
        : archetype === "desert-oasis"
        ? 0xd8a862
        : archetype === "volcanic-hotspring"
        ? 0x9e9589
        : 0xe8d6a8;
    const roadMat = new THREE.MeshToonMaterial({
      color: roadColor,
      gradientMap: getEyezmazeToonGradient(),
      side: THREE.DoubleSide,
    });
    roadMat.userData = { outlineParameters: { visible: false } };
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    details.add(roadMesh);

    const inkRoadMat = new THREE.LineBasicMaterial({ color: 0x16100b });
    details.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(innerPts), inkRoadMat));
    details.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(outerPts), inkRoadMat));
  }

  // B. Billowing Cartoon Foliage Canopy wrapping THIS island's highland ridge (adapted to biome palette!)
  const canopyBrightHex =
    archetype === "winter-glacier"
      ? 0xb8e6f8
      : archetype === "desert-oasis"
      ? 0x4ca64c
      : archetype === "canyon-terrace"
      ? 0x7ab032
      : 0x139e36;
  const canopyDeepHex =
    archetype === "winter-glacier"
      ? 0x7ac3e6
      : archetype === "desert-oasis"
      ? 0x2d7d3a
      : archetype === "canyon-terrace"
      ? 0x568722
      : 0x0b7826;
  const canopyBright = new THREE.MeshToonMaterial({ color: canopyBrightHex, gradientMap: getEyezmazeToonGradient() });
  const canopyDeep = new THREE.MeshToonMaterial({ color: canopyDeepHex, gradientMap: getEyezmazeToonGradient() });
  const trunkMat = new THREE.MeshToonMaterial({ color: 0x8b4f24, gradientMap: getEyezmazeToonGradient() });

  const hl = bp.highland;
  const canopyAngles = [-2.55, -2.15, -1.75, -1.15, -0.78, -0.45];
  canopyAngles.forEach((a, idx) => {
    const px = hl.cx + Math.cos(a) * (hl.rx * 0.86);
    const pz = hl.cz + Math.sin(a) * (hl.rz * 0.86);
    const r = 0.34 + (idx % 2) * 0.06;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), idx % 2 === 0 ? canopyBright : canopyDeep);
    puff.scale.set(1.22, 0.72, 1.08);
    puff.position.set(px, hl.topY + 0.08, pz);
    puff.castShadow = true;
    puff.receiveShadow = true;
    details.add(puff);
  });
  // Chunky cartoon tree trunk peeking down along the highland cliff edge (like the reference!)
  const cliffTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.56, 8), trunkMat);
  cliffTrunk.position.set(hl.cx + hl.rx * 0.72, 0.72, hl.cz - hl.rz * 0.12);
  details.add(cliffTrunk);

  // C. Iconic Terracotta-Rimmed Sky-Blue Alpine Crater Pond (matching GROW Island reference on classic!)
  if (bp.mountain.craterPond) {
    const cp = bp.mountain.craterPond;
    const craterRim = new THREE.Mesh(
      new THREE.TorusGeometry(cp.radius, 0.065, 8, 16),
      new THREE.MeshToonMaterial({ color: 0xb57445, gradientMap: getEyezmazeToonGradient() })
    );
    craterRim.rotation.x = Math.PI / 2;
    craterRim.position.set(cp.x, hl.topY + 0.03, cp.z);
    const craterWater = new THREE.Mesh(
      new THREE.CircleGeometry(cp.radius - 0.02, 16),
      new THREE.MeshBasicMaterial({ color: 0x3bc8f5 })
    );
    craterWater.rotation.x = -Math.PI / 2;
    craterWater.position.set(cp.x, hl.topY + 0.052, cp.z);
    craterWater.material.userData = { outlineParameters: { visible: false } };
    details.add(craterRim, craterWater);
  }

  // D. Soft Pastel Cream-White Wildflower Meadow Patches (skip on snow/desert for logical authenticity!)
  if (archetype !== "winter-glacier" && archetype !== "desert-oasis") {
    const meadowTex = getMeadowPatchTexture();
    if (meadowTex) {
      const patchMat = new THREE.MeshBasicMaterial({
        map: meadowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      patchMat.userData = { outlineParameters: { visible: false } };
      [
        [2.28, 0.456, 2.02, 1.15],
        [-2.42, 0.456, 1.72, 0.95],
        [bp.onkyHomeSpots[0].x + 0.36, 0.456, bp.onkyHomeSpots[0].z + 0.14, 0.92],
      ].forEach(([mx, my, mz, ms]) => {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(ms, ms * 0.8), patchMat);
        p.rotation.x = -Math.PI / 2;
        p.position.set(mx, my, mz);
        details.add(p);
      });
    }
  }

  // E. Cute Chunky Ink-Outlined Wooden Rail Fence!
  const fenceWood = new THREE.MeshToonMaterial({
    color: archetype === "winter-glacier" ? 0xcbe4f5 : 0x9c683d,
    gradientMap: getEyezmazeToonGradient(),
  });
  const fenceGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.055), fenceWood);
    post.position.set(i * 0.26, 0.12, 0);
    fenceGroup.add(post);
  }
  const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.045, 0.035), fenceWood);
  rail1.position.set(0.26, 0.17, 0);
  const rail2 = rail1.clone();
  rail2.position.y = 0.09;
  fenceGroup.add(rail1, rail2);
  fenceGroup.position.set(bp.slots.fence.x, 0.45, bp.slots.fence.z);
  fenceGroup.rotation.y = bp.slots.fence.rotY;
  details.add(fenceGroup);

  return details;
}

/** Disable OutlineEffect ink contour on non-solid FX / transparent / sky / ocean materials */
export function disableOutlineOnObject(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mats.forEach((m) => {
      if (!m) return;
      m.userData = { ...m.userData, outlineParameters: { visible: false } };
    });
  });
}

/** Recursively converts an entire 3D hierarchy to authentic EYEZMAZE Flash cel-shaded Toon style! */
export function applyEyezmazeToonStyle(
  root: THREE.Object3D,
  outlineThickness = 0.0026
) {
  const grad = getEyezmazeToonGradient();
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;

    const convertMat = (m: THREE.Material): THREE.Material => {
      if (m.userData?.outlineParameters?.visible === false) {
        return m;
      }
      // Keep transparent hitboxes, beams, glows, and ShaderMaterials cleanly un-outlined
      if (
        m instanceof THREE.ShaderMaterial ||
        (m.transparent && m.opacity < 0.75)
      ) {
        m.userData = { ...m.userData, outlineParameters: { visible: false } };
        return m;
      }
      if (m instanceof THREE.MeshToonMaterial) {
        m.gradientMap = grad;
        if (!m.userData?.outlineParameters) {
          m.userData = { ...m.userData, outlineParameters: { thickness: outlineThickness } };
        }
        return m;
      }
      if (
        m instanceof THREE.MeshStandardMaterial ||
        m instanceof THREE.MeshPhysicalMaterial ||
        m instanceof THREE.MeshLambertMaterial ||
        m instanceof THREE.MeshPhongMaterial
      ) {
        const toon = new THREE.MeshToonMaterial({
          color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
          map: m.map ?? null,
          emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0x000000),
          emissiveIntensity: m.emissiveIntensity ?? 0,
          gradientMap: grad,
          transparent: m.transparent,
          opacity: m.opacity,
          side: m.side,
        });
        toon.userData = {
          ...m.userData,
          outlineParameters: m.userData?.outlineParameters ?? {
            thickness: outlineThickness,
          },
        };
        return toon;
      }
      return m;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(convertMat);
    } else {
      mesh.material = convertMat(mesh.material);
    }
  });
}

/** Creates a true luminance alphaMap (white at apex y=0 -> black before far base) */
export function createSoftFadeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 16, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 118);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.35, "#999999");
  grad.addColorStop(0.75, "#262626");
  grad.addColorStop(1, "#000000");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Soft radial alphaMap so the 3D ocean gently blends into the sky horizon & aurora */
export function createOceanFadeTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.55, "#cccccc");
  grad.addColorStop(0.85, "#333333");
  grad.addColorStop(1, "#000000");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Builds a dynamic CanvasTexture from a photo URL (gracefully draws a crisp placeholder first) */
export function createPhotoCanvasTexture(
  photoUrl: string | undefined,
  fallbackColor = "#fbbf24",
  addFilmSprockets = false
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext("2d")!;

  const drawFrame = (img?: HTMLImageElement) => {
    ctx.fillStyle = addFilmSprockets ? "#18181b" : "#fffbeb";
    ctx.fillRect(0, 0, 256, 192);

    const padX = addFilmSprockets ? 10 : 12;
    const padY = addFilmSprockets ? 26 : 12;
    const innerW = 256 - padX * 2;
    const innerH = 192 - padY * 2;

    if (img) {
      ctx.drawImage(img, padX, padY, innerW, innerH);
    } else {
      const g = ctx.createLinearGradient(0, 0, 256, 192);
      g.addColorStop(0, fallbackColor);
      g.addColorStop(1, "#38bdf8");
      ctx.fillStyle = g;
      ctx.fillRect(padX, padY, innerW, innerH);
    }

    if (addFilmSprockets) {
      ctx.fillStyle = "#fde68a";
      for (let x = 14; x < 246; x += 26) {
        ctx.fillRect(x, 6, 14, 10);
        ctx.fillRect(x, 176, 14, 10);
      }
    }
  };

  drawFrame();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  if (photoUrl && typeof window !== "undefined") {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      drawFrame(img);
      tex.needsUpdate = true;
    };
    img.src = photoUrl;
  }
  return tex;
}

/**
 * =========================================================================
 * UNIFIED WATER-FREE RAILWAY GEOMETRY (Shared by Steam Train & Film Coaster)
 * In twin-crescent, smoothly rises onto an elevated wooden trestle bridge
 * across the south bay so the train NEVER touches water or clips the bridge!
 * =========================================================================
 */
export function getRailwayPoint(
  angle: number,
  archetype: IslandArchetype
): THREE.Vector3 {
  const pt = sampleRailwayPoint(angle, archetype);
  return new THREE.Vector3(pt.x, pt.y, pt.z);
}

export function buildRailwayTrestleBridge(): THREE.Group {
  const bridge = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xc88a4b, roughness: 0.72 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x854d1e, roughness: 0.8 });

  // Build sleek curved wooden deck sleepers directly underneath the elevated railway span!
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const ang = Math.PI * 0.3 + (i / steps) * (Math.PI * 0.4);
    const pt = getRailwayPoint(ang, "twin-crescent");
    const nextPt = getRailwayPoint(ang + 0.02, "twin-crescent");
    const yaw = Math.atan2(nextPt.x - pt.x, nextPt.z - pt.z);

    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.055, 0.16), woodMat);
    plank.position.set(pt.x, pt.y - 0.04, pt.z);
    plank.rotation.y = yaw;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);

    // Side railings
    [-0.21, 0.21].forEach((side) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.035), darkWoodMat);
      post.position.set(
        pt.x + Math.cos(yaw) * side,
        pt.y + 0.03,
        pt.z - Math.sin(yaw) * side
      );
      bridge.add(post);
    });

    // Timber bridge piers reaching cleanly down from strictly underneath the wooden deck (zero top poke-through!)
    if (i === 2 || i === 5 || i === 9 || i === 12) {
      const deckBottomY = pt.y - 0.068;
      const pierH = Math.max(0.22, deckBottomY - 0.02);
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, pierH, 8), darkWoodMat);
      pier.position.set(pt.x, deckBottomY - pierH / 2, pt.z);
      pier.castShadow = true;
      bridge.add(pier);
    }
  }

  return bridge;
}

/**
 * =========================================================================
 * REAL VISIBLE CLIFF-FACE STONE ARCH TRAIN TUNNEL PORTALS
 * Positioned strictly on the outer face of the northern highland cliff wall
 * where the railway enters & exits (zero burial inside the cliff!).
 * =========================================================================
 */
export function buildTrainTunnelPortals(archetype: IslandArchetype): THREE.Group {
  const bp = getIslandBlueprint(archetype);
  const meta = ARCHETYPE_META[archetype];
  const style = bp.railway.tunnelStyle;
  const portals = new THREE.Group();

  const palette =
    style === "wood-mine"
      ? { stone: 0xa15a2c, trim: 0x7a3e18, cap: meta.grassColor, glow: 0x090d16 }
      : style === "crystal-sky"
      ? { stone: 0x7dd3fc, trim: 0xe0f2fe, cap: meta.grassColor, glow: 0x0c4a6e }
      : style === "coral"
      ? { stone: 0xe7c598, trim: 0xfef3c7, cap: meta.grassColor, glow: 0x1e293b }
      : style === "lava-tube"
      ? { stone: 0x4b4859, trim: 0x71717a, cap: meta.grassColor, glow: 0x3b120b }
      : style === "ice-cave"
      ? { stone: 0x7dd3fc, trim: 0xdbeafe, cap: 0xf0f9ff, glow: 0x083344 }
      : style === "sandstone"
      ? { stone: 0xd99b52, trim: 0xf4cf8b, cap: meta.grassColor, glow: 0x2c1b0e }
      : { stone: 0x94a3b8, trim: 0xcbd5e1, cap: meta.grassColor, glow: 0x090d16 };

  const stoneMat = new THREE.MeshToonMaterial({ color: palette.stone, gradientMap: getEyezmazeToonGradient() });
  const trimMat = new THREE.MeshToonMaterial({ color: palette.trim, gradientMap: getEyezmazeToonGradient() });
  const roofGrassMat = new THREE.MeshToonMaterial({ color: palette.cap, gradientMap: getEyezmazeToonGradient() });
  const darkMat = new THREE.MeshBasicMaterial({ color: palette.glow });
  darkMat.userData = { outlineParameters: { visible: false } };

  const portalAngles = bp.railway.portalAngles;

  portalAngles.forEach((ang, idx) => {
    const pt = getRailwayPoint(ang, archetype);
    const outDirAng = idx === 0 ? ang + 0.08 : ang - 0.08;
    const outPt = getRailwayPoint(outDirAng, archetype);
    const yaw = Math.atan2(outPt.x - pt.x, outPt.z - pt.z);

    const p = new THREE.Group();

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.36), stoneMat);
    leftWall.position.set(-0.29, 0.22, -0.06);
    leftWall.castShadow = true;

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.36), stoneMat);
    rightWall.position.set(0.29, 0.22, -0.06);
    rightWall.castShadow = true;

    if (style === "wood-mine") {
      // Rustic Western Canyon Timber Cross-Beam Mine Portal!
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.22), trimMat);
      beam.position.set(0, 0.48, 0.04);
      beam.castShadow = true;
      p.add(beam);
    } else {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.29, 0.095, 12, 20, Math.PI),
        trimMat
      );
      arch.position.set(0, 0.26, 0.08);
      arch.castShadow = true;

      const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.16), trimMat);
      keystone.position.set(0, 0.56, 0.1);
      keystone.castShadow = true;
      p.add(arch, keystone);
    }

    // Glowing accent crystals for crystal-sky / ice-cave / lava-tube!
    if (style === "ice-cave" || style === "crystal-sky" || style === "lava-tube") {
      const crystalHex = style === "lava-tube" ? 0xf97316 : 0x38bdf8;
      const cMat = new THREE.MeshBasicMaterial({ color: crystalHex });
      [-0.32, 0.32].forEach((cx) => {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), cMat);
        shard.scale.set(0.7, 1.4, 0.7);
        shard.position.set(cx, 0.48, 0.12);
        p.add(shard);
      });
    }

    const hillCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      roofGrassMat
    );
    hillCap.scale.set(1.15, 0.55, 1.05);
    hillCap.position.set(0, 0.48, -0.14);

    const cavityArch = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18, 0, Math.PI), darkMat);
    cavityArch.position.set(0, 0.26, 0.04);
    const cavityBase = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.28), darkMat);
    cavityBase.position.set(0, 0.13, 0.04);
    const cavityBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.32), darkMat);
    cavityBack.position.set(0, 0.26, -0.13);

    p.add(leftWall, rightWall, hillCap, cavityArch, cavityBase, cavityBack);
    p.position.set(pt.x, 0.45, pt.z);
    p.rotation.y = yaw;
    portals.add(p);
  });

  applyEyezmazeToonStyle(portals, 0.0028);
  return portals;
}

export function getDockPlacement(archetype: IslandArchetype): {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  kind: "harbor-pier" | "sky-airship" | "ice-pier" | "caravan-post";
} {
  const d = getIslandBlueprint(archetype).dock;
  return { x: d.x, y: d.y, z: d.z, rotY: d.rotY, scale: d.scale, kind: d.kind };
}

/**
 * Custom EYEZMAZE thematic docks for non-standard worlds:
 * - Floating Cloud: Cantilevered Sky-Airship Pier + Moored Striped Mini-Blimp!
 * - Desert Oasis: Golden Caravan Post with Striped Awning + Desert Sand-Skiff!
 * - Winter Glacier: Frosted Timber Ice-Breaker Pier + Glowing Ice Lantern!
 */
export function buildCustomDock3D(archetype: IslandArchetype): THREE.Group | null {
  const dp = getDockPlacement(archetype);
  if (dp.kind === "harbor-pier") return null;

  const g = new THREE.Group();
  const wood = new THREE.MeshToonMaterial({ color: 0xb97a45, gradientMap: getEyezmazeToonGradient() });
  const darkWood = new THREE.MeshToonMaterial({ color: 0x7a4822, gradientMap: getEyezmazeToonGradient() });
  const cream = new THREE.MeshToonMaterial({ color: 0xfff7e6, gradientMap: getEyezmazeToonGradient() });

  if (dp.kind === "sky-airship") {
    // Cantilevered wooden sky-bridge extending into open sky!
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.92), wood);
    deck.position.set(0, 0.14, 0.08);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), darkWood);
    strutL.position.set(-0.26, -0.05, -0.18);
    strutL.rotation.x = 0.52;
    const strutR = strutL.clone();
    strutR.position.x = 0.26;
    g.add(deck, strutL, strutR);

    // Side rails & brass mooring bollard
    [-0.31, 0.31].forEach((rx) => {
      for (let i = 0; i < 3; i++) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.26, 8), darkWood);
        post.position.set(rx, 0.28, -0.24 + i * 0.34);
        g.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.78), cream);
      rail.position.set(rx, 0.36, 0.10);
      g.add(rail);
    });

    // Cute moored striped mini-airship bobbing right off the pier tip!
    const blimp = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 16, 12),
      new THREE.MeshToonMaterial({ color: 0xff8fab, gradientMap: getEyezmazeToonGradient() })
    );
    hull.scale.set(0.85, 0.82, 1.55);
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.31, 0.045, 8, 16),
      cream
    );
    stripe.scale.set(0.95, 0.92, 1);
    const tailFin = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.04, 0.24),
      new THREE.MeshToonMaterial({ color: 0x38bdf8, gradientMap: getEyezmazeToonGradient() })
    );
    tailFin.position.set(0, 0, -0.46);
    const gondola = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.26), darkWood);
    gondola.position.set(0, -0.34, 0.02);
    blimp.add(hull, stripe, tailFin, gondola);
    blimp.position.set(0.05, 0.74, 0.92);
    blimp.rotation.y = 0.25;
    blimp.userData.bobOffset = 1.1;
    g.add(blimp);
  } else if (dp.kind === "caravan-post") {
    // Warm Desert Caravan Landing Deck + Striped Awning + Cute Sand-Skiff!
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.86), wood);
    deck.position.set(0, 0.12, 0.05);
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.62, 8), darkWood);
    postL.position.set(-0.30, 0.42, -0.22);
    const postR = postL.clone();
    postR.position.x = 0.30;
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.06, 0.48),
      new THREE.MeshToonMaterial({ color: 0xe65c4f, gradientMap: getEyezmazeToonGradient() })
    );
    awning.position.set(0, 0.72, -0.14);
    awning.rotation.x = 0.22;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.49), cream);
    stripe.position.set(0, 0.725, -0.14);
    stripe.rotation.x = 0.22;

    // Cute Desert Sand-Skiff resting on golden dune beside the post!
    const skiff = new THREE.Group();
    const skHull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.68), darkWood);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.64, 8), wood);
    mast.position.set(0, 0.34, 0);
    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.48, 3),
      new THREE.MeshToonMaterial({ color: 0xfff3c4, gradientMap: getEyezmazeToonGradient() })
    );
    sail.scale.set(0.25, 1, 1);
    sail.position.set(0, 0.38, 0.06);
    skiff.add(skHull, mast, sail);
    skiff.position.set(0.06, 0.06, 0.88);
    skiff.rotation.y = 0.35;
    g.add(deck, postL, postR, awning, stripe, skiff);
  } else if (dp.kind === "ice-pier") {
    // Frosted Timber Ice-Breaker Pier with Snow-Capped Posts & Ice Lantern!
    const snowMat = new THREE.MeshToonMaterial({ color: 0xf0f9ff, gradientMap: getEyezmazeToonGradient() });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.92), wood);
    deck.position.set(0, 0.24, 0.06);
    const snowTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.88), snowMat);
    snowTop.position.set(0, 0.31, 0.06);
    g.add(deck, snowTop);
    [-0.28, 0.28].forEach((px) => {
      [-0.25, 0.32].forEach((pz) => {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.68, 8), darkWood);
        pile.position.set(px, 0.12, pz);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), snowMat);
        cap.scale.set(1, 0.55, 1);
        cap.position.set(px, 0.48, pz);
        g.add(pile, cap);
      });
    });
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
    );
    lantern.position.set(0.28, 0.58, 0.32);
    g.add(lantern);
  }

  g.position.set(dp.x, dp.y, dp.z);
  g.rotation.y = dp.rotY;
  applyEyezmazeToonStyle(g, 0.0026);
  return g;
}

/**
 * =========================================================================
 * STYLIZED GLSL TOY-DIORAMA OCEAN SHADER
 * Features: turquoise shallow lagoon halo, deep cobalt open sea, animated
 * shoreline surf foam bands, sunlit water caustics, and soft horizon fade!
 * =========================================================================
 */
/**
 * =========================================================================
 * CUTE WIND-SWEPT STYLIZED TOON OCEAN SHADER (Wind Waker / Animal Crossing!)
 * Features:
 * - Clean, cheerful storybook cerulean-to-turquoise cel-shaded water (ZERO muddy glare!)
 * - Rhythmic wind-blown swells rolling across the sea wave-by-wave ("一股一股拍打过来")
 * - Cute scalloped white foam crescents riding each wind gust
 * - Bubbly scalloped double-layer beach surf lapping rhythmically around the island & islet
 * - Ultra-clean crisp horizon meeting our clear sky dome, 3D Sun & puffy white clouds!
 * =========================================================================
 */
export function createStylizedOceanMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.32, 0.28, -0.9).normalize() },
      uShallowColor: { value: new THREE.Color(0x1b88e6) },
      uMidColor: { value: new THREE.Color(0x0d68cc) },
      uDeepColor: { value: new THREE.Color(0x0854b5) },
      uFoamColor: { value: new THREE.Color(0xffffff) },
      uSunColor: { value: new THREE.Color(0xfffbe0) },
      uSkyHorizonColor: { value: new THREE.Color(0x0fd9f5) },
      uHasIslet: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;

      void main() {
        vec3 pos = position;
        vec2 p = pos.xz;
        // Subtle crisp EYEZMAZE flat-graphic sea breathing (keeps shoreline crisp & clean!)
        float wave = sin(p.x * 0.45 + uTime * 1.4) * cos(p.y * 0.45 - uTime * 1.1) * 0.025;
        float dist = length(p);
        float curveDrop = 0.0;
        if (dist > 20.0) {
          float excess = dist - 20.0;
          curveDrop = excess * excess * 0.0038;
        }
        pos.y += wave - curveDrop;
        vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSunColor;
      uniform vec3 uSkyHorizonColor;
      uniform float uHasIslet;

      varying vec3 vWorldPos;

      // Crisp deterministic bubbly foam dot field (EYEZMAZE GROW Island polka-dot surf!)
      float bubbleDots(vec2 uv, float scale, float radius) {
        vec2 g = uv * scale;
        vec2 id = floor(g);
        vec2 f = fract(g) - 0.5;
        float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
        vec2 off = vec2(fract(h * 13.7) - 0.5, fract(h * 29.3) - 0.5) * 0.42;
        float d = length(f - off);
        float r = radius * (0.65 + 0.65 * fract(h * 7.3));
        return 1.0 - smoothstep(r - 0.05, r + 0.03, d);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float mainDist = length(p);
        float isletDist = length(p - vec2(5.95, -1.15));

        // 1. Clean high-saturation EYEZMAZE cobalt/royal blue ocean (two crisp graphic bands!)
        float nearSea = 1.0 - smoothstep(4.6, 13.5, mainDist);
        vec3 col = mix(uDeepColor, uMidColor, nearSea);
        float shoreTint = 1.0 - smoothstep(4.2, 6.2, mainDist);
        col = mix(col, uShallowColor, shoreTint * 0.42);

        // 2. Iconic EYEZMAZE GROW Island Bubbly White Shoreline Wave-Skirt Speckled with Crisp Blue Bubbles!
        float ang = atan(p.y, p.x);
        float swellPulse = sin(uTime * 1.55 - mainDist * 1.1) * 0.055;
        float wavyEdge = sin(ang * 14.0 + uTime * 1.25) * 0.115
                       + cos(ang * 9.0 - uTime * 0.95) * 0.085
                       + sin(ang * 21.0 + uTime * 1.8) * 0.035;
        float dMain = mainDist - wavyEdge - swellPulse;

        // Crisp dark-ink coastline rim right where brown cliff meets sea
        float inkRim = (1.0 - smoothstep(4.18, 4.26, dMain)) * smoothstep(4.04, 4.10, dMain);

        // Wide puffy bright-white scalloped surf collar around the island (faithful to GROW Island reference!)
        float whiteBand = smoothstep(4.18, 4.24, dMain) * (1.0 - smoothstep(4.78, 4.92, dMain));

        // Second rhythmic cute foam ripple pulsing gently outward from the main surf skirt!
        float ripplePhase = fract(uTime * 0.24);
        float rippleR = 4.65 + ripplePhase * 0.82;
        float rippleAlpha = sin(ripplePhase * 3.14159);
        float rippleWave = smoothstep(rippleR - 0.10, rippleR - 0.03, dMain)
                         * (1.0 - smoothstep(rippleR + 0.03, rippleR + 0.12, dMain))
                         * rippleAlpha * 0.85;

        // Outer bubbly scalloped spray dots dancing right outside the white band
        float outerZone = smoothstep(4.64, 4.74, dMain) * (1.0 - smoothstep(5.05, 5.45, dMain));
        vec2 rotP = vec2(p.x * cos(uTime * 0.035) - p.y * sin(uTime * 0.035),
                         p.x * sin(uTime * 0.035) + p.y * cos(uTime * 0.035));
        float whiteBubbles = bubbleDots(rotP, 4.1, 0.31) * outerZone;

        // Iconic blue speckled polka-dot bubbles INSIDE the white shoreline band (signature EYEZMAZE detail!)
        float innerDotZone = smoothstep(4.34, 4.44, dMain) * (1.0 - smoothstep(4.82, 4.96, dMain));
        float blueSpecklesA = bubbleDots(rotP + vec2(1.7, 2.3), 4.6, 0.27) * innerDotZone;
        float blueSpecklesB = bubbleDots(rotP * 1.35 - vec2(2.1, 0.8), 5.8, 0.22) * innerDotZone;

        // Matching bubbly white surf ring around the eastern palm mini-islet (ONLY when this island has the islet!)
        float iAng = atan(p.y + 1.15, p.x - 5.95);
        float iWave = sin(iAng * 8.0 + uTime * 1.2) * 0.055;
        float dIslet = isletDist - iWave;
        float isletWhite = smoothstep(0.76, 0.81, dIslet) * (1.0 - smoothstep(1.02, 1.10, dIslet)) * uHasIslet;
        float isletSpeckles = bubbleDots(rotP, 5.0, 0.26) * smoothstep(0.84, 0.90, dIslet) * (1.0 - smoothstep(1.02, 1.12, dIslet)) * uHasIslet;

        float foamMask = clamp(whiteBand + whiteBubbles + rippleWave + isletWhite, 0.0, 1.0);
        // Punch clean cobalt-blue polka dots into the white surf band!
        foamMask = clamp(foamMask - (blueSpecklesA + blueSpecklesB * 0.7 + isletSpeckles) * 0.92, 0.0, 1.0);

        col = mix(col, uFoamColor, foamMask);
        col = mix(col, vec3(0.11, 0.08, 0.06), inkRim * 0.88);

        // 3. Cute Cartoon Crescent Wave-Crests ("可爱浪花") rolling gently across open sea!
        vec2 waveCell = vec2(p.x * 0.34 + uTime * 0.28, p.y * 0.56 - sin(uTime * 0.6 + p.x * 0.3) * 0.08);
        vec2 wId = floor(waveCell);
        vec2 wF = fract(waveCell) - 0.5;
        float wSeed = fract(sin(dot(wId, vec2(19.1, 83.7))) * 43758.5453);
        // Cute curved smile-arc wave crest + tiny trailing droplet dot!
        float arcY = wF.y - (wF.x * wF.x * 1.35 - 0.06);
        float cuteArc = (1.0 - smoothstep(0.032, 0.052, abs(arcY)))
                      * (1.0 - smoothstep(0.18, 0.26, abs(wF.x)))
                      * step(0.68, wSeed);
        float cuteBubble = (1.0 - smoothstep(0.038, 0.052, length(wF - vec2(0.29, 0.04))))
                         * step(0.74, wSeed);
        float openMask = smoothstep(5.4, 7.2, mainDist) * (1.0 - smoothstep(15.0, 26.0, mainDist))
                       * smoothstep(1.3, 1.9, isletDist);
        col = mix(col, mix(uShallowColor, uFoamColor, 0.82), clamp(cuteArc + cuteBubble, 0.0, 1.0) * openMask * 0.78);

        // 4. Cozy Afternoon Sunlit Shimmer Glinting Gently Across the Distant Cobalt Sea!
        vec3 toPoint = normalize(vec3(p.x, 0.0, p.y));
        float sunAlign = clamp(dot(toPoint.xz, normalize(uSunDir.xz)), 0.0, 1.0);
        float softSunGlow = pow(sunAlign, 10.0) * smoothstep(7.0, 26.0, mainDist);
        col = mix(col, uSunColor, softSunGlow * 0.22);

        // Soft luminous horizon transition so sea & sky feel airy and expansive
        float horizonRim = smoothstep(22.0, 42.0, mainDist);
        col = mix(col, uSkyHorizonColor, horizonRim * 0.20);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  mat.userData = { outlineParameters: { visible: false } };
  return mat;
}

/**
 * =========================================================================
 * BOUNDLESS STYLIZED GOLDEN SAND-DUNE SEA SHADER (for Desert Oasis World!)
 * ZERO ocean — warm rolling EYEZMAZE cartoon dunes with sunlit wind ripples!
 * =========================================================================
 */
export function createDesertDuneSeaMaterial(): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uSunlitSand: { value: new THREE.Color(0xf7d780) },
      uMidSand: { value: new THREE.Color(0xe6b55c) },
      uShadowSand: { value: new THREE.Color(0xc98b44) },
      uHorizonSand: { value: new THREE.Color(0xfbe5a8) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying float vDuneHeight;

      void main() {
        vec3 pos = position;
        vec2 p = pos.xz;
        float dist = length(p);
        float outer = smoothstep(4.4, 8.2, dist);
        float dune = (sin(p.x * 0.24 + p.y * 0.14) * 0.55 + cos(p.y * 0.22 - p.x * 0.12) * 0.42) * outer;
        float curveDrop = dist > 20.0 ? (dist - 20.0) * (dist - 20.0) * 0.0034 : 0.0;
        pos.y += dune - curveDrop;
        vDuneHeight = dune;
        vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunlitSand;
      uniform vec3 uMidSand;
      uniform vec3 uShadowSand;
      uniform vec3 uHorizonSand;
      varying vec3 vWorldPos;
      varying float vDuneHeight;

      void main() {
        vec2 p = vWorldPos.xz;
        float dist = length(p);

        // Two-band cel-shaded rolling dune crests & warm terracotta shadows
        float band = smoothstep(-0.28, 0.28, vDuneHeight);
        vec3 col = mix(uShadowSand, uMidSand, smoothstep(-0.45, 0.02, vDuneHeight));
        col = mix(col, uSunlitSand, band);

        // Crisp dark-ochre base collar where island cliffs meet the desert floor
        float rimShade = 1.0 - smoothstep(4.15, 4.75, dist);
        col = mix(col, uShadowSand * 0.88, rimShade * 0.55);

        // Cute hand-drawn golden wind-ripple arcs across the dunes
        float ripple = sin(p.x * 2.1 + sin(p.y * 0.8) * 1.4 + uTime * 0.18);
        float rippleLine = smoothstep(0.86, 0.96, ripple) * smoothstep(5.0, 7.5, dist) * (1.0 - smoothstep(16.0, 26.0, dist));
        col = mix(col, uHorizonSand, rippleLine * 0.35);

        float horizonFade = smoothstep(20.0, 42.0, dist);
        col = mix(col, uHorizonSand, horizonFade * 0.35);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  mat.userData = { outlineParameters: { visible: false } };
  return mat;
}

/**
 * =========================================================================
 * CRYSTAL-CLEAR 3D SKY DOME + RADIANT SHINING SUN + PUFFY SUMMER CLOUDS
 * High-visibility clear sky with ZERO murky haze!
 * =========================================================================
 */
export interface SkyEnvironmentRefs {
  group: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  sunGroup: THREE.Group;
  sunCoreMat: THREE.MeshBasicMaterial;
  sunHaloMat: THREE.SpriteMaterial;
  sunRaysGroup: THREE.Group;
  moonGroup: THREE.Group;
  starsGroup: THREE.Group;
  auroraMesh: THREE.Mesh;
  auroraMat: THREE.ShaderMaterial;
  clouds: THREE.Group[];
}

function createSunGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, "rgba(255, 253, 224, 1)");
  g.addColorStop(0.28, "rgba(255, 238, 153, 0.72)");
  g.addColorStop(0.62, "rgba(255, 214, 102, 0.22)");
  g.addColorStop(1, "rgba(255, 214, 102, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function buildClearSkyAndSun3D(): SkyEnvironmentRefs {
  const group = new THREE.Group();

  // 1. High-Visibility Crystal-Clear 3D Sky Dome (ZERO fog!)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x1384eb) },
      uMidSkyColor: { value: new THREE.Color(0x4bc3ff) },
      uHorizonColor: { value: new THREE.Color(0xbceeff) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uZenithColor, smoothstep(0.22, 0.75, h));
        // Airy pastel cloud-mist sky below the horizon for Floating Sky Island!
        float below = smoothstep(0.0, -0.58, vWorldDir.y);
        vec3 lowerSky = mix(uHorizonColor, vec3(0.76, 0.94, 1.0), 0.55);
        col = mix(col, lowerSky, below);
        // Gentle cozy warm sunlit atmosphere softly blooming from the upper-right sky
        vec3 sunDir = normalize(vec3(0.45, 0.22, -0.86));
        float sunBloom = pow(max(0.0, dot(normalize(vWorldDir), sunDir)), 7.0);
        col += vec3(0.28, 0.24, 0.14) * sunBloom * (1.0 - smoothstep(0.45, 0.9, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(115, 32, 24), skyMat);
  group.add(skyDome);

  // 2. Real Radiant 3D Sun shining clearly in the upper-right sky!
  const sunGroup = new THREE.Group();
  const sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xfffce0 });
  const sunCore = new THREE.Mesh(new THREE.SphereGeometry(1.75, 24, 18), sunCoreMat);

  const sunHaloMat = new THREE.SpriteMaterial({
    map: createSunGlowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.92,
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.scale.set(11.5, 11.5, 1);

  // Delicate stylized golden sunbeams around the sun
  const sunRaysGroup = new THREE.Group();
  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.52,
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.95, 6), rayMat);
    ray.position.set(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 0);
    ray.rotation.z = a - Math.PI / 2;
    sunRaysGroup.add(ray);
  }

  sunGroup.add(sunCore, sunHalo, sunRaysGroup);
  // Placed right in the crisp clear upper-right sky cleanly below top-right HUD pills!
  sunGroup.position.set(11.8, 0.35, -42);
  group.add(sunGroup);

  // 3. Crisp Crescent Moon + Starfield for Aurora Night
  const moonGroup = new THREE.Group();
  const moonOrb = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
  );
  const moonGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSunGlowTexture(),
      color: 0xbae6fd,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  moonGlow.scale.set(7.5, 7.5, 1);
  moonGroup.add(moonOrb, moonGlow);
  moonGroup.position.set(13.5, 1.6, -42);
  moonGroup.visible = false;
  group.add(moonGroup);

  const starsGroup = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const starGeo = new THREE.SphereGeometry(0.14, 8, 6);
  // Distribute crisp twinkling stars clearly visible across the night horizon band above the sea!
  for (let i = 0; i < 85; i++) {
    const theta = (i / 85) * Math.PI * 2 + (i % 3) * 0.08;
    const elev = -0.02 + ((i * 0.073) % 0.24);
    const r = 56;
    const s = new THREE.Mesh(starGeo, starMat);
    s.position.set(
      Math.cos(theta) * Math.cos(elev) * r,
      Math.sin(elev) * r - 1.2,
      Math.sin(theta) * Math.cos(elev) * r
    );
    s.scale.setScalar(0.55 + (i % 4) * 0.28);
    starsGroup.add(s);
  }
  starsGroup.visible = false;
  group.add(starsGroup);

  // 3b. Real 3D Flowing Northern Lights Aurora Curtain across the starry night sky!
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.x * 9.0 + uTime * 0.7) * 1.6 + cos(uv.x * 5.0 - uTime * 0.5) * 1.1;
        p.y += sin(uv.x * 6.0 + uTime * 0.45) * 0.55;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float wave = sin(vUv.x * 14.0 + uTime * 0.8) * 0.5 + 0.5;
        float shimmer = sin(vUv.x * 28.0 - uTime * 1.4) * 0.5 + 0.5;
        float vMask = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float hMask = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        vec3 green = vec3(0.18, 0.94, 0.68);
        vec3 cyan = vec3(0.22, 0.78, 0.98);
        vec3 violet = vec3(0.68, 0.45, 0.98);
        vec3 col = mix(green, cyan, wave * 0.65);
        col = mix(col, violet, smoothstep(0.35, 0.92, vUv.y) * 0.75);
        float alpha = vMask * hMask * (0.45 + 0.35 * shimmer) * 0.78;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const auroraGeo = new THREE.PlaneGeometry(44, 6.2, 48, 8);
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(-1.5, 0.85, -40);
  auroraMesh.visible = false;
  group.add(auroraMesh);

  // 4. Crisp Sculpted Fluffy White Summer Clouds floating clearly above the horizon!
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    emissive: 0xeaf7ff,
    emissiveIntensity: 0.38,
  });
  const clouds: THREE.Group[] = [];
  const cloudConfigs: [number, number, number, number][] = [
    [-16.5, 0.8, -38, 1.32],
    [-6.2, 2.2, -43, 1.12],
    [3.8, 0.6, -41, 0.92],
    [22.5, 0.9, -36, 1.18],
    [-26.0, 1.8, -32, 1.05],
  ];
  cloudConfigs.forEach(([cx, cy, cz, sc]) => {
    const cl = new THREE.Group();
    const puffs: [number, number, number, number][] = [
      [0, 0.2, 0, 1.15],
      [-1.05, -0.05, 0.1, 0.85],
      [1.05, -0.08, -0.05, 0.88],
      [-0.45, 0.42, 0.22, 0.72],
      [0.52, 0.35, -0.18, 0.74],
    ];
    puffs.forEach(([px, py, pz, pr]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(pr, 16, 12), cloudMat);
      m.position.set(px, py, pz);
      m.scale.set(1.15, 0.78, 0.92);
      cl.add(m);
    });
    cl.position.set(cx, cy, cz);
    cl.scale.setScalar(sc);
    cl.userData.baseX = cx;
    cl.userData.baseY = cy;
    group.add(cl);
    clouds.push(cl);
  });

  // Disable OutlineEffect on sky dome, sun, moon, stars, aurora & drifting background clouds
  disableOutlineOnObject(group);

  return {
    group,
    skyMat,
    sunGroup,
    sunCoreMat,
    sunHaloMat,
    sunRaysGroup,
    moonGroup,
    starsGroup,
    auroraMesh,
    auroraMat,
    clouds,
  };
}

/**
 * =========================================================================
 * 1. FOUR DISTINCT ANNUAL ISLAND TERRAIN ARCHETYPES
 * Each year automatically gets a totally different 3D island silhouette!
 * =========================================================================
 */
/**
 * =========================================================================
 * 1. EIGHT COMPLETELY DISTINCT SCULPTED EYEZMAZE ISLAND WORLDS!
 * Every archetype builds its OWN undulating multi-tier plateau, stepped
 * side cliff shelves, unique geology, and theme-matched shoreline details.
 * =========================================================================
 */
export function buildIslandTerrain3D(archetype: IslandArchetype): {
  group: THREE.Group;
  foamRing1: THREE.Mesh;
  foamRing2: THREE.Mesh;
  oceanColor: number;
} {
  const meta = ARCHETYPE_META[archetype];
  const bp = getIslandBlueprint(archetype);
  const group = new THREE.Group();

  const grassBrightHex = new THREE.Color(meta.grassColor).offsetHSL(0, 0.03, 0.03).getHex();
  const cliffDarkHex = new THREE.Color(meta.cliffColor).offsetHSL(0, 0.02, -0.06).getHex();

  const grassMat = new THREE.MeshToonMaterial({ color: meta.grassColor, gradientMap: getEyezmazeToonGradient() });
  const grassBrightMat = new THREE.MeshToonMaterial({ color: grassBrightHex, gradientMap: getEyezmazeToonGradient() });
  const cliffMat = new THREE.MeshToonMaterial({ color: meta.cliffColor, gradientMap: getEyezmazeToonGradient() });
  const cliffDarkMat = new THREE.MeshToonMaterial({ color: cliffDarkHex, gradientMap: getEyezmazeToonGradient() });

  // Subtle shoreline foam rings (hidden on non-ocean sky & desert worlds!)
  const hasWater = bp.surroundings !== "sky" && bp.surroundings !== "desert";
  const foamMat1 = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: hasWater ? 0.2 : 0.0,
    side: THREE.DoubleSide,
  });
  foamMat1.userData = { outlineParameters: { visible: false } };
  const foamRing1 = new THREE.Mesh(new THREE.RingGeometry(4.30, 4.44, 64), foamMat1);
  foamRing1.rotation.x = -Math.PI / 2;
  foamRing1.position.y = -0.15;
  foamRing1.visible = hasWater;
  group.add(foamRing1);

  const foamMat2 = foamMat1.clone();
  foamMat2.opacity = hasWater ? 0.08 : 0.0;
  foamMat2.userData = { outlineParameters: { visible: false } };
  const foamRing2 = new THREE.Mesh(new THREE.RingGeometry(4.62, 4.72, 64), foamMat2);
  foamRing2.rotation.x = -Math.PI / 2;
  foamRing2.position.y = -0.16;
  foamRing2.visible = hasWater;
  group.add(foamRing2);

  // Helper to mount any TerraceLobe at its EXACT mathematical topY!
  const mountLobe = (lobe: typeof bp.highland, segments = 16, wobble = 0.044, isStep = false) => {
    const t = buildOrganicEyezmazeTerrace({
      topR: 1.0,
      botR: 1.09,
      cliffH: lobe.cliffH,
      grassH: lobe.grassH,
      segments,
      wobble,
      seed: lobe.seed,
      cliffHex: isStep ? meta.cliffColor : cliffDarkHex,
      grassHex: isStep ? meta.grassColor : grassBrightHex,
      scaleX: lobe.rx,
      scaleZ: lobe.rz,
    });
    t.position.set(lobe.cx, lobe.topY - (lobe.cliffH + lobe.grassH), lobe.cz);
    group.add(t);
  };

  if (archetype === "twin-crescent") {
    // ---- TWIN-CRESCENT: Seamless Single-Mesh Twin-Lobe Crescent Lake Island (ZERO overlap / ZERO Z-fighting!) ----
    const twinCrescentRadius = (ang: number, r: number) => {
      let dSouth = ang - Math.PI / 2;
      while (dSouth > Math.PI) dSouth -= Math.PI * 2;
      while (dSouth < -Math.PI) dSouth += Math.PI * 2;
      const coveIndent = 0.122 * Math.exp(-(dSouth * dSouth) / (2 * 0.34 * 0.34));
      const twinLobe = 0.034 * Math.cos(2 * ang);
      const gentleWobble = 0.014 * Math.sin(ang * 3 + 1.4) + 0.008 * Math.cos(ang * 5 - 2.1);
      return r * (1 + twinLobe - coveIndent + gentleWobble);
    };

    const crescentTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.18,
      botR: 4.38,
      cliffH: 0.52,
      grassH: 0.18,
      segments: 28,
      wobble: 0.02,
      seed: 1.4,
      cliffHex: meta.cliffColor,
      grassHex: meta.grassColor,
      radiusFn: twinCrescentRadius,
    });
    crescentTerrace.position.set(0, -0.25, 0);

    // Conform the subtle shoreline foam rings cleanly to the exact crescent bay silhouette!
    [foamRing1, foamRing2].forEach((ring) => {
      const rp = ring.geometry.attributes.position;
      for (let i = 0; i < rp.count; i++) {
        const vx = rp.getX(i);
        const vy = rp.getY(i);
        const r0 = Math.hypot(vx, vy);
        if (r0 > 0.01) {
          // RingGeometry lies in XY and is rotated -PI/2 around X (so world Z = -local Y)
          const worldAng = Math.atan2(-vy, vx);
          const nr = twinCrescentRadius(worldAng, r0);
          rp.setX(i, (vx / r0) * nr);
          rp.setY(i, (vy / r0) * nr);
        }
      }
      rp.needsUpdate = true;
    });

    // Recessed golden crescent sandbar tucked cleanly inside the southern cove edge (well below y=0.45 grass!)
    const sandyCove = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.38, 0.22, 22),
      new THREE.MeshToonMaterial({ color: 0xf4dc98, gradientMap: getEyezmazeToonGradient() })
    );
    sandyCove.position.set(0, -0.14, 3.22);
    sandyCove.scale.set(1.22, 1, 0.58);
    sandyCove.receiveShadow = true;

    group.add(crescentTerrace, sandyCove, buildRailwayTrestleBridge());
  } else if (archetype === "floating-cloud") {
    // ---- FLOATING-CLOUD: Pure Sky Island (ZERO Ocean!) — Inverted Tapered Sky-Rock + Waterfalls + Glowing Crystals ----
    const baseTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.14, botR: 3.76, cliffH: 0.56, grassH: 0.18, segments: 18, wobble: 0.04, seed: 7.4,
      cliffHex: meta.cliffColor, grassHex: meta.grassColor,
    });
    baseTerrace.position.y = -0.29;
    group.add(baseTerrace);

    // Sculpted inverted rocky floating-island underbelly + dangling root vines!
    const underSpire = new THREE.Mesh(new THREE.ConeGeometry(3.65, 2.35, 14), cliffDarkMat);
    underSpire.rotation.x = Math.PI;
    underSpire.position.y = -1.45;
    addCliffCreaseLines(underSpire, 16);
    group.add(underSpire);

    const underTip = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.25, 9), cliffMat);
    underTip.rotation.x = Math.PI;
    underTip.position.set(0.2, -2.95, 0.1);
    group.add(underTip);

    // 2 Cascading Cartoon Sky-Waterfalls pouring straight off the floating island edge into cloud mist!
    const wfMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
    wfMat.userData = { outlineParameters: { visible: false } };
    const mistMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    mistMat.userData = { outlineParameters: { visible: false } };
    [
      { x: -3.96, z: 1.55, rotY: -1.18 },
      { x: 1.65, z: 3.92, rotY: 0.38 },
    ].forEach(({ x, z, rotY }) => {
      const wf = new THREE.Group();
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 10), wfMat);
      lip.position.set(0, 0.02, -0.06);
      const stream = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.35, 0.08), wfMat);
      stream.position.set(0, -1.16, 0);
      const streak = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.25, 0.10), mistMat);
      streak.position.set(-0.08, -1.14, 0.02);
      const mist1 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), mistMat);
      mist1.scale.set(1.3, 0.65, 1.1);
      mist1.position.set(0, -2.35, 0.08);
      wf.add(lip, stream, streak, mist1);
      wf.position.set(x, 0.43, z);
      wf.rotation.y = rotY;
      group.add(wf);
    });

    // Glowing sky-blue levitation crystal clusters embedded around the rim
    const crystalMat = new THREE.MeshToonMaterial({ color: 0x38bdf8, gradientMap: getEyezmazeToonGradient() });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      if (Math.cos(a) > 0.85 && Math.abs(Math.sin(a)) < 0.35) continue; // Keep East sky-pier clear
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat);
      cr.scale.set(0.8, 1.4, 0.8);
      cr.position.set(Math.cos(a) * 3.95, -0.22, Math.sin(a) * 3.95);
      cr.rotation.z = Math.cos(a) * 0.3;
      group.add(cr);
    }
  } else if (archetype === "canyon-terrace") {
    // ---- CANYON-TERRACE: Red-Rock Stratified Sandstone Decagon Cliffs ----
    const baseTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.14, botR: 4.38, cliffH: 0.56, grassH: 0.18, segments: 12, wobble: 0.028, seed: 2.6,
      cliffHex: meta.cliffColor, grassHex: meta.grassColor,
    });
    baseTerrace.position.y = -0.29;
    // Warm ochre geological strata band hugging the red cliff wall
    const strataBand = new THREE.Mesh(
      new THREE.CylinderGeometry(4.24, 4.30, 0.14, 12),
      new THREE.MeshToonMaterial({ color: 0xe69f56, gradientMap: getEyezmazeToonGradient() })
    );
    strataBand.position.y = 0.04;
    group.add(baseTerrace, strataBand);
  } else if (archetype === "atoll-ring") {
    // ---- ATOLL-RING: Tropical Coral-Sand Rim + Shallow Turquoise Lagoon Halo ----
    const coralReef = new THREE.Mesh(
      new THREE.CylinderGeometry(4.85, 5.25, 0.10, 40),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.42 })
    );
    (coralReef.material as THREE.Material).userData = { outlineParameters: { visible: false } };
    coralReef.position.y = -0.21;
    const sandCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(4.36, 4.54, 0.24, 24),
      new THREE.MeshToonMaterial({ color: 0xfbe3a4, gradientMap: getEyezmazeToonGradient() })
    );
    sandCollar.position.y = -0.08;
    const baseTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.14, botR: 4.34, cliffH: 0.52, grassH: 0.18, segments: 18, wobble: 0.042, seed: 6.1,
      cliffHex: meta.cliffColor, grassHex: meta.grassColor,
    });
    baseTerrace.position.y = -0.25;
    group.add(coralReef, sandCollar, baseTerrace);
  } else if (archetype === "volcanic-hotspring") {
    // ---- VOLCANIC-HOTSPRING: Charcoal Basalt Hexagonal Columns + Steaming Onsen Pools ----
    const baseTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.14, botR: 4.38, cliffH: 0.56, grassH: 0.18, segments: 12, wobble: 0.028, seed: 8.2,
      cliffHex: meta.cliffColor, grassHex: meta.grassColor,
    });
    baseTerrace.position.y = -0.29;
    group.add(baseTerrace);

    const colGeo = new THREE.CylinderGeometry(0.21, 0.23, 0.54, 6);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      // Keep SE dock angle clear (~1.18 rad)
      if (Math.abs(a - 1.2) < 0.34) continue;
      const hScale = 0.72 + (i % 3) * 0.22;
      const col = new THREE.Mesh(colGeo, i % 2 === 0 ? cliffDarkMat : cliffMat);
      col.scale.set(1, hScale, 1);
      col.position.set(Math.cos(a) * 4.28, 0.02 + (hScale - 0.8) * 0.12, Math.sin(a) * 4.28);
      col.castShadow = true;
      group.add(col);
    }

    const onsenWaterMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
    onsenWaterMat.userData = { outlineParameters: { visible: false } };
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.52 });
    steamMat.userData = { outlineParameters: { visible: false } };
    [
      [3.88, 2.48],
      [-3.88, 2.48],
    ].forEach(([ox, oz]) => {
      const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.68, 0.34, 12), cliffDarkMat);
      shelf.position.set(ox, 0.02, oz);
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 16), onsenWaterMat);
      pool.position.set(ox, 0.20, oz);
      const steam1 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), steamMat);
      steam1.position.set(ox - 0.09, 0.44, oz);
      const steam2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), steamMat);
      steam2.position.set(ox + 0.11, 0.58, oz - 0.08);
      group.add(shelf, pool, steam1, steam2);
    });
  } else if (archetype === "winter-glacier") {
    // ---- WINTER-GLACIER (NEW!): Crisp Snow Plateau + Faceted Crystal-Cyan Ice Cliffs ----
    const baseTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.16, botR: 4.40, cliffH: 0.56, grassH: 0.18, segments: 14, wobble: 0.036, seed: 3.5,
      cliffHex: meta.cliffColor, grassHex: meta.grassColor,
    });
    baseTerrace.position.y = -0.29;
    // Sparkling ice-shelf edge trim
    const iceShelf = new THREE.Mesh(
      new THREE.CylinderGeometry(4.42, 4.60, 0.14, 14),
      new THREE.MeshToonMaterial({ color: 0xbbe8ff, gradientMap: getEyezmazeToonGradient() })
    );
    iceShelf.position.y = -0.14;
    group.add(baseTerrace, iceShelf);
  } else if (archetype === "desert-oasis") {
    // ---- DESERT-OASIS (NEW!): Sculpted Golden Sandstone Terrace + Emerald Oasis Ring ----
    const baseTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.16, botR: 4.44, cliffH: 0.56, grassH: 0.18, segments: 18, wobble: 0.034, seed: 9.1,
      cliffHex: meta.cliffColor, grassHex: meta.grassColor,
    });
    baseTerrace.position.y = -0.29;
    // Warm sunlit emerald grass collar framing the central desert oasis pond!
    const oasisGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.24, 0.04, 24),
      new THREE.MeshToonMaterial({ color: 0x65c946, gradientMap: getEyezmazeToonGradient() })
    );
    oasisGrass.position.set(bp.slots.pond.x, 0.448, bp.slots.pond.z);
    oasisGrass.scale.set(1.15, 1, 0.88);
    (oasisGrass.material as THREE.Material).userData = { outlineParameters: { visible: false } };
    group.add(baseTerrace, oasisGrass);
  } else {
    // ---- CLASSIC: Iconic EYEZMAZE Organic Undulating Terrace ----
    const baseTerrace = buildOrganicEyezmazeTerrace({
      topR: 4.16, botR: 4.38, cliffH: 0.54, grassH: 0.18, segments: 20, wobble: 0.036, seed: 0.8,
      cliffHex: meta.cliffColor, grassHex: meta.grassColor,
    });
    baseTerrace.position.y = -0.27;
    group.add(baseTerrace);
  }

  // Mount THIS island's BOLD, unmistakable 2nd-tier highland architecture (8 totally different shapes, ZERO building drift!)
  const hl = bp.highland;
  const hlBaseY = hl.topY - (hl.cliffH + hl.grassH);

  if (bp.highlandStyle === "twin-mound") {
    // TWIN-CRESCENT 2ND TIER: Seamless single-mesh twin-knoll plateau with a clean front saddle notch
    // right under the vermilion-wood garden arch bridge (ZERO overlapping cylinders / ZERO Z-fighting!)
    const twinHighlandRadius = (ang: number, r: number) => {
      let dSouth = ang - Math.PI / 2;
      while (dSouth > Math.PI) dSouth -= Math.PI * 2;
      while (dSouth < -Math.PI) dSouth += Math.PI * 2;
      const frontNotch = 0.28 * Math.exp(-(dSouth * dSouth) / (2 * 0.30 * 0.30));
      const twinWing = 0.045 * Math.cos(2 * ang);
      const wobble = 0.022 * Math.sin(ang * 3 + 5.1) + 0.012 * Math.cos(ang * 5 - 3.2);
      return r * (1 + twinWing - frontNotch + wobble);
    };

    const unifiedHighland = buildOrganicEyezmazeTerrace({
      topR: 1.0,
      botR: 1.11,
      cliffH: hl.cliffH,
      grassH: hl.grassH,
      segments: 24,
      wobble: 0.02,
      seed: 5.1,
      cliffHex: cliffDarkHex,
      grassHex: grassBrightHex,
      scaleX: hl.rx,
      scaleZ: hl.rz,
      radiusFn: twinHighlandRadius,
    });
    unifiedHighland.position.set(hl.cx, hlBaseY, hl.cz);
    group.add(unifiedHighland);

    // Bold arched vermilion-wood garden bridge spanning the front cliff notch cleanly!
    const brWood = new THREE.MeshToonMaterial({ color: 0xc95238, gradientMap: getEyezmazeToonGradient() });
    const brDeck = new THREE.MeshToonMaterial({ color: 0xdfb27c, gradientMap: getEyezmazeToonGradient() });
    const archSpan = new THREE.Group();
    for (let i = -3; i <= 3; i++) {
      const t = i / 3;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.34), brDeck);
      plank.position.set(i * 0.15, 0.96 + (1 - t * t) * 0.14, 0);
      archSpan.add(plank);
    }
    [-0.17, 0.17].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.035, 8, 16, Math.PI * 0.62), brWood);
      rail.rotation.z = Math.PI * 0.19;
      rail.position.set(0, 0.64, rz);
      archSpan.add(rail);
    });
    archSpan.position.set(hl.cx - 0.02, 0, hl.cz + hl.rz * 0.78);
    group.add(archSpan);
  } else if (bp.highlandStyle === "cloud-stepped") {
    // FLOATING-CLOUD: Crisp White-Marble Octagonal Sky Temple Terrace + Big Glowing Sky-Crystals & Cloud Balconies!
    const marbleMat = new THREE.MeshToonMaterial({ color: 0xf1f5f9, gradientMap: getEyezmazeToonGradient() });
    const marbleTrimMat = new THREE.MeshToonMaterial({ color: 0xdbeafe, gradientMap: getEyezmazeToonGradient() });
    const skyGrassMat = new THREE.MeshToonMaterial({ color: grassBrightHex, gradientMap: getEyezmazeToonGradient() });
    const octBase = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.12, hl.cliffH, 8), marbleMat);
    octBase.scale.set(hl.rx, 1, hl.rz);
    octBase.position.set(hl.cx, 0.45 + hl.cliffH / 2 - 0.08, hl.cz);
    addCliffCreaseLines(octBase, 14);
    const octCornice = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.04, 0.09, 8), marbleTrimMat);
    octCornice.scale.set(hl.rx, 1, hl.rz);
    octCornice.position.set(hl.cx, hl.topY - 0.12, hl.cz);
    const octGrass = new THREE.Mesh(new THREE.CylinderGeometry(1.01, 1.03, 0.10, 8), skyGrassMat);
    octGrass.scale.set(hl.rx, 1, hl.rz);
    octGrass.position.set(hl.cx, hl.topY - 0.05, hl.cz);
    group.add(octBase, octCornice, octGrass);

    // 4 Glowing sky-blue crystals & cloud balconies cleanly centered along the front south temple wall (100% clear of railway & portals!)
    const cMat = new THREE.MeshToonMaterial({ color: 0x38bdf8, gradientMap: getEyezmazeToonGradient() });
    const puffMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getEyezmazeToonGradient() });
    for (let i = 0; i < 4; i++) {
      const a = 0.92 + (i / 3) * (Math.PI - 1.84);
      const px = hl.cx + Math.cos(a) * (hl.rx * 0.94);
      const pz = hl.cz + Math.sin(a) * (hl.rz * 0.94);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), cMat);
      crystal.scale.set(0.75, 1.5, 0.75);
      crystal.position.set(px, 0.68, pz);
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), puffMat);
      cloud.scale.set(1.22, 0.50, 1.0);
      cloud.position.set(px, 0.49, pz + 0.06);
      group.add(crystal, cloud);
    }
  } else if (bp.highlandStyle === "mesa-stepped") {
    // CANYON-TERRACE: TRUE SHARP-CORNERED 3-TIER RECTANGULAR GRAND CANYON RED-ROCK MESA! (Zero round cylinder!)
    const terraMat = new THREE.MeshToonMaterial({ color: 0xb8522e, gradientMap: getEyezmazeToonGradient() });
    const orangeMat = new THREE.MeshToonMaterial({ color: 0xd97542, gradientMap: getEyezmazeToonGradient() });
    const ochreMat = new THREE.MeshToonMaterial({ color: 0xeb9f56, gradientMap: getEyezmazeToonGradient() });
    const mesaTopMat = new THREE.MeshToonMaterial({ color: grassBrightHex, gradientMap: getEyezmazeToonGradient() });
    const w = hl.rx * 1.82;
    const d = hl.rz * 1.62;

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 0.22, d * 1.08), terraMat);
    step1.position.set(hl.cx, 0.56, hl.cz);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.99, 0.18, d * 1.01), ochreMat);
    step2.position.set(hl.cx, 0.74, hl.cz);
    const step3 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.14, d * 0.95), orangeMat);
    step3.position.set(hl.cx, 0.87, hl.cz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.07, d * 0.97), mesaTopMat);
    cap.position.set(hl.cx, hl.topY - 0.035, hl.cz);
    [step1, step2, step3].forEach((m) => addCliffCreaseLines(m, 20));
    group.add(step1, step2, step3, cap);

    // Bold rustic wooden mine ladder & timber chute leaning against the flat rectangular canyon wall!
    const ladMat = new THREE.MeshToonMaterial({ color: 0x7c4418, gradientMap: getEyezmazeToonGradient() });
    const ladder = new THREE.Group();
    [-0.14, 0.14].forEach((lx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.62, 0.045), ladMat);
      rail.position.set(lx, 0.30, 0);
      ladder.add(rail);
    });
    for (let r = 0; r < 5; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.035), ladMat);
      rung.position.set(0, 0.09 + r * 0.11, 0);
      ladder.add(rung);
    }
    ladder.position.set(hl.cx + 0.15, 0.45, hl.cz + d * 0.54);
    ladder.rotation.x = -0.22;
    group.add(ladder);
  } else if (bp.highlandStyle === "coral-terrace") {
    // ATOLL-RING: Wavy Tropical Terrace + WIDE Bright Turquoise Cliffside Waterfall & Foam Plunge Pool + Coral Sand Berm!
    mountLobe(hl, 18, 0.072, false);
    const sandBerm = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.20, 0.18, 18),
      new THREE.MeshToonMaterial({ color: 0xfbe3a4, gradientMap: getEyezmazeToonGradient() })
    );
    sandBerm.scale.set(hl.rx, 1, hl.rz);
    sandBerm.position.set(hl.cx, 0.50, hl.cz);
    group.add(sandBerm);

    // Sparkling cascading turquoise waterfall pouring down the front cliff into a bright white foam plunge pool!
    const wfMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    wfMat.userData = { outlineParameters: { visible: false } };
    const foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    foamMat.userData = { outlineParameters: { visible: false } };
    const wfX = hl.cx - 0.18;
    const wfZ = hl.cz + hl.rz * 1.02;
    const fall = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.12), wfMat);
    fall.position.set(wfX, 0.72, wfZ);
    const streak = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), foamMat);
    streak.position.set(wfX - 0.08, 0.72, wfZ + 0.01);
    const plunge = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.06, 14), wfMat);
    plunge.position.set(wfX, 0.47, wfZ + 0.12);
    const splashL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), foamMat);
    splashL.position.set(wfX - 0.16, 0.50, wfZ + 0.08);
    const splashR = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), foamMat);
    splashR.position.set(wfX + 0.17, 0.49, wfZ + 0.10);
    group.add(fall, streak, plunge, splashL, splashR);

    const flowerHexes = [0xfb7185, 0xfbbf24, 0xf472b6, 0x34d399];
    for (let i = 0; i < 6; i++) {
      const a = 0.42 + (i / 5) * (Math.PI - 0.84);
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 8, 8),
        new THREE.MeshToonMaterial({ color: flowerHexes[i % flowerHexes.length], gradientMap: getEyezmazeToonGradient() })
      );
      bush.scale.set(1.2, 0.75, 1.0);
      bush.position.set(hl.cx + Math.cos(a) * (hl.rx * 1.01), 0.92, hl.cz + Math.sin(a) * (hl.rz * 1.01));
      group.add(bush);
    }
  } else if (bp.highlandStyle === "basalt-fort") {
    // VOLCANIC-HOTSPRING: Bold Chunky Hexagonal Dark-Basalt Bastion + 2 Terraced Steaming Onsen Tubs Built Into the Cliff!
    mountLobe(hl, 8, 0.015, false);
    // 4 Chunky Hexagonal Dark-Basalt Bastion Columns cleanly along the front south face (100% clear of railway & portals!)
    const colGeo = new THREE.CylinderGeometry(0.26, 0.30, 0.58, 6);
    for (let i = 0; i < 4; i++) {
      const a = 0.96 + (i / 3) * (Math.PI - 2.16);
      const hSc = 0.78 + (i % 2) * 0.14;
      const col = new THREE.Mesh(colGeo, i % 2 === 0 ? cliffDarkMat : cliffMat);
      col.scale.set(1, hSc, 1);
      col.position.set(hl.cx + Math.cos(a) * (hl.rx * 0.94), 0.45 + 0.26 * hSc, hl.cz + Math.sin(a) * (hl.rz * 0.94));
      group.add(col);
    }
    // 2 Terraced Steaming Emerald Onsen Pools nestled into the front basalt cliff wall!
    const poolMat = new THREE.MeshBasicMaterial({ color: 0x2dd4bf });
    poolMat.userData = { outlineParameters: { visible: false } };
    const stmMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
    stmMat.userData = { outlineParameters: { visible: false } };
    [
      { x: hl.cx - 0.42, y: 0.68, z: hl.cz + hl.rz * 1.04 },
      { x: hl.cx + 0.48, y: 0.62, z: hl.cz + hl.rz * 1.03 },
    ].forEach(({ x, y, z }) => {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.24, 6), cliffDarkMat);
      rim.position.set(x, y - 0.10, z);
      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), poolMat);
      water.position.set(x, y + 0.02, z);
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), stmMat);
      st.position.set(x, y + 0.22, z);
      group.add(rim, water, st);
    });
  } else if (bp.highlandStyle === "ice-shelf") {
    // WINTER-GLACIER: Sharp Angular Diamond-Faceted Crystal Ice-Block Slabs + BIG Sparkling Blue Icicles!
    const iceWallMat = new THREE.MeshToonMaterial({ color: 0x38bdf8, gradientMap: getEyezmazeToonGradient() });
    const iceLightMat = new THREE.MeshToonMaterial({ color: 0x7dd3fc, gradientMap: getEyezmazeToonGradient() });
    const snowCapMat = new THREE.MeshToonMaterial({ color: 0xf4fbff, gradientMap: getEyezmazeToonGradient() });

    const slab1 = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.12, hl.cliffH, 6), iceWallMat);
    slab1.scale.set(hl.rx * 1.02, 1, hl.rz * 1.02);
    slab1.position.set(hl.cx, 0.45 + hl.cliffH / 2 - 0.08, hl.cz);
    addCliffCreaseLines(slab1, 14);
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.08, 0.14, 6), snowCapMat);
    cap1.scale.set(hl.rx * 1.02, 1, hl.rz * 1.02);
    cap1.position.set(hl.cx, hl.topY - 0.07, hl.cz);
    // Stepped angular crystal buttress slab tucked cleanly inside the SW rim (zero railway/portal clipping!)
    const slab2 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 0.38, 5), iceLightMat);
    slab2.position.set(hl.cx - 0.95, 0.62, hl.cz + 0.52);
    const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(0.59, 0.61, 0.10, 5), snowCapMat);
    cap2.position.set(hl.cx - 0.95, 0.84, hl.cz + 0.52);
    group.add(slab1, cap1, slab2, cap2);

    // Bold, unmistakable hanging cyan icicles all along the front snow cornice!
    for (let i = 0; i < 11; i++) {
      const a = 0.22 + (i / 10) * (Math.PI - 0.44);
      const len = 0.30 + (i % 3) * 0.09;
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.085, len, 5), iceLightMat);
      ic.rotation.x = Math.PI;
      ic.position.set(
        hl.cx + Math.cos(a) * (hl.rx * 1.04),
        0.86 - len * 0.48,
        hl.cz + Math.sin(a) * (hl.rz * 1.04)
      );
      group.add(ic);
    }
  } else if (bp.highlandStyle === "dune-plateau") {
    // DESERT-OASIS: TRUE STEPPED RECTANGULAR SANDSTONE KASBAH ZIGGURAT + 3 DARK CARVED ARCHWAYS + CHUNKY BATTLEMENTS!
    const sandWallMat = new THREE.MeshToonMaterial({ color: 0xc97f40, gradientMap: getEyezmazeToonGradient() });
    const sandTrimMat = new THREE.MeshToonMaterial({ color: 0xe8b263, gradientMap: getEyezmazeToonGradient() });
    const sandTopMat = new THREE.MeshToonMaterial({ color: 0xf4d282, gradientMap: getEyezmazeToonGradient() });
    const darkArchMat = new THREE.MeshBasicMaterial({ color: 0x3b2110 });
    darkArchMat.userData = { outlineParameters: { visible: false } };

    const w = hl.rx * 1.82;
    const d = hl.rz * 1.62;
    const baseBox = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 0.26, d * 1.06), sandWallMat);
    baseBox.position.set(hl.cx, 0.58, hl.cz);
    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.26, d * 0.98), sandTrimMat);
    upperBox.position.set(hl.cx, 0.80, hl.cz);
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.0, 0.06, d * 1.0), sandTopMat);
    topCap.position.set(hl.cx, hl.topY - 0.03, hl.cz);
    addCliffCreaseLines(baseBox, 20);
    addCliffCreaseLines(upperBox, 20);
    group.add(baseBox, upperBox, topCap);

    // 3 Dark Recessed Petra-Style Carved Sandstone Archways along the front ziggurat face!
    [-1.1, 0.0, 1.1].forEach((ox) => {
      const archDoor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.06), darkArchMat);
      archDoor.position.set(hl.cx + ox, 0.64, hl.cz + d * 0.52);
      const archTop = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12, 0, Math.PI), darkArchMat);
      archTop.position.set(hl.cx + ox, 0.81, hl.cz + d * 0.555);
      group.add(archDoor, archTop);
    });

    // Bold chunky crenellated desert mud-brick battlements along the front parapet edge!
    for (let i = -4; i <= 4; i++) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.14), sandTopMat);
      merlon.position.set(hl.cx + i * 0.52, hl.topY + 0.06, hl.cz + d * 0.48);
      group.add(merlon);
    }
  } else {
    // CLASSIC ("crescent-c"): Authentic Wavy Organic C-Terrace + WIDE 5-Step Pale-Stone Hillside Staircase!
    mountLobe(hl, 16, 0.072, false);
    const stairStone = new THREE.MeshToonMaterial({ color: 0xe8ddc6, gradientMap: getEyezmazeToonGradient() });
    const stairCurb = new THREE.MeshToonMaterial({ color: 0xb57445, gradientMap: getEyezmazeToonGradient() });
    const stairs = new THREE.Group();
    for (let s = 0; s < 5; s++) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.11, 0.18), stairStone);
      tread.position.set(0, 0.06 + s * 0.10, (4 - s) * 0.10);
      stairs.add(tread);
    }
    [-0.36, 0.36].forEach((px) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.54), stairCurb);
      curb.position.set(px, 0.22, 0.20);
      curb.rotation.x = 0.52;
      stairs.add(curb);
    });
    stairs.position.set(hl.cx - 0.16, 0.45, hl.cz + hl.rz * 0.94);
    group.add(stairs);
  }

  bp.stepLedges.forEach((ledge) => mountLobe(ledge, 12, 0.048, true));

  // Mount EYEZMAZE signature surface details (beige ring road, highland canopy, crater pond, wildflowers & fence!)
  group.add(buildEyezmazeSignatureDetails(archetype));

  applyEyezmazeToonStyle(group, 0.0034);
  return { group, foamRing1, foamRing2, oceanColor: meta.oceanColor };
}

/**
 * =========================================================================
 * 8 COMPLETELY UNIQUE 3D MOUNTAIN SCULPTURES (One Signature Peak per Island!)
 * =========================================================================
 */
export function buildArchetypeMountain3D(
  archetype: IslandArchetype,
  hasSecondary = true
): THREE.Group {
  const bp = getIslandBlueprint(archetype);
  const shape = bp.mountainShape;
  const g = new THREE.Group();
  const baseR = bp.mountain.baseRadius;
  const h = bp.mountain.height;

  // Shared helper: flared concave ridged EYEZMAZE mountain mesh (azimuth-colored, zero checkerboard!)
  const makeFlaredCone = (
    rBot: number,
    rTop: number,
    height: number,
    hexBase: number,
    seed: number,
    flare = 1.45
  ) => {
    const radialSegs = 14;
    const heightSegs = 6;
    const profile: THREE.Vector2[] = [];
    for (let i = 0; i <= heightSegs; i++) {
      const t = i / heightSegs;
      const rr = rTop + (rBot - rTop) * Math.pow(1 - t, flare);
      profile.push(new THREE.Vector2(Math.max(0.015, rr), t * height));
    }
    // Always close the summit cap cleanly to r=0 so NO mountain peak ever has a hollow open top!
    profile.push(new THREE.Vector2(0.001, height));
    const geo = new THREE.LatheGeometry(profile, radialSegs);
    const nonIdx = geo.toNonIndexed();
    const pos = nonIdx.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cMid = new THREE.Color(hexBase);
    const cLight = cMid.clone().offsetHSL(0.01, 0.02, 0.09);
    const cDark = cMid.clone().offsetHSL(-0.01, 0.03, -0.09);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const r0 = Math.hypot(vx, vz);
      const ang = Math.atan2(vz, vx);
      if (r0 > 0.03 && vy < height * 0.94) {
        const ridge = 1 + 0.08 * Math.sin(ang * 5 + seed) + 0.045 * Math.cos(ang * 7 - seed);
        pos.setX(i, vx * ridge);
        pos.setZ(i, vz * ridge);
      }
      const sector = Math.floor((((ang + Math.PI) / (Math.PI * 2)) * radialSegs + 0.5) % radialSegs);
      const c = sector % 3 === 0 ? cLight : sector % 3 === 1 ? cMid : cDark;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    nonIdx.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    nonIdx.computeVertexNormals();
    const m = new THREE.Mesh(
      nonIdx,
      new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: getEyezmazeToonGradient() })
    );
    m.castShadow = true;
    m.receiveShadow = true;
    addCliffCreaseLines(m, 24);
    return m;
  };

  const snowMat = new THREE.MeshToonMaterial({ color: 0xf8fbff, gradientMap: getEyezmazeToonGradient() });

  if (shape === "volcano-crater") {
    // 1. CLASSIC GROW ISLAND: Flat-top Volcano Cone + Sunken Crater Rim (matches uploaded reference!)
    const cone = makeFlaredCone(baseR, baseR * 0.34, h, 0xb26d3c, 0.7, 1.38);
    const craterRim = new THREE.Mesh(
      new THREE.TorusGeometry(baseR * 0.31, 0.07, 8, 16),
      new THREE.MeshToonMaterial({ color: 0x9b5a2e, gradientMap: getEyezmazeToonGradient() })
    );
    craterRim.rotation.x = Math.PI / 2;
    craterRim.position.y = h - 0.02;
    const craterHole = new THREE.Mesh(
      new THREE.CircleGeometry(baseR * 0.27, 16),
      new THREE.MeshBasicMaterial({ color: 0x452212 })
    );
    craterHole.rotation.x = -Math.PI / 2;
    craterHole.position.y = h + 0.008;
    craterHole.material.userData = { outlineParameters: { visible: false } };
    g.add(cone, craterRim, craterHole);
  } else if (shape === "red-butte") {
    // 2. CANYON-TERRACE: Flat-Topped Stepped Grand Canyon Red-Rock Butte!
    const t1 = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.84, baseR * 1.02, h * 0.42, 9),
      new THREE.MeshToonMaterial({ color: 0xc25b34, gradientMap: getEyezmazeToonGradient() })
    );
    t1.position.y = h * 0.21;
    addCliffCreaseLines(t1, 20);
    const t2 = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.64, baseR * 0.76, h * 0.34, 9),
      new THREE.MeshToonMaterial({ color: 0xd97a46, gradientMap: getEyezmazeToonGradient() })
    );
    t2.position.y = h * 0.56;
    addCliffCreaseLines(t2, 20);
    const t3 = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.48, baseR * 0.56, h * 0.28, 9),
      new THREE.MeshToonMaterial({ color: 0xe69f5c, gradientMap: getEyezmazeToonGradient() })
    );
    t3.position.y = h * 0.85;
    addCliffCreaseLines(t3, 20);
    const capGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.50, baseR * 0.50, 0.07, 9),
      new THREE.MeshToonMaterial({ color: 0xb6d63c, gradientMap: getEyezmazeToonGradient() })
    );
    capGrass.position.y = h + 0.01;
    g.add(t1, t2, t3, capGrass);
  } else if (shape === "sky-crystal") {
    // 3. FLOATING-CLOUD: Solid Sculpted Stone Peak + White-Marble Crystal Pedestal + Side Crystal Prongs + Gleaming Sky-Crystal Spire!
    const pedH = h * 0.46;
    const baseRock = makeFlaredCone(baseR * 0.90, baseR * 0.44, pedH, 0xa8927a, 3.2, 1.3);

    const marbleMat = new THREE.MeshToonMaterial({ color: 0xf1f5f9, gradientMap: getEyezmazeToonGradient() });
    const crystalMat = new THREE.MeshToonMaterial({ color: 0x38bdf8, gradientMap: getEyezmazeToonGradient() });
    const crystalLightMat = new THREE.MeshToonMaterial({ color: 0x7dd3fc, gradientMap: getEyezmazeToonGradient() });

    // Solid white-marble altar cap sealing the summit + glowing cyan energy socket!
    const altarCap = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.48, baseR * 0.44, 0.14, 10), marbleMat);
    altarCap.position.y = pedH + 0.05;
    const glowSocket = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.30, baseR * 0.34, 0.06, 12),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
    );
    (glowSocket.material as THREE.Material).userData = { outlineParameters: { visible: false } };
    glowSocket.position.y = pedH + 0.13;

    // 4 sculpted smaller side-crystal prongs cradling the main spire
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const prong = new THREE.Mesh(new THREE.OctahedronGeometry(baseR * 0.18, 0), crystalLightMat);
      prong.scale.set(0.65, 1.55, 0.65);
      prong.position.set(Math.cos(a) * baseR * 0.31, pedH + 0.24, Math.sin(a) * baseR * 0.31);
      prong.rotation.z = -Math.cos(a) * 0.34;
      prong.rotation.x = Math.sin(a) * 0.34;
      g.add(prong);
    }

    // Tall gleaming faceted main Sky-Crystal Spire seated cleanly into the glowing socket!
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(baseR * 0.40, 0), crystalMat);
    crystal.scale.set(0.84, 1.72, 0.84);
    crystal.position.y = pedH + 0.62;

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(baseR * 0.48, 0.048, 8, 18),
      new THREE.MeshToonMaterial({ color: 0xe0f2fe, gradientMap: getEyezmazeToonGradient() })
    );
    halo.rotation.x = Math.PI / 2 + 0.22;
    halo.position.y = pedH + 0.56;
    g.add(baseRock, altarCap, glowSocket, crystal, halo);
  } else if (shape === "tropical-piton") {
    // 4. ATOLL-RING: Rounded Velvet-Emerald Twin Volcanic Pitons (Bora Bora!)
    const dome1 = new THREE.Mesh(
      new THREE.SphereGeometry(baseR * 0.86, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshToonMaterial({ color: 0x2ea84e, gradientMap: getEyezmazeToonGradient() })
    );
    dome1.scale.set(1.0, (h / (baseR * 0.86)) * 0.98, 0.92);
    dome1.castShadow = true;
    g.add(dome1);
    if (hasSecondary && bp.mountain.secondaryOffset) {
      const dome2 = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshToonMaterial({ color: 0x44bd5a, gradientMap: getEyezmazeToonGradient() })
      );
      dome2.scale.set(1.0, 1.95, 0.92);
      dome2.position.set(bp.mountain.secondaryOffset[0], 0, bp.mountain.secondaryOffset[1]);
      g.add(dome2);
    }
  } else if (shape === "caldera-lava") {
    // 5. VOLCANIC-HOTSPRING: Charcoal Basalt Caldera with Warm Glowing Magma Pool & Puff Rings!
    const caldera = makeFlaredCone(baseR, baseR * 0.36, h, 0x4b4658, 5.1, 1.35);
    const lavaPool = new THREE.Mesh(
      new THREE.CircleGeometry(baseR * 0.30, 16),
      new THREE.MeshBasicMaterial({ color: 0xff6b2b })
    );
    lavaPool.rotation.x = -Math.PI / 2;
    lavaPool.position.y = h + 0.008;
    lavaPool.material.userData = { outlineParameters: { visible: false } };
    const puffMat = new THREE.MeshBasicMaterial({ color: 0xfff1e6, transparent: true, opacity: 0.72 });
    puffMat.userData = { outlineParameters: { visible: false } };
    const puff1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), puffMat);
    puff1.rotation.x = Math.PI / 2;
    puff1.position.y = h + 0.24;
    const puff2 = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.05, 8, 16), puffMat);
    puff2.rotation.x = Math.PI / 2;
    puff2.position.set(0.08, h + 0.52, -0.05);
    g.add(caldera, lavaPool, puff1, puff2);
  } else if (shape === "glacier-spire") {
    // 6. WINTER-GLACIER: Sharp Faceted Crystal-Blue & Snow-White Iceberg Spire!
    const iceMain = new THREE.Mesh(
      new THREE.ConeGeometry(baseR * 0.92, h, 6),
      new THREE.MeshToonMaterial({ color: 0x7dd3fc, gradientMap: getEyezmazeToonGradient() })
    );
    iceMain.position.y = h / 2;
    addCliffCreaseLines(iceMain, 18);
    const snowCrown = new THREE.Mesh(new THREE.ConeGeometry(baseR * 0.44, h * 0.44, 6), snowMat);
    snowCrown.position.y = h * 0.78 + 0.02;
    g.add(iceMain, snowCrown);
    if (hasSecondary && bp.mountain.secondaryOffset) {
      const iceSub = new THREE.Mesh(
        new THREE.ConeGeometry(0.58, 1.32, 5),
        new THREE.MeshToonMaterial({ color: 0xbae6fd, gradientMap: getEyezmazeToonGradient() })
      );
      iceSub.position.set(bp.mountain.secondaryOffset[0], 0.66, bp.mountain.secondaryOffset[1]);
      addCliffCreaseLines(iceSub, 18);
      g.add(iceSub);
    }
  } else if (shape === "sandstone-spire") {
    // 7. DESERT-OASIS: Sculpted Golden Sandstone Ridge & Twin Spire!
    const spire = makeFlaredCone(baseR * 0.94, 0.14, h, 0xd48e48, 8.3, 1.35);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(baseR * 0.56, baseR * 0.66, 0.16, 12),
      new THREE.MeshToonMaterial({ color: 0xf4cf8b, gradientMap: getEyezmazeToonGradient() })
    );
    band.position.y = h * 0.44;
    g.add(spire, band);
    if (hasSecondary && bp.mountain.secondaryOffset) {
      const sub = makeFlaredCone(0.60, 0.12, 1.34, 0xe0a15a, 4.1, 1.32);
      sub.position.set(bp.mountain.secondaryOffset[0], 0, bp.mountain.secondaryOffset[1]);
      g.add(sub);
    }
  } else {
    // 8. TWIN-ALPINE (Twin-Crescent): Classic Dual Sharp Alpine Snow Peaks!
    const peak1 = makeFlaredCone(baseR, 0.06, h, 0xaa6c3e, 0.7, 1.5);
    const snow1 = new THREE.Mesh(new THREE.ConeGeometry(baseR * 0.36, h * 0.34, 10), snowMat);
    snow1.position.y = h * 0.83;
    g.add(peak1, snow1);
    if (hasSecondary && bp.mountain.secondaryOffset) {
      const peak2 = makeFlaredCone(0.62, 0.05, 1.32, 0xb57544, 2.4, 1.48);
      peak2.position.set(bp.mountain.secondaryOffset[0], 0, bp.mountain.secondaryOffset[1]);
      const snow2 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 10), snowMat);
      snow2.position.set(bp.mountain.secondaryOffset[0], 1.10, bp.mountain.secondaryOffset[1]);
      g.add(peak2, snow2);
    }
  }

  applyEyezmazeToonStyle(g, 0.0032);
  return g;
}

/**
 * =========================================================================
 * CHARMING EYEZMAZE OFF-ISLAND WORLD SURROUNDINGS!
 * - Sky World (`floating-cloud`): Pure 3D Sea of Clouds + Floating Sky-Rocks + Hot-Air Balloon + Paper Plane!
 * - Desert World (`desert-oasis`): Boundless Rolling Golden Sand-Dune Sea + Saguaro Cacti + Distant Pyramids!
 * - Polar World (`winter-glacier`): Floating Hexagonal Ice-Floes + Tiny Waddling Penguins + Distant Icebergs!
 * - Ocean/Tropical/Volcanic: Cute Whale Spout, Harbor Buoy, Yellow Tugboat, Red Sea-Stacks, Dolphins, Sea-Torii!
 * =========================================================================
 */
export function buildWorldSurroundings3D(archetype: IslandArchetype): {
  group: THREE.Group;
  bobbers: THREE.Object3D[];
  orbiters: THREE.Object3D[];
  desertMat: THREE.ShaderMaterial | null;
} {
  const bp = getIslandBlueprint(archetype);
  const group = new THREE.Group();
  const bobbers: THREE.Object3D[] = [];
  const orbiters: THREE.Object3D[] = [];
  let desertMat: THREE.ShaderMaterial | null = null;

  if (bp.surroundings === "sky") {
    // ---- PURE SKY WORLD: Layered Fluffy 3D EYEZMAZE Sea of Clouds Below (NO OCEAN!) ----
    const cloudTopMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getEyezmazeToonGradient() });
    const cloudUnderMat = new THREE.MeshToonMaterial({ color: 0xdbeafe, gradientMap: getEyezmazeToonGradient() });
    for (let i = 0; i < 28; i++) {
      const ring = i < 12 ? 0 : 1;
      const a = (i / (ring === 0 ? 12 : 16)) * Math.PI * 2 + ring * 0.25;
      const rad = ring === 0 ? 7.2 + (i % 3) * 1.4 : 13.5 + (i % 4) * 2.4;
      const cl = new THREE.Group();
      const mainR = ring === 0 ? 1.55 + (i % 3) * 0.25 : 2.35 + (i % 3) * 0.4;
      const p1 = new THREE.Mesh(new THREE.SphereGeometry(mainR, 14, 10), cloudTopMat);
      p1.scale.set(1.35, 0.56, 1.15);
      const p2 = new THREE.Mesh(new THREE.SphereGeometry(mainR * 0.72, 12, 8), cloudUnderMat);
      p2.scale.set(1.25, 0.52, 1.05);
      p2.position.set(mainR * 0.85, -0.18, 0.35);
      const p3 = new THREE.Mesh(new THREE.SphereGeometry(mainR * 0.68, 12, 8), cloudTopMat);
      p3.scale.set(1.2, 0.55, 1.0);
      p3.position.set(-mainR * 0.82, -0.06, -0.25);
      cl.add(p1, p2, p3);
      cl.position.set(Math.cos(a) * rad, ring === 0 ? -2.35 - (i % 3) * 0.35 : -3.45 - (i % 3) * 0.45, Math.sin(a) * rad);
      cl.userData.baseY = cl.position.y;
      cl.userData.phase = i * 0.7;
      group.add(cl);
      bobbers.push(cl);
    }

    // 4 Floating Companion Mini Sky-Islets with tiny trees!
    const rockMat = new THREE.MeshToonMaterial({ color: 0xb89f86, gradientMap: getEyezmazeToonGradient() });
    const grassMat = new THREE.MeshToonMaterial({ color: 0x7ee078, gradientMap: getEyezmazeToonGradient() });
    [
      [-6.2, 0.75, -2.4, 0.78],
      [-5.6, 0.22, 3.2, 0.64],
      [6.4, 0.95, -2.8, 0.72],
      [5.4, -0.15, 3.6, 0.58],
    ].forEach(([ix, iy, iz, ir], idx) => {
      const sat = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(ir, ir * 1.65, 8), rockMat);
      cone.rotation.x = Math.PI;
      cone.position.y = -ir * 0.75;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(ir * 0.98, ir * 1.04, 0.16, 12), grassMat);
      cap.position.y = 0.06;
      const tinyTree = new THREE.Mesh(
        new THREE.ConeGeometry(ir * 0.42, ir * 0.95, 8),
        new THREE.MeshToonMaterial({ color: 0x16a34a, gradientMap: getEyezmazeToonGradient() })
      );
      tinyTree.position.set(0.05, 0.52, 0);
      sat.add(cone, cap, tinyTree);
      sat.position.set(ix, iy, iz);
      sat.userData.baseY = iy;
      sat.userData.phase = idx * 1.4;
      group.add(sat);
      bobbers.push(sat);
    });

    // Drifting Cute Striped Hot-Air Balloon circling the sky-island!
    const hab = new THREE.Group();
    const env = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 14, 12),
      new THREE.MeshToonMaterial({ color: 0xfb7185, gradientMap: getEyezmazeToonGradient() })
    );
    env.scale.set(0.92, 1.15, 0.92);
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.44, 0.06, 8, 14),
      new THREE.MeshToonMaterial({ color: 0xfef08a, gradientMap: getEyezmazeToonGradient() })
    );
    stripe.rotation.x = Math.PI / 2;
    const basket = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.18, 0.22),
      new THREE.MeshToonMaterial({ color: 0x92400e, gradientMap: getEyezmazeToonGradient() })
    );
    basket.position.y = -0.72;
    hab.add(env, stripe, basket);
    hab.userData.orbitRadius = 6.8;
    hab.userData.orbitY = 2.6;
    hab.userData.orbitSpeed = 0.14;
    hab.userData.orbitPhase = 0.6;
    group.add(hab);
    orbiters.push(hab);

    // Gliding White Paper Airplane orbiting the sky!
    const plane = new THREE.Group();
    const wing = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.68, 3),
      new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getEyezmazeToonGradient() })
    );
    wing.rotation.x = Math.PI / 2;
    wing.scale.set(1.1, 1, 0.22);
    plane.add(wing);
    plane.userData.orbitRadius = 5.8;
    plane.userData.orbitY = 1.9;
    plane.userData.orbitSpeed = 0.36;
    plane.userData.orbitPhase = 2.8;
    group.add(plane);
    orbiters.push(plane);
  } else if (bp.surroundings === "desert") {
    // ---- PURE DESERT WORLD: Boundless Rolling Golden Sand-Dune Sea (NO OCEAN!) ----
    const duneGeo = new THREE.PlaneGeometry(115, 115, 96, 96);
    duneGeo.rotateX(-Math.PI / 2);
    desertMat = createDesertDuneSeaMaterial();
    const duneFloor = new THREE.Mesh(duneGeo, desertMat);
    duneFloor.position.y = -0.24;
    group.add(duneFloor);

    // Cute Cel-Shaded Saguaro Cacti dotted on the surrounding desert dunes!
    const cactusMat = new THREE.MeshToonMaterial({ color: 0x3b9c4e, gradientMap: getEyezmazeToonGradient() });
    [
      [-5.6, -0.2, 2.2, 1.0],
      [-6.4, -0.15, -2.5, 0.85],
      [6.2, -0.18, 2.4, 0.92],
      [5.8, -0.2, -2.1, 1.1],
      [-2.2, -0.2, 6.2, 0.82],
    ].forEach(([cx, cy, cz, sc]) => {
      const cac = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.62, 6, 10), cactusMat);
      trunk.position.y = 0.42;
      const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.26, 5, 8), cactusMat);
      armL.position.set(-0.22, 0.52, 0);
      armL.rotation.z = 0.42;
      const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 5, 8), cactusMat);
      armR.position.set(0.20, 0.44, 0);
      armR.rotation.z = -0.42;
      cac.add(trunk, armL, armR);
      cac.position.set(cx, cy, cz);
      cac.scale.setScalar(sc);
      group.add(cac);
    });

    // Distant Stylized Mini Golden Pyramids framing the desert horizon!
    const pyrMat = new THREE.MeshToonMaterial({ color: 0xe2b154, gradientMap: getEyezmazeToonGradient() });
    [
      [-9.5, -0.25, -7.8, 1.55],
      [-7.2, -0.25, -9.2, 1.05],
      [9.8, -0.25, -6.6, 1.35],
    ].forEach(([px, py, pz, ps]) => {
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(ps, ps * 1.12, 4), pyrMat);
      pyr.position.set(px, py + ps * 0.52, pz);
      pyr.rotation.y = Math.PI / 4;
      group.add(pyr);
    });
  } else if (bp.surroundings === "polar") {
    // ---- POLAR GLACIER SEA: Bobbing Hexagonal Ice-Floes + Adorable Tiny Penguins + Distant Icebergs! ----
    const iceTopMat = new THREE.MeshToonMaterial({ color: 0xf0f9ff, gradientMap: getEyezmazeToonGradient() });
    const iceSideMat = new THREE.MeshToonMaterial({ color: 0x7dd3fc, gradientMap: getEyezmazeToonGradient() });
    const darkMat = new THREE.MeshToonMaterial({ color: 0x1e293b, gradientMap: getEyezmazeToonGradient() });
    const beakMat = new THREE.MeshToonMaterial({ color: 0xfb923c, gradientMap: getEyezmazeToonGradient() });

    [
      [-5.8, -1.8, 0.88, true],
      [5.9, 1.4, 0.92, true],
      [5.5, -2.4, 0.72, false],
      [-5.2, 3.8, 0.76, false],
      [2.6, 5.9, 0.68, false],
      [-3.1, -5.4, 0.82, false],
    ].forEach(([fx, fz, fr, hasPenguin], idx) => {
      const floe = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(Number(fr), Number(fr) * 1.06, 0.16, 6), iceSideMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(Number(fr) * 0.98, Number(fr) * 0.98, 0.06, 6), iceTopMat);
      cap.position.y = 0.09;
      floe.add(base, cap);
      if (hasPenguin) {
        const peng = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.16, 6, 10), darkMat);
        body.position.y = 0.22;
        const belly = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), iceTopMat);
        belly.scale.set(0.85, 1.15, 0.6);
        belly.position.set(0, 0.21, 0.09);
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 6), beakMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 0.31, 0.15);
        peng.add(body, belly, beak);
        peng.position.set(0, 0.10, 0);
        peng.rotation.y = idx === 0 ? 0.6 : -0.7;
        floe.add(peng);
      }
      floe.position.set(Number(fx), -0.18, Number(fz));
      floe.userData.baseY = -0.18;
      floe.userData.phase = idx * 1.1;
      group.add(floe);
      bobbers.push(floe);
    });

    // Distant Cartoon Icebergs framing the polar horizon!
    [
      [-9.4, -7.2, 1.6],
      [9.6, -6.8, 1.85],
    ].forEach(([ix, iz, sc]) => {
      const berg = new THREE.Mesh(new THREE.ConeGeometry(sc, sc * 1.4, 5), iceSideMat);
      berg.position.set(ix, sc * 0.45 - 0.25, iz);
      group.add(berg);
    });
  } else if (bp.surroundings === "lake") {
    // ---- TRANQUIL EMERALD LAKE-HEART ISLAND (湖心岛): Wider Natural Lakeside Vignettes + Lily Pads, Frog, Oar Boat & Ducklings! ----
    const mossMat = new THREE.MeshToonMaterial({ color: 0x7fd44a, gradientMap: getEyezmazeToonGradient() });
    const bankMat = new THREE.MeshToonMaterial({ color: 0xb68657, gradientMap: getEyezmazeToonGradient() });
    const pineMat = new THREE.MeshToonMaterial({ color: 0x229944, gradientMap: getEyezmazeToonGradient() });
    const pineLightMat = new THREE.MeshToonMaterial({ color: 0x3ec45e, gradientMap: getEyezmazeToonGradient() });
    const sakuraMat = new THREE.MeshToonMaterial({ color: 0xffb7cf, gradientMap: getEyezmazeToonGradient() });
    const trunkMat = new THREE.MeshToonMaterial({ color: 0x8b5a2b, gradientMap: getEyezmazeToonGradient() });
    const reedMat = new THREE.MeshToonMaterial({ color: 0x5c9e3e, gradientMap: getEyezmazeToonGradient() });
    const cattailMat = new THREE.MeshToonMaterial({ color: 0x7c4623, gradientMap: getEyezmazeToonGradient() });
    const pebbleMat = new THREE.MeshToonMaterial({ color: 0xe2e8f0, gradientMap: getEyezmazeToonGradient() });

    // 4 Asymmetric, Natural-Distance Lakeside Islets (r = 11.4..15.2 — airy, varied, zero symmetry!)
    [
      { x: -11.6, z: -7.4, r: 1.75, style: "pines" as const, rotY: 0.42 },
      { x: 11.2, z: -6.8, r: 1.55, style: "sakura" as const, rotY: -0.58 },
      { x: -13.2, z: 1.8, r: 1.15, style: "reeds" as const, rotY: 1.1 },
      { x: 12.6, z: 2.6, r: 1.05, style: "boulder" as const, rotY: -1.2 },
    ].forEach(({ x, z, r, style, rotY }) => {
      const bank = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r * 1.14, 0.36, 12), bankMat);
      base.position.y = -0.14;
      const grass = new THREE.Mesh(new THREE.SphereGeometry(r * 0.96, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mossMat);
      grass.scale.set(1.12, 0.34, 0.90);
      grass.position.y = 0.02;
      bank.add(base, grass);

      if (style === "pines") {
        [
          [-0.45, -0.15, 0.44, 0.95],
          [0.32, -0.22, 0.36, 0.78],
          [0.05, 0.32, 0.28, 0.58],
        ].forEach(([tx, tz, tr, th], idx) => {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.38, 7), trunkMat);
          trunk.position.set(tx, 0.34, tz);
          const top = new THREE.Mesh(new THREE.ConeGeometry(tr, th, 8), idx % 2 === 0 ? pineMat : pineLightMat);
          top.position.set(tx, 0.46 + th * 0.5, tz);
          bank.add(trunk, top);
        });
      } else if (style === "sakura") {
        const sTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.46, 7), trunkMat);
        sTrunk.position.set(0.28, 0.36, 0.06);
        const sPuff1 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), sakuraMat);
        sPuff1.scale.set(1.18, 0.80, 1.05);
        sPuff1.position.set(0.28, 0.82, 0.06);
        const sPuff2 = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), sakuraMat);
        sPuff2.position.set(0.56, 0.68, 0.20);
        const pTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.36, 7), trunkMat);
        pTrunk.position.set(-0.42, 0.32, -0.14);
        const pTop = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.78, 8), pineMat);
        pTop.position.set(-0.42, 0.80, -0.14);
        bank.add(sTrunk, sPuff1, sPuff2, pTrunk, pTop);
      } else if (style === "reeds") {
        // Cute lakeside cattail reeds + smooth river stones!
        [-0.32, -0.12, 0.14, 0.34].forEach((rx, i) => {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.54 + (i % 2) * 0.14, 6), reedMat);
          stem.position.set(rx, 0.36, (i % 2 === 0 ? -0.12 : 0.12));
          const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.11, 5, 6), cattailMat);
          head.position.set(rx, 0.62 + (i % 2) * 0.14, (i % 2 === 0 ? -0.12 : 0.12));
          bank.add(stem, head);
        });
        const peb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), pebbleMat);
        peb.scale.set(1.25, 0.55, 1.0);
        peb.position.set(0.28, 0.18, 0.38);
        bank.add(peb);
      } else {
        // Mossy lakeside boulder + soft round shrub
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), pebbleMat);
        stone.scale.set(1.1, 0.72, 1.0);
        stone.position.set(-0.18, 0.28, -0.08);
        const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), pineLightMat);
        shrub.scale.set(1.15, 0.82, 1.0);
        shrub.position.set(0.26, 0.32, 0.16);
        bank.add(stone, shrub);
      }

      bank.position.set(x, -0.06, z);
      bank.rotation.y = rotY;
      group.add(bank);
    });

    // 2 Pushed-Out Adorable Floating Lily-Pad Clusters (r ~ 7.2 — cleanly outside shore foam!)
    const padMat = new THREE.MeshToonMaterial({ color: 0x34b856, gradientMap: getEyezmazeToonGradient() });
    const lotusMat = new THREE.MeshToonMaterial({ color: 0xff9ec4, gradientMap: getEyezmazeToonGradient() });
    const lotusCoreMat = new THREE.MeshToonMaterial({ color: 0xfef08a, gradientMap: getEyezmazeToonGradient() });
    const frogMat = new THREE.MeshToonMaterial({ color: 0x65d63e, gradientMap: getEyezmazeToonGradient() });

    [
      { x: -6.85, z: 2.35, r: 0.44, kind: "lotus" as const },
      { x: 6.75, z: 2.65, r: 0.42, kind: "frog" as const },
    ].forEach(({ x, z, r, kind }, idx) => {
      const cluster = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 16, 1, false, 0.35, Math.PI * 1.8), padMat);
      const miniPad = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, 0.04, 12, 1, false, 0.3, Math.PI * 1.8), padMat);
      miniPad.position.set(r * 1.12, 0, r * 0.55);
      miniPad.rotation.y = 2.1;
      cluster.add(pad, miniPad);

      if (kind === "lotus") {
        for (let p = 0; p < 5; p++) {
          const pa = (p / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), lotusMat);
          petal.scale.set(0.75, 0.65, 1.35);
          petal.position.set(Math.cos(pa) * 0.09, 0.08, Math.sin(pa) * 0.09);
          petal.rotation.y = -pa;
          cluster.add(petal);
        }
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), lotusCoreMat);
        core.position.y = 0.11;
        cluster.add(core);
      } else {
        const fBody = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), frogMat);
        fBody.scale.set(1.1, 0.82, 1.15);
        fBody.position.y = 0.12;
        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), frogMat);
        eyeL.position.set(-0.06, 0.21, 0.06);
        const eyeR = eyeL.clone();
        eyeR.position.x = 0.06;
        cluster.add(fBody, eyeL, eyeR);
      }

      cluster.position.set(x, -0.19, z);
      cluster.rotation.y = idx === 0 ? 0.5 : -0.8;
      cluster.userData.baseY = -0.19;
      cluster.userData.phase = idx * 1.6;
      group.add(cluster);
      bobbers.push(cluster);
    });

    // 1 Quiet Wooden Lake Rowboat with Two Oars (pushed further out on the left!)
    const rowboat = new THREE.Group();
    const rbMat = new THREE.MeshToonMaterial({ color: 0xc28146, gradientMap: getEyezmazeToonGradient() });
    const rbTrim = new THREE.MeshToonMaterial({ color: 0xfff3c4, gradientMap: getEyezmazeToonGradient() });
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.44, 6, 10), rbMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1.05, 1.0, 0.55);
    hull.position.y = 0.04;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.13), rbTrim);
    seat.position.y = 0.13;
    const oarL = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 6), rbTrim);
    oarL.rotation.z = 1.25;
    oarL.position.set(-0.24, 0.14, 0.06);
    const oarR = oarL.clone();
    oarR.rotation.z = -1.25;
    oarR.position.x = 0.24;
    rowboat.add(hull, seat, oarL, oarR);
    rowboat.position.set(-7.35, -0.19, -1.95);
    rowboat.rotation.y = 0.65;
    rowboat.userData.baseY = -0.19;
    rowboat.userData.phase = 2.4;
    group.add(rowboat);
    bobbers.push(rowboat);

    // Cute Mother & Baby Yellow Duckling Pair bobbing peacefully on the right-mid lake!
    const ducks = new THREE.Group();
    const duckMat = new THREE.MeshToonMaterial({ color: 0xffe44d, gradientMap: getEyezmazeToonGradient() });
    const duckBeak = new THREE.MeshToonMaterial({ color: 0xf97316, gradientMap: getEyezmazeToonGradient() });
    [
      { x: 0, z: 0, s: 1.0 },
      { x: -0.26, z: -0.22, s: 0.58 },
    ].forEach(({ x, z, s }) => {
      const d = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.14 * s, 10, 8), duckMat);
      body.scale.set(0.95, 0.78, 1.22);
      body.position.y = 0.08 * s;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.10 * s, 10, 8), duckMat);
      head.position.set(0, 0.20 * s, 0.09 * s);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.036 * s, 0.08 * s, 6), duckBeak);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.19 * s, 0.19 * s);
      d.add(body, head, beak);
      d.position.set(x, 0, z);
      ducks.add(d);
    });
    ducks.position.set(7.55, -0.19, -1.55);
    ducks.rotation.y = -0.85;
    ducks.userData.baseY = -0.19;
    ducks.userData.phase = 0.9;
    group.add(ducks);
    bobbers.push(ducks);
  } else if (bp.surroundings === "canyon") {
    // ---- CANYON RIVER GORGE (峡谷河湾岛): Wider Natural Red-Rock Formations + Flagged Raft! ----
    const redMat = new THREE.MeshToonMaterial({ color: 0xc8673c, gradientMap: getEyezmazeToonGradient() });
    const ochreMat = new THREE.MeshToonMaterial({ color: 0xe39b56, gradientMap: getEyezmazeToonGradient() });
    const sageMat = new THREE.MeshToonMaterial({ color: 0x56b04d, gradientMap: getEyezmazeToonGradient() });

    // 1. Far NW: Sculpted Miniature Natural Red-Rock Arch with Tiny Cactus!
    const archGroup = new THREE.Group();
    const archBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.72, 0.36, 10), redMat);
    archBase.position.y = -0.14;
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.44, 1.32, 8), redMat);
    legL.position.set(-0.64, 0.60, 0);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.22, 8), redMat);
    legR.position.set(0.64, 0.56, 0);
    const span = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.22, 8, 14, Math.PI), ochreMat);
    span.position.set(0, 1.08, 0);
    const miniCac = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.28, 5, 8), sageMat);
    miniCac.position.set(-0.36, 1.62, 0);
    archGroup.add(archBase, legL, legR, span, miniCac);
    archGroup.position.set(-11.6, -0.05, -7.2);
    archGroup.rotation.y = 0.48;
    group.add(archGroup);

    // 2. Far NE: Stepped Red-Rock Hoodoo Spire + Desert Sage Bush!
    const spireGroup = new THREE.Group();
    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.42, 0.56, 8), redMat);
    s1.position.y = 0.06;
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, 0.72, 8), ochreMat);
    s2.position.set(-0.12, 0.66, 0);
    const s3 = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.48, 8), redMat);
    s3.position.set(-0.12, 1.22, 0);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), sageMat);
    bush.scale.set(1.2, 0.78, 1.0);
    bush.position.set(0.58, 0.44, 0.34);
    spireGroup.add(s1, s2, s3, bush);
    spireGroup.position.set(11.4, -0.06, -6.8);
    spireGroup.rotation.y = -0.35;
    group.add(spireGroup);

    // 3. Far North-Center: Low Subtle Distant Flat-Topped Red-Rock Mesa (small & airy, keeps sky open!)
    const farMesa = new THREE.Group();
    const fm1 = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 0.85, 8), redMat);
    fm1.position.y = 0.16;
    const fm2 = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.38, 0.52, 8), ochreMat);
    fm2.position.y = 0.82;
    farMesa.add(fm1, fm2);
    farMesa.position.set(-2.6, -0.08, -13.2);
    farMesa.rotation.y = 0.25;
    group.add(farMesa);

    // 4. Far West & Far East Low Stratified Canyon Shoals with Tiny Cacti!
    [
      { x: -12.8, z: 2.1, r: 1.05, hasCac: true },
      { x: 12.6, z: 1.6, r: 0.92, hasCac: false },
    ].forEach(({ x, z, r, hasCac }) => {
      const shoal = new THREE.Group();
      const sb = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 1.08, 0.42, 7), redMat);
      sb.position.y = -0.04;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.68, 0.36, 7), ochreMat);
      st.position.set(-0.14, 0.32, 0.08);
      shoal.add(sb, st);
      if (hasCac) {
        const c = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.30, 5, 8), sageMat);
        c.position.set(0.32, 0.38, -0.10);
        shoal.add(c);
      }
      shoal.position.set(x, -0.06, z);
      group.add(shoal);
    });

    // 5. Pushed-Out Cute Floating Timber Raft with Tiny Red Pennant Flag!
    const raft = new THREE.Group();
    const logMat = new THREE.MeshToonMaterial({ color: 0xa16227, gradientMap: getEyezmazeToonGradient() });
    const flagMat = new THREE.MeshToonMaterial({ color: 0xef4444, gradientMap: getEyezmazeToonGradient() });
    for (let i = -1; i <= 1; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.82, 8), logMat);
      log.rotation.x = Math.PI / 2;
      log.position.set(i * 0.15, 0.04, 0);
      raft.add(log);
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.56, 6), logMat);
    pole.position.set(0, 0.34, -0.05);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 3), flagMat);
    flag.rotation.z = -Math.PI / 2;
    flag.position.set(0.12, 0.54, -0.05);
    raft.add(pole, flag);
    raft.position.set(6.85, -0.18, 2.95);
    raft.rotation.y = -0.45;
    raft.userData.baseY = -0.18;
    raft.userData.phase = 1.2;
    group.add(raft);
    bobbers.push(raft);

    // Small weathered river boulder on mid-left
    const midRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), redMat);
    midRock.scale.set(1.2, 0.65, 1.0);
    midRock.position.set(-7.15, -0.12, -1.75);
    group.add(midRock);
  } else if (bp.surroundings === "caldera") {
    // ---- MISTY GEOTHERMAL CALDERA LAKE (火山秘境汤湖岛): Wider Natural Onsen Vignettes + Floating Torii, Stone Lantern & Wooden Bucket! ----
    const redMat = new THREE.MeshToonMaterial({ color: 0xe63946, gradientMap: getEyezmazeToonGradient() });
    const darkMat = new THREE.MeshToonMaterial({ color: 0x4b4658, gradientMap: getEyezmazeToonGradient() });
    const stoneMat = new THREE.MeshToonMaterial({ color: 0xcbd5e1, gradientMap: getEyezmazeToonGradient() });
    const sakuraMat = new THREE.MeshToonMaterial({ color: 0xffb7cf, gradientMap: getEyezmazeToonGradient() });
    const pineMat = new THREE.MeshToonMaterial({ color: 0x1e8a48, gradientMap: getEyezmazeToonGradient() });
    const bambooMat = new THREE.MeshToonMaterial({ color: 0x52c45e, gradientMap: getEyezmazeToonGradient() });
    const mossMat = new THREE.MeshToonMaterial({ color: 0x74b840, gradientMap: getEyezmazeToonGradient() });
    const trunkMat = new THREE.MeshToonMaterial({ color: 0x6b4226, gradientMap: getEyezmazeToonGradient() });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffe484 });
    glowMat.userData = { outlineParameters: { visible: false } };
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.62 });
    steamMat.userData = { outlineParameters: { visible: false } };

    // 1. Pushed-Out Iconic Vermilion Floating Torii Gate (r ~ 7.5 — serene spacing from shore foam!)
    const torii = new THREE.Group();
    [-0.44, 0.44].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.05, 8), redMat);
      pillar.position.set(px, 0.45, 0);
      torii.add(pillar);
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.11, 0.14), redMat);
    topBar.position.set(0, 0.98, 0);
    const capBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.16), darkMat);
    capBar.position.set(0, 1.05, 0);
    const lowBar = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.075, 0.09), redMat);
    lowBar.position.set(0, 0.76, 0);
    torii.add(topBar, capBar, lowBar);
    torii.position.set(-7.05, -0.20, 2.55);
    torii.rotation.y = 0.55;
    group.add(torii);

    // 2. Mid-Left Stepping Rock with Glowing Japanese Stone Lantern (石灯笼)
    const lanternIslet = new THREE.Group();
    const lRock = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.74, 0.28, 8), darkMat);
    lRock.position.y = -0.10;
    const lStem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.10, 0.34, 6), stoneMat);
    lStem.position.y = 0.20;
    const lLight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), glowMat);
    lLight.position.y = 0.44;
    const lRoof = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 4), stoneMat);
    lRoof.rotation.y = Math.PI / 4;
    lRoof.position.y = 0.58;
    lanternIslet.add(lRock, lStem, lLight, lRoof);
    lanternIslet.position.set(-8.15, -0.08, -1.95);
    group.add(lanternIslet);

    // 3. Far NE: Basalt Hot-Spring Islet with Pink Sakura Tree & Tiny Rising Steam!
    const onsenRock = new THREE.Group();
    const oBase = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.44, 0.44, 7), darkMat);
    oBase.position.y = -0.10;
    const oMoss = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.18, 0.10, 7), mossMat);
    oMoss.position.y = 0.15;
    const sTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.52, 7), trunkMat);
    sTrunk.position.set(0.20, 0.42, -0.05);
    const sCrown1 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), sakuraMat);
    sCrown1.scale.set(1.2, 0.78, 1.05);
    sCrown1.position.set(0.20, 0.88, -0.05);
    const sCrown2 = new THREE.Mesh(new THREE.SphereGeometry(0.30, 10, 8), sakuraMat);
    sCrown2.position.set(-0.20, 0.76, 0.14);
    const st1 = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), steamMat);
    st1.position.set(-0.46, 0.48, 0.34);
    const st2 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), steamMat);
    st2.position.set(-0.36, 0.72, 0.28);
    onsenRock.add(oBase, oMoss, sTrunk, sCrown1, sCrown2, st1, st2);
    onsenRock.position.set(11.1, -0.06, -6.5);
    onsenRock.rotation.y = -0.4;
    group.add(onsenRock);

    // 4. Far NW: Mossy Basalt Pine Ridge Islet
    const nwRidge = new THREE.Group();
    const nwBase = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.52, 0.48, 7), darkMat);
    nwBase.position.y = -0.08;
    const nwMoss = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.22, 0.10, 7), mossMat);
    nwMoss.position.y = 0.18;
    const pT = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 7), trunkMat);
    pT.position.set(-0.22, 0.40, 0);
    const pC = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.92, 8), pineMat);
    pC.position.set(-0.22, 0.94, 0);
    const pC2 = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.65, 8), pineMat);
    pC2.position.set(0.34, 0.68, 0.18);
    nwRidge.add(nwBase, nwMoss, pT, pC, pC2);
    nwRidge.position.set(-11.4, -0.06, -7.4);
    nwRidge.rotation.y = 0.35;
    group.add(nwRidge);

    // 5. Far East: Low Basalt Cluster with Slender Green Bamboo Stalks & Steam!
    const bambooRock = new THREE.Group();
    const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.08, 0.34, 6), darkMat);
    bBase.position.y = -0.10;
    const bMoss = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.88, 0.08, 6), mossMat);
    bMoss.position.y = 0.09;
    bambooRock.add(bBase, bMoss);
    [-0.20, 0.02, 0.22].forEach((bx, i) => {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.85 + i * 0.18, 6), bambooMat);
      stalk.position.set(bx, 0.52 + i * 0.08, (i - 1) * 0.14);
      stalk.rotation.z = (i - 1) * 0.08;
      bambooRock.add(stalk);
    });
    bambooRock.position.set(12.4, -0.06, 2.2);
    group.add(bambooRock);

    // 6. Far North Subtle Low Volcanic Crag (leaves sky airy!)
    const farCrag = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.35, 6), darkMat);
    farCrag.position.set(2.4, 0.38, -13.2);
    group.add(farCrag);

    // 7. Cute Floating Wooden Onsen Bucket (木桶) with tiny steam puff on lower-right!
    const bucket = new THREE.Group();
    const bWood = new THREE.MeshToonMaterial({ color: 0xe2b074, gradientMap: getEyezmazeToonGradient() });
    const bBand = new THREE.MeshToonMaterial({ color: 0x78502c, gradientMap: getEyezmazeToonGradient() });
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.18, 12), bWood);
    tub.position.y = 0.08;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 6, 14), bBand);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.09;
    const bSteam = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), steamMat);
    bSteam.position.set(0.02, 0.30, 0);
    bucket.add(tub, band, bSteam);
    bucket.position.set(6.75, -0.19, 2.85);
    bucket.userData.baseY = -0.19;
    bucket.userData.phase = 1.9;
    group.add(bucket);
    bobbers.push(bucket);
  } else if (bp.surroundings === "tropical") {
    // ---- TROPICAL CORAL ATOLL: 3 Lush Satellite Palm Islets + Cute Leaping Cartoon Dolphin! ----
    const sandMat = new THREE.MeshToonMaterial({ color: 0xfbe3a4, gradientMap: getEyezmazeToonGradient() });
    const grassMat = new THREE.MeshToonMaterial({ color: 0x52c45e, gradientMap: getEyezmazeToonGradient() });
    [
      [-5.45, -1.9, 0.72],
      [-4.95, 3.1, 0.62],
      [5.1, 3.2, 0.66],
    ].forEach(([ix, iz, ir]) => {
      const rock = new THREE.Mesh(new THREE.CylinderGeometry(ir, ir * 1.18, 0.26, 14), sandMat);
      rock.position.set(ix, -0.10, iz);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(ir * 0.92, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), grassMat);
      cap.scale.set(1, 0.42, 1);
      cap.position.set(ix, 0.02, iz);
      group.add(rock, cap);
    });
    // Cute leaping cyan cartoon dolphin orbiting the lagoon!
    const dolphin = new THREE.Group();
    const dBody = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14, 0.36, 6, 10),
      new THREE.MeshToonMaterial({ color: 0x38bdf8, gradientMap: getEyezmazeToonGradient() })
    );
    dBody.rotation.x = Math.PI / 2;
    const fin = new THREE.Mesh(
      new THREE.ConeGeometry(0.08, 0.22, 4),
      new THREE.MeshToonMaterial({ color: 0x0284c7, gradientMap: getEyezmazeToonGradient() })
    );
    fin.position.set(0, 0.16, 0);
    dolphin.add(dBody, fin);
    dolphin.userData.orbitRadius = 5.65;
    dolphin.userData.orbitY = -0.14;
    dolphin.userData.orbitSpeed = 0.42;
    dolphin.userData.orbitPhase = 1.1;
    dolphin.userData.leap = true;
    group.add(dolphin);
    orbiters.push(dolphin);
  } else {
    // ---- OCEAN WORLDS (`classic`, `twin-crescent`, `canyon-terrace`): Cute Whale Spout, Harbor Buoy, Tugboat or Sea-Stacks! ----
    // 1. Cute Bobbing Red-and-White Striped Harbor Buoy!
    const buoy = new THREE.Group();
    const bBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.22, 12),
      new THREE.MeshToonMaterial({ color: 0xef4444, gradientMap: getEyezmazeToonGradient() })
    );
    const bStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.22, 12),
      new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getEyezmazeToonGradient() })
    );
    bStripe.position.y = 0.20;
    const bTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshToonMaterial({ color: 0xfef08a, gradientMap: getEyezmazeToonGradient() })
    );
    bTop.position.y = 0.38;
    buoy.add(bBase, bStripe, bTop);
    buoy.position.set(4.85, -0.16, 3.25);
    buoy.userData.baseY = -0.16;
    buoy.userData.phase = 0.4;
    group.add(buoy);
    bobbers.push(buoy);

    if (archetype === "classic") {
      // Cheerful EYEZMAZE Cartoon Blue Whale Back + Bubbly Water Spout off the West Coast!
      const whale = new THREE.Group();
      const wMat = new THREE.MeshToonMaterial({ color: 0x2563eb, gradientMap: getEyezmazeToonGradient() });
      const back = new THREE.Mesh(new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), wMat);
      back.scale.set(0.85, 0.72, 1.35);
      const tailStem = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 8), wMat);
      tailStem.position.set(0, 0.22, -0.78);
      tailStem.rotation.x = -0.35;
      const flukeL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.22), wMat);
      flukeL.position.set(-0.18, 0.42, -0.90);
      flukeL.rotation.z = 0.28;
      const flukeR = flukeL.clone();
      flukeR.position.x = 0.18;
      flukeR.rotation.z = -0.28;
      const spoutMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      spoutMat.userData = { outlineParameters: { visible: false } };
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.025, 0.56, 8), spoutMat);
      jet.position.set(0, 0.62, 0.18);
      const splashL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), spoutMat);
      splashL.position.set(-0.14, 0.90, 0.18);
      const splashR = splashL.clone();
      splashR.position.x = 0.14;
      whale.add(back, tailStem, flukeL, flukeR, jet, splashL, splashR);
      whale.position.set(-5.75, -0.20, 1.95);
      whale.rotation.y = 0.52;
      whale.userData.baseY = -0.20;
      whale.userData.phase = 1.8;
      group.add(whale);
      bobbers.push(whale);
    } else if (archetype === "twin-crescent") {
      // Cute Yellow Miniature Tugboat bobbing outside the West Cove!
      const tug = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.22, 0.84),
        new THREE.MeshToonMaterial({ color: 0xfacc15, gradientMap: getEyezmazeToonGradient() })
      );
      hull.position.y = 0.08;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.28, 0.34),
        new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: getEyezmazeToonGradient() })
      );
      cabin.position.set(0, 0.30, -0.04);
      const stack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.07, 0.24, 8),
        new THREE.MeshToonMaterial({ color: 0xef4444, gradientMap: getEyezmazeToonGradient() })
      );
      stack.position.set(0, 0.50, -0.10);
      tug.add(hull, cabin, stack);
      tug.position.set(-5.55, -0.18, 2.35);
      tug.rotation.y = 0.72;
      tug.userData.baseY = -0.18;
      tug.userData.phase = 2.1;
      group.add(tug);
      bobbers.push(tug);
    } else if (archetype === "canyon-terrace") {
      // Dramatic Red-Rock Coastal Sea Stacks with Grassy Caps!
      const redMat = new THREE.MeshToonMaterial({ color: 0xc2693e, gradientMap: getEyezmazeToonGradient() });
      const topMat = new THREE.MeshToonMaterial({ color: 0xb6d63c, gradientMap: getEyezmazeToonGradient() });
      [
        [-5.75, 1.85, 0.62, 1.15],
        [-5.25, -2.6, 0.48, 0.85],
        [5.85, -2.4, 0.56, 1.05],
      ].forEach(([sx, sz, sr, sh]) => {
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.82, sr, sh, 8), redMat);
        stack.position.set(sx, sh / 2 - 0.24, sz);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.86, sr * 0.86, 0.12, 8), topMat);
        cap.position.set(sx, sh - 0.22, sz);
        group.add(stack, cap);
      });
    }
  }

  applyEyezmazeToonStyle(group, 0.0028);
  return { group, bobbers, orbiters, desertMat };
}

/**
 * =========================================================================
 * 2. WHIMSICAL LV.1 -> LV.2 -> LV.3 MAX BIOME SIGNATURE PROPS
 * =========================================================================
 */

/** Mountain LV.1: Buried vintage 35mm film canister + orange trekking pole */
export function buildMountainFilmCanister(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.34, 16),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
  );
  body.rotation.z = 0.45;
  body.position.set(0.55, 0.16, 0.42);
  body.castShadow = true;
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  cap.rotation.z = 0.45;
  cap.position.set(0.47, 0.31, 0.42);
  g.add(body, cap);
  return g;
}

/** Mountain LV.2/3: Inverted Hard-Shell Travel Suitcase Gondola Cabin */
export function buildSuitcaseGondola(): THREE.Group {
  const g = new THREE.Group();
  const caseBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.2, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38 })
  );
  caseBody.castShadow = true;
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.04, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 })
  );
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.015, 8, 12, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x334155 })
  );
  handle.position.y = 0.1;
  g.add(caseBody, stripe, handle);
  return g;
}

/** Mountain LV.3 MAX: Brass DSLR Lens-Hood Observatory Cap + Golden Sunrise Rim */
export function buildLensHoodSummit(): THREE.Group {
  const g = new THREE.Group();
  const brass = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.45,
    roughness: 0.28,
    emissive: 0xd97706,
    emissiveIntensity: 0.25,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 10, 20), brass);
  ring.rotation.x = Math.PI / 2;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.25 })
  );
  g.add(ring, dome);
  return g;
}

/** Heritage LV.2: Bamboo Drying Rack Hanging Translucent Photo Filmstrip! */
export function buildHeritageFilmRack(photoUrl?: string): THREE.Group {
  const g = new THREE.Group();
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.65 });
  const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8), bambooMat);
  p1.position.set(-0.36, 0.34, 0);
  const p2 = p1.clone();
  p2.position.x = 0.36;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.84, 8), bambooMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 0.66;

  const filmTex = createPhotoCanvasTexture(photoUrl, "#ef4444", true);
  const film = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.38),
    new THREE.MeshBasicMaterial({
      map: filmTex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
    })
  );
  film.position.set(0, 0.44, 0);
  g.add(p1, p2, bar, film);
  return g;
}

/** City LV.1/2: Cute Colorful Polaroid Vending Machine + Spilled Glowing Latte Swirl */
export function buildCityPolaroidProps(photoUrl?: string): THREE.Group {
  const g = new THREE.Group();
  // Spilled glowing latte puddle
  const latte = new THREE.Mesh(
    new THREE.CircleGeometry(0.32, 20),
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    })
  );
  latte.rotation.x = -Math.PI / 2;
  latte.position.set(-0.35, 0.02, 0.38);

  // Cute Polaroid vending machine
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.48, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.38 })
  );
  body.position.set(0, 0.24, 0);
  body.castShadow = true;

  // Popping giant Polaroid print displaying real city photo!
  const printTex = createPhotoCanvasTexture(photoUrl, "#60a5fa", false);
  const print = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.32),
    new THREE.MeshBasicMaterial({ map: printTex, side: THREE.DoubleSide })
  );
  print.position.set(0, 0.32, 0.13);
  g.add(latte, body, print);
  return g;
}

/** Forest LV.2: Inflated Red-and-White Polka-Dot Mushroom Tent */
export function buildMushroomTent(): THREE.Group {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.28, 0.34, 16),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.55 })
  );
  stem.position.y = 0.17;
  stem.castShadow = true;

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  cap.position.y = 0.26;
  cap.castShadow = true;

  const dotMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  [
    [0.2, 0.52, 0.18],
    [-0.22, 0.48, 0.16],
    [0.02, 0.58, -0.2],
    [-0.14, 0.5, -0.22],
  ].forEach(([dx, dy, dz]) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), dotMat);
    dot.position.set(dx, dy, dz);
    g.add(dot);
  });

  g.add(stem, cap);
  return g;
}

/** Forest LV.3 MAX: Rotating Tree-Stump Vinyl Record Player! */
export function buildVinylStump(): { group: THREE.Group; disc: THREE.Mesh } {
  const group = new THREE.Group();
  const bark = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.44, 0.32, 20),
    new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.85 })
  );
  bark.position.y = 0.16;
  bark.castShadow = true;

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.03, 28),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.25, metalness: 0.2 })
  );
  disc.position.y = 0.33;

  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.036, 20),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
  );
  label.position.y = 0.332;
  disc.add(label);

  // Cute twig tonearm resting onto the spinning vinyl
  const arm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 0.34, 8),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 })
  );
  arm.rotation.z = Math.PI / 2.2;
  arm.rotation.y = 0.4;
  arm.position.set(0.24, 0.38, 0.12);

  group.add(bark, disc, arm);
  return { group, disc };
}

/** Coast LV.3 MAX: Floating White Sailboat Cinema Screen projecting User's Real Photo! */
export function buildSailboatCinemaScreen(photoUrl?: string): THREE.Group {
  const g = new THREE.Group();
  const screenTex = createPhotoCanvasTexture(photoUrl, "#38bdf8", false);
  const sailScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.55),
    new THREE.MeshBasicMaterial({
      map: screenTex,
      side: THREE.DoubleSide,
    })
  );
  sailScreen.position.set(0, 0.72, 0.06);
  g.add(sailScreen);
  return g;
}

/** Wonder LV.3 MAX: 3 Nested Rotating Brass Armillary Star-Rings + Levitating Stamp Magic Carpet! */
export function buildArmillaryWonder(): {
  group: THREE.Group;
  rings: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.55,
    roughness: 0.25,
    emissive: 0xb45309,
    emissiveIntensity: 0.25,
  });

  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.024, 10, 32), brassMat);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 10, 28), brassMat);
  const r3 = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 10, 24), brassMat);
  // Elevated cleanly ABOVE the observatory dome / pyramid so ZERO clipping occurs!
  r1.position.y = 1.62;
  r2.position.y = 1.62;
  r3.position.y = 1.62;

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  core.position.y = 1.62;

  group.add(r1, r2, r3, core);
  return { group, rings: [r1, r2, r3] };
}

/**
 * =========================================================================
 * 3. FIVE CROSS-BIOME CHEMICAL REACTION COMBO SETPIECES
 * =========================================================================
 */
export interface ComboAnimatedRefs {
  coconutSled: THREE.Object3D | null;
  iceSlideCurve: THREE.CatmullRomCurve3 | null;
  iceSplashPoint: THREE.Vector3 | null;
  jellyfish: THREE.Group[];
  origamiBoat: THREE.Group | null;
  propPlane: THREE.Group | null;
  parachuteBox: THREE.Group | null;
  parachuteCanopy: THREE.Mesh | null;
  filmCoasterCar: THREE.Group | null;
  filmCoasterCurve: THREE.CatmullRomCurve3 | null;
}

export function buildCombos3D(
  combos: ComboId[],
  samplePhotoUrls: string[],
  archetype: IslandArchetype = "classic"
): { group: THREE.Group; refs: ComboAnimatedRefs } {
  const group = new THREE.Group();
  const refs: ComboAnimatedRefs = {
    coconutSled: null,
    iceSlideCurve: null,
    iceSplashPoint: null,
    jellyfish: [],
    origamiBoat: null,
    propPlane: null,
    parachuteBox: null,
    parachuteCanopy: null,
    filmCoasterCar: null,
    filmCoasterCurve: null,
  };

  // 1. ❄️ 雪山 + 🏖️ 海滨 -> Non-Clipping Outer-NE Ice-Coconut Water Slide plunging into Open NE Sea Tub!
  if (combos.includes("ice-coconut-slide")) {
    const { x: tubX, z: tubZ } = SCENE_LAYOUT.iceTub;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.95, 2.25, -1.65),
      new THREE.Vector3(2.35, 1.58, -2.35),
      new THREE.Vector3(3.75, 0.88, -2.42),
      new THREE.Vector3(tubX, 0.04, tubZ),
    ]);
    const slideMesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, 0.11, 10, false),
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        roughness: 0.14,
        transparent: true,
        opacity: 0.82,
        clearcoat: 0.8,
      })
    );
    group.add(slideMesh);

    // Support pillars under the elevated ice-slide curve so it obeys gravity & never floats!
    [0.35, 0.65].forEach((u) => {
      const pt = curve.getPointAt(u);
      const pillarH = Math.max(0.2, pt.y - 0.1);
      const pil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.055, pillarH, 8),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.3 })
      );
      pil.position.set(pt.x, pt.y - pillarH / 2, pt.z);
      group.add(pil);
    });

    // Coconut shell sled
    const sled = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
    );
    const rider = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 10),
      new THREE.MeshPhysicalMaterial({ color: 0xf7e86d, roughness: 0.3, clearcoat: 0.4 })
    );
    rider.position.y = 0.08;
    sled.add(shell, rider);
    group.add(sled);

    // Floating Ice-Cube Hot-Spring Tub verified clear of BOTH foam ring & palm islet by collisionRules!
    const iceTub = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.26, 0.78),
      new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.2, clearcoat: 0.6 })
    );
    iceTub.position.set(tubX, -0.1, tubZ);
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.62),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(tubX, 0.04, tubZ);
    group.add(iceTub, pool);

    refs.coconutSled = sled;
    refs.iceSlideCurve = curve;
    refs.iceSplashPoint = new THREE.Vector3(tubX, 0.08, tubZ);
  }

  // 2. ⛩️ 古镇 + 🏖️ 海滨 -> Glowing Red Lantern Jellyfish + Photo Origami Boat!
  if (combos.includes("lantern-jellyfish")) {
    const jMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.7,
      roughness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    const positions: [number, number][] = [
      [-4.65, 2.55],
      [-3.95, 3.65],
      [-2.85, 4.35],
      [-4.95, 1.45],
    ];
    positions.forEach(([jx, jz]) => {
      const jf = new THREE.Group();
      const bell = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
        jMat
      );
      jf.add(bell);
      for (let t = 0; t < 3; t++) {
        const tent = new THREE.Mesh(
          new THREE.CylinderGeometry(0.014, 0.008, 0.28, 6),
          new THREE.MeshBasicMaterial({ color: 0xfef08a })
        );
        tent.position.set((t - 1) * 0.06, -0.14, 0);
        jf.add(tent);
      }
      jf.position.set(jx, 0.18, jz);
      group.add(jf);
      refs.jellyfish.push(jf);
    });

    // Floating Photo-Textured Origami Paper Boat
    const boat = new THREE.Group();
    const boatTex = createPhotoCanvasTexture(samplePhotoUrls[0], "#f97316", false);
    const hull = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.34, 4),
      new THREE.MeshStandardMaterial({ map: boatTex, roughness: 0.5 })
    );
    hull.rotation.x = Math.PI;
    hull.scale.set(1.5, 0.7, 0.85);
    const sail = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.34, 3),
      new THREE.MeshStandardMaterial({ map: boatTex, roughness: 0.45 })
    );
    sail.position.y = 0.22;
    boat.add(hull, sail);
    boat.position.set(-2.6, -0.08, 4.15);
    group.add(boat);
    refs.origamiBoat = boat;
  }

  // 3. 🏙️ 都市 + 🌌 奇观 -> Rooftop Brass Telescope + Open-Air Rooftop Cinema Screen!
  if (combos.includes("rooftop-aurora-cinema")) {
    const cinema = new THREE.Group();
    cinema.position.set(3.25, 2.45, -0.45);

    const screenFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.58, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
    );
    const screenTex = createPhotoCanvasTexture(
      samplePhotoUrls[1] || samplePhotoUrls[0],
      "#38bdf8",
      false
    );
    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.48),
      new THREE.MeshBasicMaterial({ map: screenTex, side: THREE.DoubleSide })
    );
    screenFace.position.z = 0.036;
    cinema.add(screenFrame, screenFace);
    cinema.rotation.y = -0.45;
    group.add(cinema);
  }

  // 4. 📸 任意 3 地貌 MAX -> Unified Track 35mm Glowing Film Coaster (Zero Water/Cliff Clipping!)
  if (combos.includes("film-coaster")) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      pts.push(getRailwayPoint(a, archetype));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const filmStrip = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 96, 0.056, 4, true),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      })
    );
    group.add(filmStrip);

    // Stone Tunnel Portals cleanly framing where the film coaster enters & exits the northern cliff!
    group.add(buildTrainTunnelPortals(archetype));

    // Wheeled Retro Twin-Lens Camera Coaster Car!
    const camCar = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.34, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35 })
    );
    const lens1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.08, 14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.5, roughness: 0.2 })
    );
    lens1.rotation.x = Math.PI / 2;
    lens1.position.set(0, 0.07, 0.16);
    const lens2 = lens1.clone();
    lens2.position.set(0, -0.07, 0.16);
    const passenger = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 10),
      new THREE.MeshPhysicalMaterial({ color: 0xff9ebb, roughness: 0.3, clearcoat: 0.4 })
    );
    passenger.position.y = 0.24;
    camCar.add(box, lens1, lens2, passenger);
    group.add(camCar);

    refs.filmCoasterCar = camCar;
    refs.filmCoasterCurve = curve;
  }

  // 5. ✈️ 同年跨国 ≥ 2 国 -> High-Altitude Toy Propeller Plane (y=4.25, clear of mountain!) + Physical Landing Parachute Suitcase!
  if (combos.includes("suitcase-airdrop")) {
    const plane = new THREE.Group();
    const fuselage = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14, 0.34, 8, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 })
    );
    fuselage.rotation.x = Math.PI / 2;
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.04, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38 })
    );
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.16, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 })
    );
    tail.position.set(0, 0.1, -0.24);
    plane.add(fuselage, wing, tail);
    plane.position.set(0, 4.25, 0);
    group.add(plane);

    // Parachuting Sticker Suitcase with real landing bounce on an open grass spot (-1.65, z=1.95)!
    const para = new THREE.Group();
    const chute = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.45, side: THREE.DoubleSide })
    );
    chute.position.y = 0.44;
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.18, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 })
    );
    bag.position.y = 0.09; // Bottom flush at y=0!
    bag.castShadow = true;
    para.add(chute, bag);
    para.position.set(-1.65, 3.6, 1.95);
    group.add(para);

    refs.propPlane = plane;
    refs.parachuteBox = para;
    refs.parachuteCanopy = chute;
  }

  return { group, refs };
}

/**
 * =========================================================================
 * 4. FOUR ANNUAL SECRET ENDING 3D SETPIECES (GROW UFO / ROCKET / WHALE / BALLOON)
 * =========================================================================
 */
export interface SecretEndingRefs {
  ufoGroup: THREE.Group | null;
  rocketGroup: THREE.Group | null;
  satellite: THREE.Group | null;
  whaleGroup: THREE.Group | null;
  bubbles: THREE.Mesh[];
  yearBalloon: THREE.Group | null;
}

export function buildSecretEnding3D(
  ending: SecretEndingId | null,
  year: string,
  samplePhotoUrls: string[]
): { group: THREE.Group; refs: SecretEndingRefs } {
  const group = new THREE.Group();
  const refs: SecretEndingRefs = {
    ufoGroup: null,
    rocketGroup: null,
    satellite: null,
    whaleGroup: null,
    bubbles: [],
    yearBalloon: null,
  };
  if (!ending) return { group, refs };

  if (ending === "ufo-tourists") {
    // 🛸 Retro Silver UFO + Emerald Tractor Beam + Green-Antenna Alien Onky!
    const ufo = new THREE.Group();
    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.88, 0.24, 28),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.22 })
    );
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: 0xa7f3d0,
        transparent: true,
        opacity: 0.65,
        roughness: 0.1,
        clearcoat: 0.8,
      })
    );
    dome.position.y = 0.1;

    // Cute Green Alien Onky inside dome!
    const alien = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12),
      new THREE.MeshPhysicalMaterial({ color: 0x4ade80, roughness: 0.3, clearcoat: 0.4 })
    );
    alien.position.y = 0.22;

    // Soft Fading Emerald Tractor Beam
    const beamGeo = new THREE.ConeGeometry(1.15, 2.8, 24, 1, true);
    beamGeo.translate(0, -1.4, 0);
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        alphaMap: createSoftFadeTexture(),
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = -0.1;

    // Floating Holographic Postcard below saucer
    const holo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.56),
      new THREE.MeshBasicMaterial({
        map: createPhotoCanvasTexture(samplePhotoUrls[0], "#34d399", false),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    holo.position.set(0, -1.1, 0);

    ufo.add(saucer, dome, alien, beam, holo);
    ufo.position.set(2.1, 3.65, -0.5);
    group.add(ufo);
    refs.ufoGroup = ufo;
  } else if (ending === "time-capsule-rocket") {
    // 🚀 Red-and-White Vintage Year Rocket + Orbiting Commemorative Photo Satellite!
    const rocket = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.3, 0.95, 20),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    hull.position.y = 0.5;
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.42, 20),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
    );
    nose.position.y = 1.18;
    const porthole = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    porthole.position.set(0, 0.62, 0.21);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.32, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
      );
      fin.position.set(Math.sin(a) * 0.28, 0.18, Math.cos(a) * 0.28);
      fin.rotation.y = a;
      rocket.add(fin);
    }

    // Marshmallow puff smoke underneath
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 + (i % 2) * 0.05, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
      );
      puff.position.set((i - 1.5) * 0.14, -0.12 - (i % 2) * 0.08, 0);
      rocket.add(puff);
    }

    // Dedicated Metallic Launchpad Hatch verified clear of pond & railway by collisionRules!
    const rp = SCENE_LAYOUT.rocketPad;
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.42, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.3 })
    );
    pad.position.set(rp.x, 0.46, rp.z);
    group.add(pad);

    rocket.add(hull, nose, porthole);
    rocket.position.set(rp.x, 2.15, rp.z);
    group.add(rocket);
    refs.rocketGroup = rocket;

    // Orbiting Commemorative Satellite
    const sat = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.5, roughness: 0.25 })
    );
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.18, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.4, roughness: 0.3 })
    );
    sat.add(core, panel);
    sat.position.set(3.2, 3.1, 0);
    group.add(sat);
    refs.satellite = sat;
  } else if (ending === "cloud-whale") {
    // 🐋 Pearlescent 3D Cloud Whale swimming overhead + Rainbow Soap Bubbles!
    const whale = new THREE.Group();
    const wMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.22,
      clearcoat: 0.7,
      transparent: true,
      opacity: 0.9,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 22, 16), wMat);
    body.scale.set(1.85, 0.85, 0.85);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 12), wMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-1.12, 0.06, 0);
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.45), wMat);
    finL.position.set(0.1, -0.22, 0.48);
    finL.rotation.x = 0.35;
    const finR = finL.clone();
    finR.position.z = -0.48;
    finR.rotation.x = -0.35;
    whale.add(body, tail, finL, finR);
    whale.position.set(0, 3.55, -0.8);
    group.add(whale);
    refs.whaleGroup = whale;

    // Drifting Iridescent Rainbow Soap Bubbles
    const bubbleColors = [0xfda4af, 0xfef08a, 0x7dd3fc, 0xc4b5fd, 0x6ee7b7];
    for (let i = 0; i < 9; i++) {
      const bub = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 + (i % 3) * 0.04, 16, 12),
        new THREE.MeshPhysicalMaterial({
          color: bubbleColors[i % bubbleColors.length],
          transparent: true,
          opacity: 0.55,
          roughness: 0.05,
          clearcoat: 1.0,
        })
      );
      bub.position.set((i - 4) * 0.65, 1.8 + (i % 3) * 0.55, Math.sin(i * 1.3) * 1.4);
      group.add(bub);
      refs.bubbles.push(bub);
    }
  } else if (ending === "next-year-balloon") {
    // 🎈 Giant Photo-Collage Hot-Air Balloon carrying a Glowing Message Bottle to Next Year!
    const bal = new THREE.Group();
    const collageTex = createPhotoCanvasTexture(samplePhotoUrls[0], "#f43f5e", false);
    const env = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 24, 18),
      new THREE.MeshStandardMaterial({ map: collageTex, roughness: 0.38 })
    );
    env.scale.set(1, 1.18, 1);
    env.position.y = 0.85;
    const goldBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.6, 0.06, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.35 })
    );
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 0.85;

    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.14, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 })
    );
    // Glowing message bottle hanging beneath basket
    const bottle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.06, 0.12, 6, 10),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
    );
    bottle.position.y = -0.22;

    bal.add(env, goldBand, basket, bottle);
    bal.position.set(2.35, 2.95, -1.35);
    bal.userData.year = year;
    group.add(bal);
    refs.yearBalloon = bal;
  }

  return { group, refs };
}

/**
 * =========================================================================
 * 5. TRUE 3D SCULPTED GLOSSY CLAY WORLD LANDMARKS
 * Real 3D toy miniatures sharing unified clay PBR lighting, real shadows,
 * and genuine 360° parallax — ZERO flat billboard sticker fakeness!
 * =========================================================================
 */
function clayMat(hex: number, roughness = 0.38, clearcoat = 0.32): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    roughness,
    metalness: 0.03,
    clearcoat,
    clearcoatRoughness: 0.28,
  });
}

export function buildSculptedLandmark3D(
  id: Exclude<ClayLandmarkId, "none">
): THREE.Group {
  const g = new THREE.Group();

  const enableShadows = (root: THREE.Group) => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  };

  if (id === "eiffel-paris") {
    // 🗼 True 3D Sculpted Clay Eiffel Tower (champagne-bronze clay + glowing spire beacon)
    const bronze = clayMat(0xd4945e, 0.34, 0.42);
    const cream = clayMat(0xfef3c7, 0.42, 0.22);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.1, 16), cream);
    plinth.position.y = 0.05;
    g.add(plinth);

    // 4 curved-look tapered legs meeting at 1st deck
    const legOffsets: [number, number][] = [
      [-0.28, -0.28],
      [0.28, -0.28],
      [-0.28, 0.28],
      [0.28, 0.28],
    ];
    legOffsets.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.12, 0.64, 10), bronze);
      leg.position.set(lx * 0.78, 0.36, lz * 0.78);
      leg.rotation.z = lx > 0 ? 0.28 : -0.28;
      leg.rotation.x = lz > 0 ? -0.28 : 0.28;
      g.add(leg);
    });

    // Decorative arches under 1st deck
    [0, Math.PI / 2].forEach((rot) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.036, 8, 16, Math.PI), bronze);
      arch.position.y = 0.34;
      arch.rotation.y = rot;
      g.add(arch);
    });

    // 1st observation deck
    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.54), cream);
    deck1.position.y = 0.66;
    g.add(deck1);

    // Mid tapered shaft
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.52, 4), bronze);
    mid.rotation.y = Math.PI / 4;
    mid.position.y = 0.94;
    g.add(mid);

    // 2nd observation deck
    const deck2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.32), cream);
    deck2.position.y = 1.2;
    g.add(deck2);

    // Upper spire + golden beacon tip
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 0.62, 4), bronze);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 1.54;
    const tip = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.7,
        roughness: 0.2,
      })
    );
    tip.position.y = 1.88;
    g.add(spire, tip);
  } else if (id === "pavilion-china") {
    // 🏮 True 3D Sculpted Clay Suzhou Red-Eave Courtyard Pavilion
    const stone = clayMat(0xf5f5f4, 0.48, 0.18);
    const vermilion = clayMat(0xdc2626, 0.34, 0.42);
    const roofTile = clayMat(0x991b1b, 0.32, 0.48);
    const gold = clayMat(0xfbbf24, 0.28, 0.55);

    // Two-step stone platform
    const step1 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.14, 6), stone);
    step1.position.y = 0.07;
    const step2 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.1, 6), stone);
    step2.position.y = 0.18;
    g.add(step1, step2);

    // 6 crimson lacquered pillars
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.52, 10), vermilion);
      pil.position.set(Math.cos(a) * 0.42, 0.48, Math.sin(a) * 0.42);
      g.add(pil);
    }

    // Warm glowing interior paper lantern
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    lantern.scale.set(1, 1.2, 1);
    lantern.position.y = 0.48;
    g.add(lantern);

    // Lower curved hexagonal eave roof
    const eave1 = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.34, 6), roofTile);
    eave1.position.y = 0.88;
    const trim1 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.032, 8, 6), gold);
    trim1.rotation.x = Math.PI / 2;
    trim1.position.y = 0.74;
    g.add(eave1, trim1);

    // Upper pavilion drum + top roof + golden finial
    const upperCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.26, 6), vermilion);
    upperCore.position.y = 1.08;
    const eave2 = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.32, 6), roofTile);
    eave2.position.y = 1.32;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), gold);
    finial.position.y = 1.52;
    g.add(upperCore, eave2, finial);
  } else if (id === "liberty-nyc") {
    // 🗽 True 3D Sculpted Clay Statue of Liberty
    const stone = clayMat(0xe7d3b7, 0.5, 0.18);
    const stoneDark = clayMat(0xcbb394, 0.55, 0.15);
    const jade = clayMat(0x6ee7b7, 0.34, 0.4);
    const jadeSoft = clayMat(0x5eead4, 0.36, 0.38);
    const gold = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });

    // Iconic stepped sandstone pedestal
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.72), stoneDark);
    p1.position.y = 0.11;
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.54), stone);
    p2.position.y = 0.42;
    const p3 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.6), stoneDark);
    p3.position.y = 0.66;
    g.add(p1, p2, p3);

    // Rounded clay draped robe & head
    const gown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.64, 16), jade);
    gown.position.y = 1.02;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), jadeSoft);
    head.position.y = 1.44;
    g.add(gown, head);

    // Iconic 7-ray crown spikes
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.26;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.13, 6), jade);
      spike.position.set(Math.sin(a) * 0.14, 1.54 + Math.cos(a) * 0.04, 0.04);
      spike.rotation.z = -a;
      g.add(spike);
    }

    // Raised right arm holding glowing golden torch
    const armR = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.34, 8, 10), jadeSoft);
    armR.position.set(0.16, 1.54, 0);
    armR.rotation.z = -0.22;
    const torchCup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 0.1, 10), clayMat(0xd97706));
    torchCup.position.set(0.21, 1.76, 0);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 10), gold);
    flame.position.set(0.21, 1.88, 0);
    g.add(armR, torchCup, flame);

    // Left arm cradling cream tablet
    const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.04), clayMat(0xfef3c7));
    tablet.position.set(-0.18, 1.18, 0.08);
    tablet.rotation.z = 0.25;
    g.add(tablet);
  } else if (id === "santorini-greece") {
    // 🏝️ True 3D Sculpted Clay Santorini Blue-Dome Cliff Village
    const cliff = clayMat(0xc78962, 0.65, 0.12);
    const white = clayMat(0xfdfbf7, 0.38, 0.28);
    const cobalt = clayMat(0x2563eb, 0.26, 0.52);
    const pink = clayMat(0xf472b6, 0.45, 0.25);

    const rock = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.22, 16), cliff);
    rock.position.y = 0.11;
    g.add(rock);

    // Tiered whitewashed Mediterranean houses
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.48), white);
    h1.position.set(-0.14, 0.44, -0.06);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.44), white);
    h2.position.set(0.26, 0.38, 0.14);
    const h3 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.32, 0.38), white);
    h3.position.set(-0.22, 0.34, 0.26);
    g.add(h1, h2, h3);

    // Glossy cobalt-blue domes
    const dome1 = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      cobalt
    );
    dome1.position.set(-0.14, 0.68, -0.06);
    const dome2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      cobalt
    );
    dome2.position.set(0.26, 0.56, 0.14);
    g.add(dome1, dome2);

    // Arched blue doorway + pink bougainvillea shrub
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.04), cobalt);
    door.position.set(-0.22, 0.28, 0.46);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), pink);
    bush.position.set(0.44, 0.28, 0.32);
    g.add(door, bush);
  } else if (id === "pyramid-egypt") {
    // 🏜️ True 3D Sculpted Clay Giza Pyramids with Golden Capstone
    const sand = clayMat(0xf5d08a, 0.56, 0.15);
    const sandstone = clayMat(0xeab66a, 0.46, 0.24);
    const goldCap = clayMat(0xfbbf24, 0.24, 0.62);

    const dune = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 0.12, 18), sand);
    dune.position.y = 0.06;
    g.add(dune);

    // Great Pyramid
    const pyr1 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.96, 4), sandstone);
    pyr1.rotation.y = Math.PI / 4;
    pyr1.position.set(-0.08, 0.58, -0.08);
    const cap1 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.23, 4), goldCap);
    cap1.rotation.y = Math.PI / 4;
    cap1.position.set(-0.08, 0.96, -0.08);
    g.add(pyr1, cap1);

    // Companion smaller pyramid
    const pyr2 = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.58, 4), clayMat(0xdba256, 0.48, 0.22));
    pyr2.rotation.y = Math.PI / 4;
    pyr2.position.set(0.36, 0.38, 0.24);
    g.add(pyr2);
  } else if (id === "fuji-japan") {
    // 🗻 True 3D Sculpted Clay Mt. Fuji + Miniature Vermilion Torii + Sakura Cloud Tree
    const slope = clayMat(0x526b8c, 0.46, 0.26);
    const snow = clayMat(0xf8fafc, 0.28, 0.45);
    const red = clayMat(0xe11d48, 0.35, 0.4);
    const sakura = clayMat(0xf9a8d4, 0.44, 0.28);

    // Symmetrical volcanic cone + crisp snow cap
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.05, 24), slope);
    cone.position.y = 0.52;
    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.47, 24), snow);
    snowCap.position.y = 0.83;
    g.add(cone, snowCap);

    // Cute miniature Torii at base
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.34, 8), red);
    pL.position.set(-0.14, 0.17, 0.58);
    const pR = pL.clone();
    pR.position.x = 0.14;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.055, 0.065), red);
    bar.position.set(0, 0.34, 0.58);
    g.add(pL, pR, bar);

    // Fluffy sakura clay tree beside Mt. Fuji
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.24, 8), clayMat(0x78350f, 0.7));
    trunk.position.set(0.48, 0.12, 0.34);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), sakura);
    canopy.position.set(0.48, 0.32, 0.34);
    g.add(trunk, canopy);
  }

  enableShadows(g);
  return g;
}

/**
 * =========================================================================
 * 6. HAND-SCULPTED GLOSSY CLAY VINTAGE STEAM TRAIN + MINIATURE SLEEPER TRACK
 * Matches the warm rounded EYEZMAZE clay toy world with spinning wheels,
 * glowing headlamp & coach windows, rooftop suitcase, and steam chimney!
 * Forward direction = +Z.
 * =========================================================================
 */
export function buildRailwayTrack3D(archetype: IslandArchetype): THREE.Group {
  const track = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.36,
    metalness: 0.42,
  });
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0xa16227,
    roughness: 0.78,
  });

  // Build twin curved metallic rails strictly along the exposed portal-to-portal arc
  // (tucked 0.12 rad neatly inside each dark tunnel mouth so rails NEVER poke out behind cliffs!)
  const bp = getIslandBlueprint(archetype);
  const [eastPortalAng, westPortalAng] = bp.railway.portalAngles;
  const arcStart = eastPortalAng - 0.12;
  const arcEnd = westPortalAng + Math.PI * 2 + 0.12;
  const leftPts: THREE.Vector3[] = [];
  const rightPts: THREE.Vector3[] = [];
  const segs = 64;
  for (let i = 0; i <= segs; i++) {
    const a = arcStart + (i / segs) * (arcEnd - arcStart);
    const pt = getRailwayPoint(a, archetype);
    const nextPt = getRailwayPoint(a + 0.02, archetype);
    const dir = nextPt.clone().sub(pt).normalize();
    // Side vector perpendicular to track tangent in XZ plane
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    leftPts.push(pt.clone().addScaledVector(side, 0.11));
    rightPts.push(pt.clone().addScaledVector(side, -0.11));
  }

  const leftRail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts, false), 88, 0.022, 6, false),
    railMat
  );
  const rightRail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts, false), 88, 0.022, 6, false),
    railMat
  );
  track.add(leftRail, rightRail);

  // Theme-matched railway sleepers & dramatic elevated viaduct decks/arches per island archetype!
  const sleeperColor =
    archetype === "floating-cloud"
      ? 0xe0f2fe
      : archetype === "winter-glacier"
      ? 0xdbeafe
      : archetype === "atoll-ring"
      ? 0xf3deb5
      : archetype === "volcanic-hotspring"
      ? 0x575366
      : archetype === "desert-oasis"
      ? 0xd49b54
      : 0xa16227;
  const themedSleeperMat = new THREE.MeshToonMaterial({
    color: sleeperColor,
    gradientMap: getEyezmazeToonGradient(),
  });
  const sleeperGeo = new THREE.BoxGeometry(0.34, 0.028, 0.075);
  const deckGeo = new THREE.BoxGeometry(0.42, 0.055, 0.22);
  const numSleepers = 48;
  for (let i = 0; i < numSleepers; i++) {
    const a = (i / numSleepers) * Math.PI * 2;
    const pt = getRailwayPoint(a, archetype);
    // Skip inside mountain cliff interior & skip over twin-crescent bridge (which already has deck planks)
    if (isInsideTrainTunnel(pt.x, pt.z, archetype)) continue;
    if (archetype === "twin-crescent" && pt.z > 1.25 && Math.abs(pt.x) < 1.32) continue;
    const nextPt = getRailwayPoint(a + 0.02, archetype);
    const yaw = Math.atan2(nextPt.x - pt.x, nextPt.z - pt.z);

    // Bold elevated viaduct bridge deck + piers whenever the track climbs high (Polar Snow Bridge / Sky Viaduct / Canyon Trestle!)
    if (pt.y > 0.495) {
      const deckColor =
        archetype === "winter-glacier"
          ? 0xe0f2fe
          : archetype === "floating-cloud"
          ? 0xffffff
          : 0x9c5a27;
      const deck = new THREE.Mesh(
        deckGeo,
        new THREE.MeshToonMaterial({ color: deckColor, gradientMap: getEyezmazeToonGradient() })
      );
      deck.position.set(pt.x, pt.y - 0.032, pt.z);
      deck.rotation.y = yaw;
      track.add(deck);

      if (i % 2 === 0) {
        const deckBottomY = pt.y - 0.060;
        if (deckBottomY > 0.468) {
          const pierH = deckBottomY - 0.45;
          const pierColor =
            archetype === "winter-glacier"
              ? 0x7dd3fc
              : archetype === "floating-cloud"
              ? 0x38bdf8
              : 0x703b14;
          const pier = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.075, pierH, 6),
            new THREE.MeshToonMaterial({ color: pierColor, gradientMap: getEyezmazeToonGradient() })
          );
          pier.position.set(pt.x, 0.45 + pierH / 2, pt.z);
          track.add(pier);
        }
      }
    } else {
      const sl = new THREE.Mesh(sleeperGeo, themedSleeperMat);
      sl.position.set(pt.x, pt.y - 0.008, pt.z);
      sl.rotation.y = yaw;
      sl.receiveShadow = true;
      track.add(sl);
    }

    // Volcanic basalt rail gets cute warm amber corner lanterns along the hexagonal bends!
    if (archetype === "volcanic-hotspring" && i % 8 === 0) {
      const sideX = -Math.sin(yaw) * 0.24;
      const sideZ = Math.cos(yaw) * 0.24;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.026, 0.22, 6),
        new THREE.MeshToonMaterial({ color: 0x3f3a4a, gradientMap: getEyezmazeToonGradient() })
      );
      post.position.set(pt.x + sideX, pt.y + 0.11, pt.z + sideZ);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffb74d })
      );
      (bulb.material as THREE.Material).userData = { outlineParameters: { visible: false } };
      bulb.position.set(pt.x + sideX, pt.y + 0.24, pt.z + sideZ);
      track.add(post, bulb);
    }
  }

  return track;
}

export function buildClayTrainLoco3D(): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  chimneyTip: THREE.Vector3;
} {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const redClay = clayMat(0xe11d48, 0.28, 0.52);
  const navyClay = clayMat(0x1e3a8a, 0.34, 0.42);
  const creamClay = clayMat(0xfffbeb, 0.36, 0.32);
  const brass = clayMat(0xfbbf24, 0.22, 0.65);
  const darkMetal = clayMat(0x1e293b, 0.32, 0.48);
  const glowWin = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });

  // Chassis base
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.62), darkMetal);
  chassis.position.set(0, 0.11, 0);
  g.add(chassis);

  // Cute sloped red cowcatcher bumper at front (+Z)
  const bumper = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.16, 4), redClay);
  bumper.rotation.x = Math.PI / 2;
  bumper.rotation.z = Math.PI / 4;
  bumper.position.set(0, 0.08, 0.34);
  g.add(bumper);

  // Glossy cherry-red cylindrical steam boiler (+Z half)
  const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.36, 18), redClay);
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 0.24, 0.12);
  g.add(boiler);

  // Rounded dark smokebox face + brass boiler rings
  const smokeFront = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.138, 0.06, 18), darkMetal);
  smokeFront.rotation.x = Math.PI / 2;
  smokeFront.position.set(0, 0.24, 0.29);
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.015, 8, 20), brass);
  band1.position.set(0, 0.24, 0.2);
  const band2 = band1.clone();
  band2.position.z = 0.04;
  g.add(smokeFront, band1, band2);

  // Warm glowing brass headlamp
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), glowWin);
  lamp.position.set(0, 0.25, 0.33);
  g.add(lamp);

  // Brass steam dome & flared vintage smokestack
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), brass);
  dome.position.set(0, 0.36, 0.08);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.036, 0.19, 12), darkMetal);
  stack.position.set(0, 0.43, 0.23);
  const stackRim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 8, 16), brass);
  stackRim.rotation.x = Math.PI / 2;
  stackRim.position.set(0, 0.52, 0.23);
  g.add(dome, stack, stackRim);

  // Cozy engineer cabin (-Z half) with curved roof & warm glowing windows
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.24), navyClay);
  cab.position.set(0, 0.28, -0.17);
  const cabRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 14, 1, false, 0, Math.PI), creamClay);
  cabRoof.rotation.z = Math.PI / 2;
  cabRoof.rotation.y = Math.PI / 2;
  cabRoof.scale.set(1, 0.52, 1);
  cabRoof.position.set(0, 0.43, -0.17);
  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.11, 0.12), glowWin);
  cabWin.position.set(0, 0.32, -0.17);
  g.add(cab, cabRoof, cabWin);

  // 4 chunky spinning yellow-and-brass toy wheels
  const wheelGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.04, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.048, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const wheelPositions: [number, number, number][] = [
    [-0.145, 0.075, 0.18],
    [0.145, 0.075, 0.18],
    [-0.145, 0.075, -0.15],
    [0.145, 0.075, -0.15],
  ];
  wheelPositions.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, brass);
    const hub = new THREE.Mesh(hubGeo, redClay);
    w.add(hub);
    w.position.set(wx, wy, wz);
    g.add(w);
    wheels.push(w);
  });

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group: g, wheels, chimneyTip: new THREE.Vector3(0, 0.56, 0.23) };
}

export function buildClayTrainCar3D(): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const tealClay = clayMat(0x0ea5e9, 0.3, 0.48);
  const creamClay = clayMat(0xfffbeb, 0.36, 0.32);
  const brass = clayMat(0xfbbf24, 0.24, 0.62);
  const darkMetal = clayMat(0x1e293b, 0.35, 0.45);
  const coralClay = clayMat(0xfb7185, 0.35, 0.4);
  const glowWin = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.68,
    roughness: 0.22,
  });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.07, 0.56), darkMetal);
  chassis.position.set(0, 0.1, 0);
  g.add(chassis);

  // Two-tone vintage travel passenger carriage body
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.5), tealClay);
  lowerBody.position.set(0, 0.19, 0);
  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.13, 0.48), creamClay);
  upperBody.position.set(0, 0.32, 0);
  g.add(lowerBody, upperBody);

  // Warm glowing coach windows along both sides
  [-0.14, 0.0, 0.14].forEach((wz) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.085, 0.09), glowWin);
    win.position.set(0, 0.315, wz);
    g.add(win);
  });

  // Rounded arched carriage roof + miniature coral suitcase strapped on top!
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.52, 14, 1, false, 0, Math.PI), tealClay);
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.set(1, 0.45, 1);
  roof.position.set(0, 0.385, 0);
  const suitcase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.18), coralClay);
  suitcase.position.set(0, 0.47, -0.02);
  suitcase.rotation.y = 0.22;
  g.add(roof, suitcase);

  // 4 chunky spinning wheels
  const wheelGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.04, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPositions: [number, number, number][] = [
    [-0.14, 0.068, 0.16],
    [0.14, 0.068, 0.16],
    [-0.14, 0.068, -0.16],
    [0.14, 0.068, -0.16],
  ];
  wheelPositions.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, brass);
    w.position.set(wx, wy, wz);
    g.add(w);
    wheels.push(w);
  });

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group: g, wheels };
}

/**
 * =========================================================================
 * 6b. TRUE AI COMPOSABLE 3D SCULPTURE RENDERER (EYEZMAZE Cel-Ink Style!)
 * Converts any AI-generated or chat-iterated AiSculpturePart[] blueprint
 * into a clean, collision-safe, grounded 3D miniature with ink outlines!
 * =========================================================================
 */
export function buildAiSculpture3D(parts: AiSculpturePart[]): THREE.Group {
  const root = new THREE.Group();
  const inner = new THREE.Group();

  parts.forEach((pt) => {
    let geo: THREE.BufferGeometry;
    const a = pt.args || [0.3];
    switch (pt.shape) {
      case "box":
        geo = new THREE.BoxGeometry(a[0] || 0.3, a[1] || 0.3, a[2] || 0.3);
        break;
      case "sphere":
        geo = new THREE.SphereGeometry(a[0] || 0.2, 16, 12);
        break;
      case "cylinder":
        geo = new THREE.CylinderGeometry(
          a[0] || 0.2,
          a[1] || a[0] || 0.2,
          a[2] || 0.4,
          Math.max(5, Math.min(20, Math.round(a[3] || 12)))
        );
        break;
      case "cone":
        geo = new THREE.ConeGeometry(
          a[0] || 0.25,
          a[1] || 0.5,
          Math.max(4, Math.min(20, Math.round(a[2] || 10)))
        );
        break;
      case "torus":
        geo = new THREE.TorusGeometry(a[0] || 0.25, a[1] || 0.05, 8, 18);
        break;
      case "capsule":
        geo = new THREE.CapsuleGeometry(a[0] || 0.1, a[1] || 0.24, 8, 12);
        break;
      case "rock":
        geo = new THREE.DodecahedronGeometry(a[0] || 0.35, 0);
        break;
      case "arch":
        geo = new THREE.TorusGeometry(
          a[0] || 0.32,
          a[1] || 0.08,
          10,
          18,
          Math.max(0.4, Math.min(Math.PI * 2, a[2] || Math.PI))
        );
        break;
      case "pyramid":
        geo = new THREE.ConeGeometry(a[0] || 0.35, a[1] || 0.55, 4);
        geo.rotateY(Math.PI / 4);
        break;
      case "dome":
        geo = new THREE.SphereGeometry(a[0] || 0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2);
        if (a[1] && a[1] !== 1) geo.scale(1, a[1], 1);
        break;
      case "ring":
        geo = new THREE.RingGeometry(a[0] || 0.22, a[1] || 0.34, 24);
        geo.rotateX(-Math.PI / 2);
        break;
      default:
        geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    }

    const mat = new THREE.MeshToonMaterial({
      color: new THREE.Color(pt.color || "#e2e8f0"),
      gradientMap: getEyezmazeToonGradient(),
      emissive: pt.emissive ? new THREE.Color(pt.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: pt.emissive ? 0.72 : 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pt.pos[0] || 0, pt.pos[1] || 0, pt.pos[2] || 0);
    if (pt.rot) mesh.rotation.set(pt.rot[0] || 0, pt.rot[1] || 0, pt.rot[2] || 0);
    if (pt.scale) mesh.scale.set(pt.scale[0] || 1, pt.scale[1] || 1, pt.scale[2] || 1);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    inner.add(mesh);
  });

  // Normalize footprint & ground cleanly at y=0 so AI sculptures NEVER clip out of their island slot!
  const box = new THREE.Box3().setFromObject(inner);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const horizMax = Math.max(size.x, size.z, 0.4);
  const vertMax = Math.max(size.y, 0.4);
  const fitScale = Math.min(1.18 / horizMax, 1.48 / vertMax, 1.25);
  inner.scale.setScalar(fitScale);
  inner.position.set(-center.x * fitScale, -box.min.y * fitScale, -center.z * fitScale);
  root.add(inner);

  applyEyezmazeToonStyle(root, 0.0032);
  return root;
}

/**
 * =========================================================================
 * 7. PARAMETRIC & AI PHOTO-TO-3D ASSET GENERATOR
 * Renders true AI-sculpted AiSculpturePart[] blueprints when present,
 * falling back cleanly to the parametric sculpted catalog for older trips!
 * =========================================================================
 */
export function buildCustomRecipeAsset3D(recipe: ProceduralAssetRecipe): THREE.Group {
  if (recipe.aiParts && recipe.aiParts.length > 0) {
    return buildAiSculpture3D(recipe.aiParts);
  }
  const g = new THREE.Group();
  const c1 = new THREE.Color(recipe.primaryColor || "#f59e0b").getHex();
  const c2 = new THREE.Color(recipe.secondaryColor || "#38bdf8").getHex();
  const c3 = new THREE.Color(recipe.accentColor || "#fb7185").getHex();

  const mat1 = clayMat(c1, 0.34, 0.42);
  const mat2 = clayMat(c2, 0.38, 0.34);
  const mat3 = clayMat(c3, 0.32, 0.46);
  const cream = clayMat(0xfffbeb, 0.42, 0.24);
  const wood = clayMat(0x92400e, 0.68, 0.14);
  const glow = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.1, 18), cream);
  plinth.position.y = 0.05;
  g.add(plinth);

  switch (recipe.kind) {
    case "city-skyline": {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.38, 0.36), mat1);
      b1.position.set(-0.14, 0.76, -0.06);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.98, 0.32), mat2);
      b2.position.set(0.24, 0.56, 0.14);
      const b3 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.28), mat3);
      b3.position.set(-0.24, 0.43, 0.26);
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.32, 8), cream);
      spire.position.set(-0.14, 1.6, -0.06);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), glow);
      beacon.position.set(-0.14, 1.78, -0.06);
      // Warm glowing window bands
      [0.45, 0.75, 1.05, 1.3].forEach((wy) => {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.375, 0.08, 0.22), glow);
        w.position.set(-0.14, wy, -0.06);
        g.add(w);
      });
      g.add(b1, b2, b3, spire, beacon);
      break;
    }

    case "tower-spire": {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.44, 0.56, 8), mat1);
      base.position.y = 0.36;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 0.85, 8), mat2);
      shaft.position.y = 0.96;
      const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.14, 16), mat3);
      deck.position.y = 1.24;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.032, 8, 20), glow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.24;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.52, 8), mat1);
      tip.position.y = 1.62;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), glow);
      orb.position.y = 1.9;
      g.add(base, shaft, deck, ring, tip, orb);
      break;
    }

    case "ferris-wheel": {
      // A-frame support legs
      [-0.22, 0.22].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.92, 8), cream);
        leg.position.set(lx, 0.5, 0);
        leg.rotation.z = lx > 0 ? 0.24 : -0.24;
        g.add(leg);
      });
      const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.038, 10, 28), mat1);
      wheelRing.position.set(0, 1.02, 0);
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), glow);
      hub.position.set(0, 1.02, 0);
      g.add(wheelRing, hub);
      const podMats = [mat1, mat2, mat3, glow];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.12, 6), cream);
        spoke.position.set(0, 1.02, 0);
        spoke.rotation.z = a;
        const pod = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), podMats[i % podMats.length]);
        pod.position.set(Math.cos(a) * 0.56, 1.02 + Math.sin(a) * 0.56, 0.04);
        g.add(spoke, pod);
      }
      break;
    }

    case "food-stall": {
      const counter = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.34, 0.52), wood);
      counter.position.y = 0.25;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.42), cream);
      body.position.set(0, 0.52, -0.04);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.66), mat1);
      awning.position.set(0, 0.84, 0.04);
      awning.rotation.x = 0.16;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.08, 0.24), mat3);
      stripe.position.set(0, 0.86, 0.24);
      stripe.rotation.x = 0.16;
      // 3 glowing hanging lanterns
      [-0.28, 0, 0.28].forEach((lx) => {
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), glow);
        lan.position.set(lx, 0.68, 0.3);
        g.add(lan);
      });
      g.add(counter, body, awning, stripe);
      break;
    }

    case "alpine-chalet": {
      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.05, 14), mat2);
      peak.position.set(-0.14, 0.58, -0.14);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.46, 14), cream);
      cap.position.set(-0.14, 0.88, -0.14);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.42), wood);
      cabin.position.set(0.24, 0.26, 0.22);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.28, 4), mat1);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(0.24, 0.56, 0.22);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.44), glow);
      win.position.set(0.24, 0.28, 0.22);
      g.add(peak, cap, cabin, roof, win);
      break;
    }

    case "camp-outdoor": {
      // Cozy A-frame glamping tent in photo colors
      const tent = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.64, 4), mat1);
      tent.rotation.y = Math.PI / 4;
      tent.position.set(-0.12, 0.4, 0.04);
      const door = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 3), glow);
      door.position.set(-0.12, 0.26, 0.24);
      // Pine tree in photo secondary/green tone
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.28, 8), wood);
      trunk.position.set(0.36, 0.2, -0.14);
      const pine1 = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.48, 12), mat2);
      pine1.position.set(0.36, 0.48, -0.14);
      const pine2 = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.38, 12), mat2);
      pine2.position.set(0.36, 0.72, -0.14);
      // Campfire ember
      const fire = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), glow);
      fire.position.set(0.22, 0.16, 0.32);
      g.add(tent, door, trunk, pine1, pine2, fire);
      break;
    }

    case "pagoda-eave": {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.68), cream);
      base.position.y = 0.26;
      const eave1 = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.3, 6), mat1);
      eave1.position.y = 0.56;
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.34, 6), mat2);
      mid.position.y = 0.82;
      const eave2 = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.28, 6), mat1);
      eave2.position.y = 1.08;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), glow);
      finial.position.y = 1.28;
      g.add(base, eave1, mid, eave2, finial);
      break;
    }

    case "sakura-shrine": {
      // Torii gate + fluffy blossom tree in photo colors
      [-0.22, 0.22].forEach((tx) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.66, 8), mat1);
        post.position.set(tx, 0.4, 0.14);
        g.add(post);
      });
      const beam1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.085, 0.1), mat1);
      beam1.position.set(0, 0.74, 0.14);
      const beam2 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.08), mat1);
      beam2.position.set(0, 0.6, 0.14);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.46, 8), wood);
      trunk.position.set(0.32, 0.3, -0.22);
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), mat3);
      canopy.position.set(0.32, 0.68, -0.22);
      const puff2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), mat3);
      puff2.position.set(0.12, 0.58, -0.28);
      g.add(beam1, beam2, trunk, canopy, puff2);
      break;
    }

    case "bridge-canal": {
      const canal = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.06, 20), mat2);
      canal.position.y = 0.11;
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 10, 20, Math.PI), cream);
      arch.position.set(0, 0.14, 0.08);
      const house = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.52, 0.36), mat1);
      house.position.set(-0.28, 0.38, -0.22);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 4), mat3);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(-0.28, 0.76, -0.22);
      g.add(canal, arch, house, roof);
      break;
    }

    case "coastal-villa": {
      const house = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.5), cream);
      house.position.set(-0.1, 0.34, -0.04);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        mat2
      );
      dome.position.set(-0.1, 0.58, -0.04);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.24), mat3);
      awning.position.set(-0.1, 0.44, 0.28);
      awning.rotation.x = 0.22;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.62, 8), wood);
      trunk.position.set(0.36, 0.36, 0.14);
      trunk.rotation.z = -0.18;
      const frond = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat1);
      frond.scale.set(1.3, 0.45, 1.3);
      frond.position.set(0.42, 0.68, 0.14);
      g.add(house, dome, awning, trunk, frond);
      break;
    }

    case "lighthouse-bay": {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.28, 1.05, 16), cream);
      tower.position.y = 0.6;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.28, 16), mat1);
      stripe.position.y = 0.62;
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 14), glow);
      lamp.position.y = 1.2;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.26, 14), mat1);
      roof.position.y = 1.4;
      g.add(tower, stripe, lamp, roof);
      break;
    }

    case "volcano-crater": {
      const basalt = clayMat(0x475569, 0.56, 0.22);
      const lava = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      });
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.66, 0.98, 18), basalt);
      cone.position.y = 0.56;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 10, 18), basalt);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 1.04;
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), lava);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 1.03;
      const puff1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), cream);
      puff1.position.set(0.06, 1.32, -0.04);
      const puff2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat3);
      puff2.position.set(-0.08, 1.52, 0.06);
      g.add(cone, rim, pool, puff1, puff2);
      break;
    }

    case "castle-europe": {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.58, 0.56), cream);
      wall.position.y = 0.36;
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.58), wood);
      gate.position.y = 0.22;
      [
        [-0.32, -0.22, 0.92, mat1],
        [0.32, -0.22, 0.82, mat2],
        [0.0, -0.1, 1.12, mat1],
      ].forEach(([tx, tz, th, rMat]) => {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.16, th as number, 14),
          cream
        );
        cyl.position.set(tx as number, 0.08 + (th as number) / 2, tz as number);
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.18, 0.36, 14),
          rMat as THREE.Material
        );
        cone.position.set(tx as number, 0.08 + (th as number) + 0.18, tz as number);
        g.add(cyl, cone);
      });
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.02), mat3);
      flag.position.set(0.08, 1.62, -0.1);
      g.add(wall, gate, flag);
      break;
    }

    case "windmill-meadow": {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.98, 14), cream);
      tower.position.y = 0.56;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.3, 14), mat1);
      cap.position.y = 1.18;
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat3);
      hub.position.set(0, 0.94, 0.22);
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.025), wood);
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        blade.position.set(Math.cos(a) * 0.22, 0.94 + Math.sin(a) * 0.22, 0.24);
        blade.rotation.z = a - Math.PI / 2;
        g.add(blade);
      }
      // Meadow tulip dots
      [-0.36, 0.34, 0.18].forEach((fx, idx) => {
        const fl = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 10, 8),
          idx % 2 === 0 ? mat3 : mat2
        );
        fl.position.set(fx, 0.14, 0.28 - idx * 0.1);
        g.add(fl);
      });
      g.add(tower, cap, hub);
      break;
    }

    case "arch-canyon": {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.14, 12, 22, Math.PI), mat1);
      arch.position.set(0, 0.12, 0);
      arch.scale.set(1.05, 1.32, 0.9);
      const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.42, 10), mat1);
      pillarL.position.set(-0.46, 0.26, 0);
      const pillarR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.42, 10), mat1);
      pillarR.position.set(0.46, 0.26, 0);
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), mat2);
      boulder.position.set(0.28, 0.18, 0.3);
      g.add(arch, pillarL, pillarR, boulder);
      break;
    }

    case "bookstore-cafe": {
      const shop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.56), mat1);
      shop.position.set(-0.08, 0.42, -0.06);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.62), cream);
      roof.position.set(-0.08, 0.78, -0.06);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.58), glow);
      win.position.set(-0.08, 0.34, -0.06);
      const awning = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.26), mat3);
      awning.position.set(-0.08, 0.54, 0.28);
      awning.rotation.x = 0.24;
      // Cute patio umbrella beside cafe
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 8), wood);
      pole.position.set(0.38, 0.28, 0.22);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.14, 10), mat2);
      umb.position.set(0.38, 0.5, 0.22);
      g.add(shop, roof, win, awning, pole, umb);
      break;
    }

    case "hot-spring-onsen": {
      const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.22, 16), wood);
      tub.position.set(0.08, 0.18, 0.12);
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(0.37, 0.37, 0.05, 16),
        clayMat(0x2dd4bf, 0.16, 0.8)
      );
      water.position.set(0.08, 0.28, 0.12);
      const fence = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.44, 0.08), wood);
      fence.position.set(0, 0.3, -0.32);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.32), mat1);
      roof.position.set(0, 0.56, -0.26);
      roof.rotation.x = 0.22;
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), glow);
      lantern.position.set(-0.34, 0.44, -0.18);
      const steam = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })
      );
      steam.position.set(0.08, 0.54, 0.12);
      g.add(tub, water, fence, roof, lantern, steam);
      break;
    }

    case "pyramid-monument":
    default: {
      const pyr = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.98, 4), mat1);
      pyr.rotation.y = Math.PI / 4;
      pyr.position.set(-0.06, 0.56, -0.06);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.27, 4), glow);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(-0.06, 0.92, -0.06);
      const pyr2 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 4), mat2);
      pyr2.rotation.y = Math.PI / 4;
      pyr2.position.set(0.34, 0.34, 0.24);
      g.add(pyr, cap, pyr2);
      break;
    }
  }

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

/**
 * =========================================================================
 * 8. UNIFIED PASTEL GLOSSY CLAY SKYSCRAPER, SEAGULLS & NIGHT FIREFLIES
 * Replaces harsh dark low-poly blocks with cohesive Nintendo clay toy warmth!
 * =========================================================================
 */
export function buildClaySkyscraper3D(
  height = 1.48,
  bodyHex = 0x7dd3fc,
  trimHex = 0xfef3c7
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = clayMat(bodyHex, 0.34, 0.42);
  const trimMat = clayMat(trimHex, 0.4, 0.25);
  const roofMat = clayMat(0x38bdf8, 0.3, 0.48);
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    roughness: 0.22,
  });

  // Base plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.48), trimMat);
  base.position.y = 0.07;
  g.add(base);

  // Main rounded-look pastel tower shaft
  const towerH = Math.max(0.7, height - 0.32);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.4, towerH, 0.4), bodyMat);
  tower.position.y = 0.14 + towerH / 2;
  g.add(tower);

  // Warm recessed glowing window rows on all 4 faces
  const floors = Math.max(3, Math.floor(towerH / 0.24));
  for (let i = 0; i < floors; i++) {
    const wy = 0.28 + i * (towerH / floors);
    const bandX = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.085, 0.26), winMat);
    bandX.position.y = wy;
    const bandZ = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.085, 0.415), winMat);
    bandZ.position.y = wy;
    g.add(bandX, bandZ);
  }

  // Crown cornice + cute pastel penthouse + beacon antenna
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.44), trimMat);
  crown.position.y = 0.14 + towerH + 0.04;
  const penthouse = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), roofMat);
  penthouse.position.y = 0.14 + towerH + 0.15;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.24, 8), trimMat);
  mast.position.y = 0.14 + towerH + 0.32;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), winMat);
  tip.position.y = 0.14 + towerH + 0.44;
  g.add(crown, penthouse, mast, tip);

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  return g;
}

export interface SeagullRig {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  orbitR: number;
  orbitY: number;
  speed: number;
  phase: number;
}

export function buildClaySeagull3D(
  orbitR: number,
  orbitY: number,
  speed: number,
  phase: number
): SeagullRig {
  const group = new THREE.Group();
  const whiteMat = clayMat(0xffffff, 0.28, 0.45);
  const beakMat = clayMat(0xf59e0b, 0.35, 0.4);

  // Cute chubby clay seagull body (+Z forward)
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 6, 10), whiteMat);
  body.rotation.x = Math.PI / 2;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.075, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.005, 0.13);
  group.add(body, beak);

  // Flapping left & right wings
  const wingGeo = new THREE.BoxGeometry(0.22, 0.022, 0.085);
  const leftWing = new THREE.Group();
  const lwMesh = new THREE.Mesh(wingGeo, whiteMat);
  lwMesh.position.x = -0.11;
  leftWing.add(lwMesh);
  leftWing.position.set(-0.04, 0.02, 0.01);

  const rightWing = new THREE.Group();
  const rwMesh = new THREE.Mesh(wingGeo, whiteMat);
  rwMesh.position.x = 0.11;
  rightWing.add(rwMesh);
  rightWing.position.set(0.04, 0.02, 0.01);

  group.add(leftWing, rightWing);
  return { group, leftWing, rightWing, orbitR, orbitY, speed, phase };
}

export function buildNightFireflies3D(): {
  group: THREE.Group;
  flies: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const flies: THREE.Mesh[] = [];
  const geo = new THREE.SphereGeometry(0.036, 8, 6);
  const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(geo, mat);
    const ang = (i / 14) * Math.PI * 2;
    const rad = 0.45 + (i % 4) * 0.42;
    m.userData = {
      baseX: Math.cos(ang) * rad,
      baseY: 0.72 + (i % 3) * 0.28,
      baseZ: 0.25 + Math.sin(ang) * rad * 0.75,
      phase: i * 1.13,
    };
    m.position.set(m.userData.baseX, m.userData.baseY, m.userData.baseZ);
    group.add(m);
    flies.push(m);
  }
  group.visible = false;
  return { group, flies };
}

/**
 * =========================================================================
 * 9. TINY-GLADE CONTEXTUAL MICRO-DECORATIONS (Wildflowers, Streetlamps & Pebbles)
 * Automatically blooms in safe open grass margins as island diversity grows!
 * =========================================================================
 */
export function buildContextualMicroDecor3D(opts: {
  hasWildflowers: boolean;
  hasStreetLamps: boolean;
  hasBeachDetails: boolean;
  hasFestiveBunting?: boolean;
  isNightOrSunset: boolean;
}): THREE.Group {
  const g = new THREE.Group();

  if (opts.hasWildflowers) {
    const colors = [0xf472b6, 0xfde047, 0x93c5fd, 0xfda4af, 0xffffff];
    const petalGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const spots: [number, number][] = [
      [-2.42, 1.65],
      [-2.28, 1.82],
      [-0.68, 2.38],
      [-0.52, 2.52],
      [1.62, 2.15],
      [1.75, 2.28],
      [-0.55, 0.92],
      [0.62, 0.85],
    ];
    spots.forEach(([fx, fz], i) => {
      const m = new THREE.Mesh(
        petalGeo,
        new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.45 })
      );
      m.scale.set(1.1, 0.55, 1.1);
      m.position.set(fx, 0.47, fz);
      g.add(m);
    });
  }

  if (opts.hasStreetLamps) {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: opts.isNightOrSunset ? 1.4 : 0.35,
      roughness: 0.2,
    });
    SCENE_LAYOUT.streetLamps.forEach(({ x: lx, z: lz }) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.52, 8), poleMat);
      pole.position.set(lx, 0.71, lz);
      pole.castShadow = true;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), bulbMat);
      bulb.position.set(lx, 0.98, lz);
      g.add(pole, bulb);
    });
  }

  // Secret Recipe / Era-4 3D Reward: EYEZMAZE-style celebratory colorful pennant bunting across the front plaza!
  if (opts.hasFestiveBunting && SCENE_LAYOUT.streetLamps.length >= 2) {
    const [lampA, lampB] = SCENE_LAYOUT.streetLamps;
    // If street lamps aren't unlocked yet, erect two neat wooden banner posts at the collision-verified lamp spots
    if (!opts.hasStreetLamps) {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.65 });
      [lampA, lampB].forEach(({ x: lx, z: lz }) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.54, 8), woodMat);
        post.position.set(lx, 0.72, lz);
        g.add(post);
      });
    }

    const startPt = new THREE.Vector3(lampA.x, 0.96, lampA.z);
    const endPt = new THREE.Vector3(lampB.x, 0.96, lampB.z);
    const midPt = new THREE.Vector3(
      (lampA.x + lampB.x) * 0.5,
      0.89,
      (lampA.z + lampB.z) * 0.5
    );
    const curve = new THREE.QuadraticBezierCurve3(startPt, midPt, endPt);
    const cordGeo = new THREE.TubeGeometry(curve, 18, 0.0085, 6, false);
    const cordMat = new THREE.MeshBasicMaterial({ color: 0x3b2f26 });
    const cord = new THREE.Mesh(cordGeo, cordMat);
    disableOutlineOnObject(cord);
    g.add(cord);

    const pennantColors = [0xff5d73, 0xffd166, 0x38bdf8, 0x84cc16, 0xc084fc, 0xfb923c];
    const flagGeo = new THREE.ConeGeometry(0.052, 0.115, 3);
    const flagCount = 9;
    for (let i = 0; i < flagCount; i++) {
      const t = (i + 0.65) / (flagCount + 0.3);
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const flagMat = new THREE.MeshStandardMaterial({
        color: pennantColors[i % pennantColors.length],
        emissive: opts.isNightOrSunset ? pennantColors[i % pennantColors.length] : 0x000000,
        emissiveIntensity: opts.isNightOrSunset ? 0.35 : 0,
        roughness: 0.4,
      });
      const flag = new THREE.Mesh(flagGeo, flagMat);
      // Point triangle tip downward below the cord
      flag.rotation.z = Math.PI;
      flag.rotation.y = Math.atan2(-tan.z, tan.x);
      flag.scale.set(1.0, 1.0, 0.28);
      flag.position.set(pt.x, pt.y - 0.058, pt.z);
      g.add(flag);
    }
  }

  if (opts.hasBeachDetails) {
    const starMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.4 });
    const pebbleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), starMat);
    star.scale.set(1.2, 0.35, 1.2);
    star.position.set(1.38, 0.46, 3.32);
    const peb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), pebbleMat);
    peb.scale.set(1.3, 0.5, 1.0);
    peb.position.set(-0.92, 0.46, 3.45);
    g.add(star, peb);
  }

  return g;
}

/**
 * =========================================================================
 * 4-AXIS DNA & RECIPE SCENE EVOLUTIONS (Original EYEZMAZE GROW Island Tribute!)
 * 1. Blue Mini Trolley (Stage 2 Camp Railcar — iconic round blue car w/ red antenna!)
 * 2. Bullet Express Train (Stage 4 High-Urban Shinkansen w/ neon light strip!)
 * 3. Waterfall Rainbow Arch (Wilderness / National Parks sky rainbow!)
 * 4. Origami Paper Planes + Dusk/Aurora Sky Lanterns (Story / Campus Memory!)
 * 5. Vintage Red Propeller Biplane w/ Cloud Trail (Voyage / Globe Trotter!)
 * 6. Secret Mini UFO w/ Pulsing Tractor Beam (6/6 Recipes / LV.18 MAX!)
 * =========================================================================
 */

/** Stage 2 Rail Evolution: Classic EYEZMAZE plump sky-blue railcar with bobbing red antenna */
export function buildBlueTrolley3D(): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  chimneyTip: THREE.Vector3 | null;
} {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const skyBlue = clayMat(0x38bdf8, 0.3, 0.5);
  const deepBlue = clayMat(0x0284c7, 0.35, 0.45);
  const windowCream = clayMat(0xe0f2fe, 0.2, 0.65);
  const darkMetal = clayMat(0x1e293b, 0.35, 0.45);
  const redDot = clayMat(0xef4444, 0.25, 0.6);
  const headGlow = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.72,
    roughness: 0.2,
  });

  // Compact chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.42), darkMetal);
  chassis.position.set(0, 0.095, 0);
  g.add(chassis);

  // Cute plump egg-like sky-blue beetle body (just like original GROW Island!)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 12), skyBlue);
  body.scale.set(0.86, 0.78, 1.28);
  body.position.set(0, 0.21, 0);
  g.add(body);

  // Lower trim skirt
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.065, 0.38), deepBlue);
  skirt.position.set(0, 0.145, 0);
  g.add(skirt);

  // Friendly front panoramic windshield (+Z)
  const windshield = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), windowCream);
  windshield.scale.set(0.95, 0.68, 0.55);
  windshield.position.set(0, 0.255, 0.14);
  g.add(windshield);

  // Two cute warm headlights
  [-0.085, 0.085].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), headGlow);
    hl.position.set(hx, 0.175, 0.22);
    g.add(hl);
  });

  // Signature red bobble antenna on roof
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.12, 6), darkMetal);
  rod.position.set(0, 0.39, -0.02);
  const bobble = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), redDot);
  bobble.position.set(0, 0.455, -0.02);
  g.add(rod, bobble);

  // 4 chunky wheels matching railway gauge
  const wheelGeo = new THREE.CylinderGeometry(0.066, 0.066, 0.04, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPositions: [number, number, number][] = [
    [-0.14, 0.066, 0.13],
    [0.14, 0.066, 0.13],
    [-0.14, 0.066, -0.13],
    [0.14, 0.066, -0.13],
  ];
  wheelPositions.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, darkMetal);
    w.position.set(wx, wy, wz);
    g.add(w);
    wheels.push(w);
  });

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group: g, wheels, chimneyTip: null };
}

/** Stage 4 High-Urban Rail Evolution: Sleek EYEZMAZE Shinkansen / Bullet Express Loco */
export function buildBulletExpressLoco3D(isNightOrSunset = false): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  chimneyTip: THREE.Vector3 | null;
} {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const pearlWhite = clayMat(0xf8fafc, 0.24, 0.55);
  const cobalt = clayMat(0x0284c7, 0.28, 0.52);
  const coralStripe = clayMat(0xf43f5e, 0.28, 0.5);
  const darkMetal = clayMat(0x1e293b, 0.34, 0.48);
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x0ea5e9,
    emissiveIntensity: isNightOrSunset ? 0.55 : 0.2,
    roughness: 0.15,
  });
  const neonStrip = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: isNightOrSunset ? 1.55 : 0.65,
    roughness: 0.2,
  });
  const warmWin = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfacc15,
    emissiveIntensity: isNightOrSunset ? 1.2 : 0.55,
    roughness: 0.2,
  });

  // Low aerodynamic bogie chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.06, 0.6), darkMetal);
  chassis.position.set(0, 0.095, -0.02);
  g.add(chassis);

  // Main sleek pearl-white fuselage
  const fuselage = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.22, 0.46), pearlWhite);
  fuselage.position.set(0, 0.22, -0.07);
  g.add(fuselage);

  // Smooth rounded aerodynamic roof
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(0.138, 0.138, 0.46, 14, 1, false, 0, Math.PI),
    pearlWhite
  );
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.set(1, 0.44, 1);
  roof.position.set(0, 0.33, -0.07);
  g.add(roof);

  // Iconic sloped Shinkansen bullet nose (+Z)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.138, 16, 12), pearlWhite);
  nose.scale.set(1.0, 0.96, 1.85);
  nose.position.set(0, 0.205, 0.16);
  g.add(nose);

  // Cobalt nose band & coral speed stripe
  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.286, 0.048, 0.54), cobalt);
  noseStripe.position.set(0, 0.175, -0.01);
  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.288, 0.022, 0.5), coralStripe);
  accent.position.set(0, 0.135, -0.03);
  g.add(noseStripe, accent);

  // Glowing cyan LED speed strip along both flanks
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.292, 0.018, 0.44), neonStrip);
  led.position.set(0, 0.21, -0.05);
  g.add(led);

  // Panoramic wrap-around cockpit visor (+Z)
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10), visorMat);
  visor.scale.set(0.95, 0.56, 0.92);
  visor.position.set(0, 0.275, 0.14);
  g.add(visor);

  // Glowing side windows
  [-0.18, -0.04].forEach((wz) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.288, 0.068, 0.095), warmWin);
    win.position.set(0, 0.275, wz);
    g.add(win);
  });

  // Compact aerodynamic roof fin / pantograph
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 0.12), cobalt);
  fin.position.set(0, 0.4, -0.14);
  g.add(fin);

  // Dual glowing bullet headlights
  [-0.075, 0.075].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), neonStrip);
    hl.position.set(hx, 0.175, 0.36);
    g.add(hl);
  });

  // 4 sleek dark-rimmed wheels
  const wheelGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.04, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPositions: [number, number, number][] = [
    [-0.14, 0.064, 0.16],
    [0.14, 0.064, 0.16],
    [-0.14, 0.064, -0.17],
    [0.14, 0.064, -0.17],
  ];
  wheelPositions.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, darkMetal);
    w.position.set(wx, wy, wz);
    g.add(w);
    wheels.push(w);
  });

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group: g, wheels, chimneyTip: null };
}

/** Matching sleek passenger coach for Stage 4 Bullet Express */
export function buildBulletExpressCar3D(isNightOrSunset = false): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const pearlWhite = clayMat(0xf8fafc, 0.24, 0.55);
  const cobalt = clayMat(0x0284c7, 0.28, 0.52);
  const coralStripe = clayMat(0xf43f5e, 0.28, 0.5);
  const darkMetal = clayMat(0x1e293b, 0.34, 0.48);
  const neonStrip = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: isNightOrSunset ? 1.45 : 0.6,
    roughness: 0.2,
  });
  const warmWin = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfacc15,
    emissiveIntensity: isNightOrSunset ? 1.15 : 0.55,
    roughness: 0.2,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.06, 0.56), darkMetal);
  chassis.position.set(0, 0.095, 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.22, 0.54), pearlWhite);
  body.position.set(0, 0.22, 0);
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(0.138, 0.138, 0.54, 14, 1, false, 0, Math.PI),
    pearlWhite
  );
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.set(1, 0.44, 1);
  roof.position.set(0, 0.33, 0);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.048, 0.545), cobalt);
  stripe.position.set(0, 0.175, 0);
  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.287, 0.02, 0.545), coralStripe);
  accent.position.set(0, 0.135, 0);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.016, 0.52), neonStrip);
  led.position.set(0, 0.21, 0);
  g.add(chassis, body, roof, stripe, accent, led);

  [-0.16, 0.0, 0.16].forEach((wz) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.286, 0.068, 0.105), warmWin);
    win.position.set(0, 0.275, wz);
    g.add(win);
  });

  const wheelGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.04, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPositions: [number, number, number][] = [
    [-0.14, 0.064, 0.16],
    [0.14, 0.064, 0.16],
    [-0.14, 0.064, -0.16],
    [0.14, 0.064, -0.16],
  ];
  wheelPositions.forEach(([wx, wy, wz]) => {
    const w = new THREE.Mesh(wheelGeo, darkMetal);
    w.position.set(wx, wy, wz);
    g.add(w);
    wheels.push(w);
  });

  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group: g, wheels };
}

/** Wilderness / National Parks Evolution: Soft Studio-Ghibli Pastel Rainbow Arch behind the peak */
export function buildWaterfallRainbow3D(): THREE.Group {
  const g = new THREE.Group();
  const bands: [number, number][] = [
    [1.82, 0xff6b8b],
    [1.75, 0xffb347],
    [1.68, 0xfde047],
    [1.61, 0x4ade80],
    [1.54, 0x38bdf8],
  ];
  bands.forEach(([r, col]) => {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.038, 8, 36, Math.PI),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      })
    );
    g.add(arc);
  });

  // Soft tiny cloud puffs cradling both ends of the rainbow
  const puffMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  [-1.68, 1.68].forEach((ex) => {
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), puffMat);
    p1.scale.set(1.3, 0.75, 0.85);
    p1.position.set(ex, 0.02, 0);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), puffMat);
    p2.position.set(ex + (ex > 0 ? 0.15 : -0.15), -0.02, 0.04);
    g.add(p1, p2);
  });

  disableOutlineOnObject(g);
  return g;
}

/** Story / Campus Memory Evolution: Gliding Origami Paper Planes + Dusk/Aurora Floating Sky Lanterns */
export function buildPaperPlanesAndLanterns3D(isNightOrSunset: boolean): {
  group: THREE.Group;
  planes: THREE.Group[];
  lanterns: THREE.Group[];
} {
  const group = new THREE.Group();
  const planes: THREE.Group[] = [];
  const lanterns: THREE.Group[] = [];

  const paperMat = clayMat(0xfffef7, 0.4, 0.2);
  const accentCols = [0xf472b6, 0x38bdf8, 0xfbbf24];

  for (let i = 0; i < 3; i++) {
    const pg = new THREE.Group();
    // Folded origami dart wing (+Z forward)
    const wingGeo = new THREE.ConeGeometry(0.13, 0.34, 3);
    wingGeo.rotateX(Math.PI / 2);
    const wing = new THREE.Mesh(wingGeo, paperMat);
    wing.scale.set(1.25, 0.24, 1.0);
    const keel = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.055, 0.24),
      clayMat(accentCols[i % accentCols.length], 0.35, 0.25)
    );
    keel.position.set(0, -0.02, -0.02);
    pg.add(wing, keel);
    group.add(pg);
    planes.push(pg);
  }

  // Warm glowing paper sky lanterns (shown in sunset & aurora skies!)
  const lanternShellMat = new THREE.MeshBasicMaterial({
    color: 0xfdba74,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  const lanternCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const lg = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.048, 0.135, 10), lanternShellMat);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), lanternCoreMat);
    core.position.y = -0.025;
    lg.add(shell, core);
    disableOutlineOnObject(lg);
    lg.visible = isNightOrSunset;
    group.add(lg);
    lanterns.push(lg);
  }

  return { group, planes, lanterns };
}

/** Voyage / Globe-Trotter Evolution: Cute EYEZMAZE Vintage Red-and-Cream Propeller Biplane */
export function buildPropellerPlane3D(): {
  group: THREE.Group;
  planeRoot: THREE.Group;
  propeller: THREE.Object3D;
  puffs: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const planeRoot = new THREE.Group();

  const redBody = clayMat(0xef4444, 0.26, 0.52);
  const creamWing = clayMat(0xfffbeb, 0.34, 0.35);
  const sunnyYellow = clayMat(0xfde047, 0.3, 0.42);
  const darkMetal = clayMat(0x334155, 0.35, 0.48);

  // Plump fuselage (+Z nose)
  const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.34, 8, 14), redBody);
  fuselage.rotation.x = Math.PI / 2;
  planeRoot.add(fuselage);

  // Double biplane wings
  const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.028, 0.15), creamWing);
  lowerWing.position.set(0, -0.03, 0.06);
  const upperWing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.028, 0.15), creamWing);
  upperWing.position.set(0, 0.135, 0.08);
  planeRoot.add(lowerWing, upperWing);

  // Wing struts
  [-0.22, 0.22].forEach((sx) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.165, 6), darkMetal);
    strut.position.set(sx, 0.052, 0.07);
    planeRoot.add(strut);
  });

  // Tail fin & stabilizer
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.15, 0.12), sunnyYellow);
  tailFin.position.set(0, 0.09, -0.22);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.024, 0.09), creamWing);
  tailWing.position.set(0, 0.03, -0.22);
  planeRoot.add(tailFin, tailWing);

  // Tiny Onky pilot peeking out of open cockpit!
  const pilotHead = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), sunnyYellow);
  pilotHead.position.set(0, 0.105, -0.03);
  planeRoot.add(pilotHead);

  // Front spinning propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, 0.295);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), sunnyYellow);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.028, 0.014), darkMetal);
  propeller.add(hub, blade);
  planeRoot.add(propeller);

  planeRoot.scale.setScalar(0.82);
  group.add(planeRoot);

  // 5 trailing cloud puffs in world space inside `group`
  const puffs: THREE.Mesh[] = [];
  const puffGeo = new THREE.SphereGeometry(0.072, 8, 6);
  for (let i = 0; i < 5; i++) {
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: Math.max(0.16, 0.62 - i * 0.1),
      depthWrite: false,
    });
    const puff = new THREE.Mesh(puffGeo, pMat);
    disableOutlineOnObject(puff);
    group.add(puff);
    puffs.push(puff);
  }

  return { group, planeRoot, propeller, puffs };
}

/** 6/6 Secret Recipe / LV.18 MAX Evolution: EYEZMAZE Classic Mini UFO Tribute ("Congratu-Alien-s!") */
export function buildMiniUfo3D(): {
  group: THREE.Group;
  ring: THREE.Group;
  beam: THREE.Mesh;
} {
  const group = new THREE.Group();

  const silverHull = clayMat(0xe2e8f0, 0.22, 0.6);
  const mintTrim = clayMat(0x34d399, 0.28, 0.5);
  const alienGreen = clayMat(0xa3e635, 0.3, 0.45);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.52,
    roughness: 0.12,
  });

  // Main saucer disc
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 12), silverHull);
  hull.scale.set(1.0, 0.32, 1.0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.052, 10, 24), mintTrim);
  rim.rotation.x = Math.PI / 2;
  group.add(hull, rim);

  // Cute tiny lime-green chibi Onky alien inside the cockpit dome!
  const alien = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 10), alienGreen);
  alien.position.set(0, 0.14, 0);
  group.add(alien);

  // Translucent cyan glass dome (no black outline!)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    domeMat
  );
  dome.position.set(0, 0.06, 0);
  disableOutlineOnObject(dome);
  group.add(dome);

  // Spinning colorful pastel rim lights
  const ring = new THREE.Group();
  const lightCols = [0xfef08a, 0xf472b6, 0x38bdf8, 0xa3e635, 0xfb923c, 0xc084fc];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 8, 6),
      new THREE.MeshBasicMaterial({ color: lightCols[i] })
    );
    bulb.position.set(Math.cos(a) * 0.41, 0.01, Math.sin(a) * 0.41);
    ring.add(bulb);
  }
  group.add(ring);

  // Soft pulsing translucent mint-cyan tractor beam below saucer
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.62, 1.45, 18, 1, true), beamMat);
  beam.position.set(0, -0.82, 0);
  disableOutlineOnObject(beam);
  group.add(beam);

  return { group, ring, beam };
}

/**
 * Outer Satellite Showcase Islet Pedestal (`islet-1`..`islet-4`, slots #15..#18):
 * Materializes smoothly around the main island when >14 trips are placed (or user chooses an islet slot).
 * Top surface sits cleanly at local `y = 0` so any 3D travel landmark sits flush right on top!
 */
export function buildSatelliteShowcaseIslet3D(archetype: IslandArchetype): THREE.Group {
  const g = new THREE.Group();
  const bp = getIslandBlueprint(archetype);

  const isSky = bp.surroundings === "sky";
  const isDesert = bp.surroundings === "desert";
  const isGlacier = archetype === "winter-glacier";
  const isVolcanic = archetype === "volcanic-hotspring";

  const topColor = isGlacier
    ? 0xf8fafc
    : isDesert
    ? 0xfde68a
    : isVolcanic
    ? 0x84cc16
    : isSky
    ? 0x7ee078
    : 0x8cd61e;

  const baseColor = isGlacier
    ? 0x7dd3fc
    : isDesert
    ? 0xd97706
    : isVolcanic
    ? 0x475569
    : isSky
    ? 0xb89f86
    : 0xa97c50;

  const topMat = clayMat(topColor, 0.45, 0.25);
  const baseMat = clayMat(baseColor, 0.55, 0.2);

  // Flat lush showcase turf cap (top flush at y = 0.0!)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.88, 0.16, 18), topMat);
  cap.position.y = -0.08;
  g.add(cap);

  if (isSky) {
    // Floating rock spire + glowing cyan levitation crystal underneath!
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.25, 10), baseMat);
    cone.rotation.x = Math.PI;
    cone.position.y = -0.76;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.55,
        roughness: 0.2,
      })
    );
    crystal.scale.set(0.8, 1.4, 0.8);
    crystal.position.y = -1.48;
    g.add(cone, crystal);
  } else if (isDesert) {
    // Chunky terracotta mesa pedestal resting cleanly on the desert dunes
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 1.02, 0.62, 12), baseMat);
    plinth.position.y = -0.46;
    g.add(plinth);
  } else {
    // Ocean / lake / glacier mini-island cliff plunging cleanly below waterline + cute foam ring!
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.98, 0.72, 14), baseMat);
    cliff.position.y = -0.5;
    g.add(cliff);

    const foam = new THREE.Mesh(
      new THREE.RingGeometry(0.92, 1.18, 22),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = -0.58;
    disableOutlineOnObject(foam);
    g.add(foam);
  }

  return g;
}
