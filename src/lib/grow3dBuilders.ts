import * as THREE from "three";
import {
  ARCHETYPE_META,
  ClayLandmarkId,
  ComboId,
  IslandArchetype,
  ProceduralAssetRecipe,
  SecretEndingId,
} from "@/types/footprint";
import { SCENE_LAYOUT } from "./collisionRules";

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
  const x = Math.cos(angle) * 2.42;
  const z = 0.24 + Math.sin(angle) * 1.66;
  let y = 0.465;

  // In twin-crescent, smoothly arch UP over the south bay wooden trestle bridge!
  if (archetype === "twin-crescent" && z > 1.05 && Math.abs(x) < 1.38) {
    const t = Math.cos((x / 1.38) * (Math.PI / 2));
    y += 0.22 * t * t;
  }

  return new THREE.Vector3(x, y, z);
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

    // Timber bridge piers reaching cleanly down into the sandy bay floor
    if (i === 2 || i === 5 || i === 9 || i === 12) {
      const pierH = Math.max(0.25, pt.y - 0.05);
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, pierH, 8), darkWoodMat);
      pier.position.set(pt.x, pt.y - 0.04 - pierH / 2, pt.z);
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
  const portals = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.62 });
  const roofGrassMat = new THREE.MeshStandardMaterial({ color: 0x8ad630, roughness: 0.68 });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x090d16 });

  // Exact cliff-face intersection angles on the railway ellipse (rx=2.42, rz=1.66, cz=0.24)
  const portalAngles = [-0.46, -Math.PI + 0.40];

  portalAngles.forEach((ang, idx) => {
    const pt = getRailwayPoint(ang, archetype);
    // Point outward along track direction leaving the mountain
    const outDirAng = idx === 0 ? ang + 0.08 : ang - 0.08;
    const outPt = getRailwayPoint(outDirAng, archetype);
    const yaw = Math.atan2(outPt.x - pt.x, outPt.z - pt.z);

    const p = new THREE.Group();

    // Thick recessed masonry tunnel housing so it reads clearly from every 360° angle
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.36), stoneMat);
    leftWall.position.set(-0.29, 0.22, -0.06);
    leftWall.castShadow = true;

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.36), stoneMat);
    rightWall.position.set(0.29, 0.22, -0.06);
    rightWall.castShadow = true;

    // Thick semicircular stone arch ring
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.29, 0.095, 12, 20, Math.PI),
      trimMat
    );
    arch.position.set(0, 0.26, 0.08);
    arch.castShadow = true;

    // Keystone block at top of arch
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.16), trimMat);
    keystone.position.set(0, 0.56, 0.1);
    keystone.castShadow = true;

    // Rounded grassy hill cap blending the tunnel portal organically into the cliff
    const hillCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      roofGrassMat
    );
    hillCap.scale.set(1.15, 0.55, 1.05);
    hillCap.position.set(0, 0.48, -0.14);

    // Pitch-black recessed tunnel cavern mouth
    const cavityArch = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18, 0, Math.PI), darkMat);
    cavityArch.position.set(0, 0.26, 0.04);
    const cavityBase = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.28), darkMat);
    cavityBase.position.set(0, 0.13, 0.04);
    const cavityBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.32), darkMat);
    cavityBack.position.set(0, 0.26, -0.13);

    p.add(leftWall, rightWall, arch, keystone, hillCap, cavityArch, cavityBase, cavityBack);
    p.position.set(pt.x, 0.45, pt.z);
    p.rotation.y = yaw;
    portals.add(p);
  });

  return portals;
}

/**
 * =========================================================================
 * ARCHETYPE-AWARE HARBOR DOCK PLACEMENT (Zero Clipping Across All 4 Islands!)
 * =========================================================================
 */
export function getDockPlacement(archetype: IslandArchetype): {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
} {
  if (archetype === "twin-crescent") {
    // Fits snugly inside the sheltered V-shaped southern sandy cove mouth
    return { x: 0.0, y: -0.02, z: 3.86, rotY: 0, scale: 0.42 };
  }
  if (archetype === "canyon-terrace") {
    // Flush against the flat southern polygon cliff face
    return { x: 0.0, y: -0.02, z: 4.30, rotY: 0, scale: 0.42 };
  }
  if (archetype === "atoll-ring" || archetype === "floating-cloud") {
    return { x: 0.0, y: -0.02, z: 4.44, rotY: 0, scale: 0.42 };
  }
  if (archetype === "volcanic-hotspring") {
    return { x: 0.0, y: -0.02, z: 4.38, rotY: 0, scale: 0.42 };
  }
  // Classic circular island (R = 4.16..4.36) -> cleanly outside grass edge!
  return { x: 0.0, y: -0.02, z: 4.48, rotY: 0, scale: 0.42 };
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
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.32, 0.28, -0.9).normalize() },
      uShallowColor: { value: new THREE.Color(0x4beaf0) },
      uMidColor: { value: new THREE.Color(0x289ef5) },
      uDeepColor: { value: new THREE.Color(0x1b7de0) },
      uFoamColor: { value: new THREE.Color(0xffffff) },
      uSunColor: { value: new THREE.Color(0xfffbe0) },
      uSkyHorizonColor: { value: new THREE.Color(0xaae8ff) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vGustHeight;

      void main() {
        vec3 pos = position;
        vec2 p = pos.xz;

        // Wind blows gently across the sea toward the island (rhythmic wave-by-wave swells!)
        vec2 windDir = normalize(vec2(-0.68, 0.73));
        vec2 crossDir = vec2(-windDir.y, windDir.x);

        float along = dot(p, windDir);
        float across = dot(p, crossDir);
        float curveBend = sin(across * 0.32 + uTime * 0.45) * 1.15;

        // Primary wind-pushed swell + secondary playful cross-swell
        float g1 = sin((along + curveBend) * 0.78 - uTime * 1.95);
        float g2 = sin((along * 0.55 - across * 0.35) * 1.15 - uTime * 1.45);
        float h = g1 * 0.085 + g2 * 0.035;

        // Gentle wide-horizon curvature beyond r=18 for a crisp, nearly flat horizon
        float dist = length(p);
        float curveDrop = 0.0;
        if (dist > 18.0) {
          float excess = dist - 18.0;
          curveDrop = excess * excess * 0.0042;
        }

        pos.y += h - curveDrop;
        vGustHeight = g1 * 0.5 + 0.5;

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

      varying vec3 vWorldPos;
      varying float vGustHeight;

      void main() {
        vec2 p = vWorldPos.xz;
        float mainDist = length(p);
        float isletDist = length(p - vec2(5.95, -1.15));

        // 1. Cheerful, crystal-clear shallow turquoise lagoon -> vibrant cerulean sea
        float mainShallow = 1.0 - smoothstep(4.2, 6.4, mainDist);
        float isletShallow = 1.0 - smoothstep(0.78, 2.05, isletDist);
        float shallowMask = clamp(max(mainShallow, isletShallow), 0.0, 1.0);

        float midFade = 1.0 - smoothstep(6.0, 26.0, mainDist);
        vec3 col = mix(uDeepColor, uMidColor, midFade);
        col = mix(col, uShallowColor, shallowMask * 0.85);

        // 2. Cute Wind-Swept Rolling Wave Gusts ("随着风一股一股拍打过来")
        vec2 windDir = normalize(vec2(-0.68, 0.73));
        vec2 crossDir = vec2(-windDir.y, windDir.x);

        float along = dot(p, windDir);
        float across = dot(p, crossDir);
        float bend = sin(across * 0.32 + uTime * 0.48) * 1.15;

        // Primary gust trains marching smoothly with the wind!
        float gustWave = (along + bend) * 0.62 - uTime * 1.65;
        float gustCrest = sin(gustWave) * 0.5 + 0.5;

        // Cute cel-shaded sunlit turquoise swell band on the front slope of every rolling wind gust!
        float toonBand = smoothstep(0.54, 0.66, gustCrest);
        vec3 brightWaveCol = mix(col, uShallowColor, 0.34);
        col = mix(col, brightWaveCol, toonBand * (1.0 - shallowMask * 0.55) * 0.68);

        // True Curved Crescent Wave-Crest SDF (⌒ cute tapered arcs — ZERO rectangles!)
        float rowCoord = (along + bend) * 0.24 - uTime * 0.32;
        float rowId = floor(rowCoord);
        float vCell = fract(rowCoord) - 0.5;
        float colCoord = across * 0.26 + rowId * 0.53 + sin(rowId * 1.7) * 0.22;
        float colId = floor(colCoord);
        float uCell = fract(colCoord) - 0.5;

        // Per-wavelet playful life-cycle fade so wavelets bloom and dissolve organically with wind gusts
        float seed = fract(sin(dot(vec2(rowId, colId), vec2(12.9898, 78.233))) * 43758.5453);
        float life = 0.55 + 0.45 * sin(uTime * 1.35 + seed * 6.28318);

        // Curved smiling crescent wave-cap: thick in center, smoothly tapering to cute rounded tips!
        float uScaled = uCell * 1.45;
        float taper = clamp(1.0 - uScaled * uScaled * 2.8, 0.0, 1.0);
        float arcDist = abs(vCell + uScaled * uScaled * 0.42 - 0.04);
        float thick = 0.058 * taper * (0.75 + 0.45 * life);
        float crescent1 = (1.0 - smoothstep(thick * 0.55, thick + 0.014, arcDist)) * smoothstep(0.05, 0.25, taper);

        // Tiny companion foam curl trailing right behind the main crescent
        float uScaled2 = (uCell - 0.06) * 2.2;
        float taper2 = clamp(1.0 - uScaled2 * uScaled2 * 3.0, 0.0, 1.0);
        float arcDist2 = abs(vCell - 0.12 + uScaled2 * uScaled2 * 0.32);
        float thick2 = 0.032 * taper2 * life;
        float crescent2 = (1.0 - smoothstep(thick2 * 0.5, thick2 + 0.012, arcDist2)) * smoothstep(0.1, 0.3, taper2);

        // Sparse clean placement (keep ~65% of cells so the sea feels airy, cute & uncluttered!)
        float sparseMask = step(0.32, seed);
        float openSeaMask = smoothstep(5.0, 6.4, mainDist) * (1.0 - smoothstep(15.0, 29.0, mainDist));
        float isletClear = smoothstep(1.15, 1.85, isletDist);
        float windFoam = clamp(crescent1 + crescent2 * 0.75, 0.0, 1.0) * sparseMask * openSeaMask * isletClear;
        col = mix(col, uFoamColor, windFoam * 0.88);

        // 3. Cute Bubbly Scalloped Beach Surf Lapping Wave-by-Wave Against the Island!
        float ang = atan(p.y, p.x);
        // Cute bubbly scalloped coastline wave contour (like hand-drawn storybook surf!)
        float scallop1 = abs(sin(ang * 13.0 + uTime * 0.85)) * 0.11;
        float scallop2 = abs(sin(ang * 9.0 - uTime * 0.7)) * 0.08;
        float dShore = mainDist - scallop1;

        // Wave A: cozy foamy surf collar hugging the beach
        float lapA = 4.24 + sin(uTime * 2.4 + ang * 2.0) * 0.06;
        float shoreCollar = smoothstep(lapA - 0.04, lapA + 0.02, dShore)
                          * (1.0 - smoothstep(lapA + 0.13, lapA + 0.21, dShore));

        // Wave B & C: rhythmic gusting waves washing INWARD/OUTWARD against the shore one after another!
        float p1 = fract(uTime * 0.36);
        float p2 = fract(uTime * 0.36 + 0.5);
        float r1 = 4.98 - p1 * 0.76; // washes IN toward shore!
        float r2 = 4.98 - p2 * 0.76;
        float dScallopB = mainDist - scallop2;
        float surf1 = smoothstep(r1 - 0.04, r1, dScallopB)
                    * (1.0 - smoothstep(r1 + 0.06, r1 + 0.11, dScallopB))
                    * sin(p1 * 3.14159) * 0.88;
        float surf2 = smoothstep(r2 - 0.04, r2, dScallopB)
                    * (1.0 - smoothstep(r2 + 0.06, r2 + 0.11, dScallopB))
                    * sin(p2 * 3.14159) * 0.88;

        // Cute bubbly scalloped surf around the eastern palm mini-islet (5.95, -1.15)
        float iAng = atan(p.y + 1.15, p.x - 5.95);
        float iScallop = abs(sin(iAng * 8.0 + uTime * 1.1)) * 0.055;
        float dIslet = isletDist - iScallop;
        float isletCollar = smoothstep(0.76, 0.82, dIslet) * (1.0 - smoothstep(0.91, 0.98, dIslet));
        float iR = 1.18 - p1 * 0.36;
        float isletWash = smoothstep(iR - 0.03, iR, dIslet)
                        * (1.0 - smoothstep(iR + 0.04, iR + 0.07, dIslet))
                        * sin(p1 * 3.14159) * 0.75;

        float totalShoreFoam = clamp(shoreCollar * 0.95 + surf1 + surf2 + isletCollar * 0.92 + isletWash, 0.0, 1.0);
        col = mix(col, uFoamColor, totalShoreFoam);

        // 4. Gentle Pastel Sunlit Warmth on the Horizon (clean & cute, ZERO harsh metallic glare!)
        vec3 toPoint = normalize(vec3(p.x, 0.0, p.y));
        float sunAlign = clamp(dot(toPoint.xz, normalize(uSunDir.xz)), 0.0, 1.0);
        float softSunGlow = pow(sunAlign, 8.0) * smoothstep(8.0, 26.0, mainDist);
        col = mix(col, uSunColor, softSunGlow * 0.24);

        // Crisp subtle pastel tint right near the distant sea-sky horizon
        float horizonRim = smoothstep(24.0, 44.0, mainDist);
        col = mix(col, uSkyHorizonColor, horizonRim * 0.22);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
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
export function buildIslandTerrain3D(archetype: IslandArchetype): {
  group: THREE.Group;
  foamRing1: THREE.Mesh;
  foamRing2: THREE.Mesh;
  oceanColor: number;
} {
  const meta = ARCHETYPE_META[archetype];
  const group = new THREE.Group();

  const grassMat = new THREE.MeshStandardMaterial({
    color: meta.grassColor,
    roughness: 0.68,
  });
  const grassBrightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(meta.grassColor).offsetHSL(0, 0.04, 0.05),
    roughness: 0.66,
  });
  const cliffMat = new THREE.MeshStandardMaterial({
    color: meta.cliffColor,
    roughness: 0.84,
  });
  const cliffDarkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(meta.cliffColor).offsetHSL(0, 0, -0.06),
    roughness: 0.86,
  });

  // Subtle shoreline foam rings (main organic surf + caustics are rendered by our GLSL ocean shader!)
  const foamMat1 = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
  });
  const foamRing1 = new THREE.Mesh(
    new THREE.RingGeometry(4.30, 4.44, 64),
    foamMat1
  );
  foamRing1.rotation.x = -Math.PI / 2;
  foamRing1.position.y = -0.15;
  group.add(foamRing1);

  const foamMat2 = foamMat1.clone();
  foamMat2.opacity = 0.16;
  const foamRing2 = new THREE.Mesh(
    new THREE.RingGeometry(4.62, 4.72, 64),
    foamMat2
  );
  foamRing2.rotation.x = -Math.PI / 2;
  foamRing2.position.y = -0.16;
  group.add(foamRing2);

  if (archetype === "twin-crescent") {
    // ---- ARCHETYPE B (2025): TWIN CRESCENT LAGOON ISLAND WITH ARCHED SEA BRIDGE ----
    const reef = new THREE.Mesh(
      new THREE.CylinderGeometry(4.75, 5.05, 0.12, 48),
      new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.45,
        roughness: 0.3,
      })
    );
    reef.position.y = -0.22;
    group.add(reef);

    const westCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.85, 3.05, 0.52, 36),
      cliffMat
    );
    westCliff.position.set(-1.45, 0.1, 0.15);
    westCliff.scale.set(0.95, 1, 1.32);
    westCliff.castShadow = true;
    westCliff.receiveShadow = true;
    const westGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(2.82, 2.86, 0.18, 36),
      grassMat
    );
    westGrass.position.set(-1.45, 0.36, 0.15);
    westGrass.scale.set(0.95, 1, 1.32);
    westGrass.receiveShadow = true;

    const eastCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.75, 2.95, 0.52, 36),
      cliffMat
    );
    eastCliff.position.set(1.52, 0.1, 0.1);
    eastCliff.scale.set(0.92, 1, 1.32);
    eastCliff.castShadow = true;
    eastCliff.receiveShadow = true;
    const eastGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(2.72, 2.76, 0.18, 36),
      grassBrightMat
    );
    eastGrass.position.set(1.52, 0.36, 0.1);
    eastGrass.scale.set(0.92, 1, 1.32);
    eastGrass.receiveShadow = true;

    const sandyDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.9, 0.28, 32),
      new THREE.MeshStandardMaterial({ color: 0xf6de9c, roughness: 0.78 })
    );
    sandyDeck.position.set(0.05, 0.14, 1.95);
    sandyDeck.scale.set(1.65, 1, 0.9);
    sandyDeck.receiveShadow = true;

    const northCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.38, 0.58, 36),
      cliffDarkMat
    );
    northCliff.position.set(-0.1, 0.62, -1.55);
    northCliff.scale.set(1.12, 1, 0.72);
    northCliff.castShadow = true;
    const northGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(2.12, 2.16, 0.14, 36),
      grassBrightMat
    );
    northGrass.position.set(-0.1, 0.89, -1.55);
    northGrass.scale.set(1.12, 1, 0.72);
    northGrass.receiveShadow = true;

    // Rail-aligned wooden trestle bridge spanning cleanly over the sandy cove (ZERO train clipping!)
    const trestleBridge = buildRailwayTrestleBridge();

    group.add(
      westCliff,
      westGrass,
      eastCliff,
      eastGrass,
      sandyDeck,
      northCliff,
      northGrass,
      trestleBridge
    );
  } else if (archetype === "canyon-terrace") {
    const baseCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(4.15, 4.38, 0.54, 10),
      cliffMat
    );
    baseCliff.position.y = 0.1;
    baseCliff.castShadow = true;
    baseCliff.receiveShadow = true;
    const baseGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(4.12, 4.16, 0.18, 10),
      grassMat
    );
    baseGrass.position.y = 0.36;
    baseGrass.receiveShadow = true;

    const topCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.12, 2.35, 0.56, 12),
      cliffDarkMat
    );
    topCliff.position.set(-0.1, 0.64, -1.55);
    topCliff.scale.set(1.12, 1, 0.72);
    const topGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.14, 0.14, 12),
      grassBrightMat
    );
    topGrass.position.set(-0.1, 0.9, -1.55);
    topGrass.scale.set(1.12, 1, 0.72);

    group.add(baseCliff, baseGrass, topCliff, topGrass);
  } else if (archetype === "atoll-ring") {
    const mainCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(4.12, 4.34, 0.52, 48),
      cliffMat
    );
    mainCliff.position.y = 0.1;
    mainCliff.castShadow = true;
    const mainGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(4.1, 4.14, 0.18, 48),
      grassMat
    );
    mainGrass.position.y = 0.36;
    mainGrass.receiveShadow = true;

    const northCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.12, 2.35, 0.56, 36),
      cliffDarkMat
    );
    northCliff.position.set(-0.1, 0.62, -1.55);
    northCliff.scale.set(1.12, 1, 0.72);
    const northGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.14, 0.14, 36),
      grassBrightMat
    );
    northGrass.position.set(-0.1, 0.89, -1.55);
    northGrass.scale.set(1.12, 1, 0.72);

    [
      [-5.2, 0.0, -1.8],
      [-4.6, 0.0, 2.9],
      [4.7, 0.0, 3.0],
    ].forEach(([ix, iy, iz]) => {
      const rock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.78, 0.28, 20),
        cliffMat
      );
      rock.position.set(ix, iy - 0.05, iz);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        grassBrightMat
      );
      cap.scale.set(1, 0.45, 1);
      cap.position.set(ix, iy + 0.06, iz);
      group.add(rock, cap);
    });

    group.add(mainCliff, mainGrass, northCliff, northGrass);
  } else if (archetype === "floating-cloud") {
    // ---- ARCHETYPE E: FLOATING CLOUD SKY-ROCK ISLAND (Laputa / GROW Sky Island!) ----
    const mainCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(4.12, 3.65, 0.56, 36),
      cliffMat
    );
    mainCliff.position.y = 0.08;
    mainCliff.castShadow = true;
    mainCliff.receiveShadow = true;

    // Inverted tapered floating rock underbelly spire
    const underSpire = new THREE.Mesh(
      new THREE.ConeGeometry(3.4, 1.35, 18),
      cliffDarkMat
    );
    underSpire.rotation.x = Math.PI;
    underSpire.position.y = -0.82;
    group.add(underSpire);

    const mainGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(4.1, 4.14, 0.18, 40),
      grassMat
    );
    mainGrass.position.y = 0.36;
    mainGrass.receiveShadow = true;

    const northCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.14, 2.34, 0.56, 36),
      cliffDarkMat
    );
    northCliff.position.set(-0.1, 0.62, -1.55);
    northCliff.scale.set(1.12, 1, 0.72);
    northCliff.castShadow = true;
    const northGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(2.12, 2.16, 0.14, 36),
      grassBrightMat
    );
    northGrass.position.set(-0.1, 0.89, -1.55);
    northGrass.scale.set(1.12, 1, 0.72);
    northGrass.receiveShadow = true;

    // Glowing sky-blue crystal clusters embedded around the floating cliff rim
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.16,
      clearcoat: 0.8,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), crystalMat);
      cr.scale.set(0.8, 1.45, 0.8);
      cr.position.set(Math.cos(a) * 3.92, -0.02, Math.sin(a) * 3.92);
      cr.rotation.z = Math.cos(a) * 0.3;
      group.add(cr);
    }

    // Fluffy cloud-collar pillows cradling the floating sky-island!
    const cloudRingMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.22,
    });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      // Leave clean opening around the southern harbor dock
      if (Math.abs(Math.sin(a) - 1) < 0.08 && Math.abs(Math.cos(a)) < 0.25) continue;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.46 + (i % 3) * 0.1, 14, 10),
        cloudRingMat
      );
      puff.scale.set(1.25, 0.62, 1.1);
      puff.position.set(Math.cos(a) * 4.22, -0.14, Math.sin(a) * 4.22);
      group.add(puff);
    }

    // 3 orbiting mini floating sky-pebbles with emerald caps
    [
      [-5.15, 0.55, -2.05, 0.56],
      [-4.9, 0.42, 2.55, 0.48],
      [4.95, 0.62, 2.45, 0.52],
    ].forEach(([ix, iy, iz, ir]) => {
      const rock = new THREE.Mesh(new THREE.ConeGeometry(ir, ir * 1.45, 8), cliffMat);
      rock.rotation.x = Math.PI;
      rock.position.set(ix, iy - ir * 0.65, iz);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(ir * 0.96, ir * 1.02, 0.14, 12),
        grassBrightMat
      );
      cap.position.set(ix, iy + 0.06, iz);
      group.add(rock, cap);
    });

    group.add(mainCliff, mainGrass, northCliff, northGrass);
  } else if (archetype === "volcanic-hotspring") {
    // ---- ARCHETYPE F: MATCHA VOLCANIC BASALT & STEAMING HOT-SPRING ISLAND! ----
    const basaltCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(4.14, 4.38, 0.56, 12),
      cliffMat
    );
    basaltCliff.position.y = 0.09;
    basaltCliff.castShadow = true;
    basaltCliff.receiveShadow = true;

    const matchaGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(4.12, 4.16, 0.18, 12),
      grassMat
    );
    matchaGrass.position.y = 0.36;
    matchaGrass.receiveShadow = true;

    // Sculpted hexagonal basalt rock columns lining the volcanic shoreline!
    const colGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.58, 6);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      if (Math.sin(a) > 0.88 && Math.abs(Math.cos(a)) < 0.28) continue; // Keep dock clear
      const hScale = 0.72 + (i % 3) * 0.24;
      const col = new THREE.Mesh(colGeo, i % 2 === 0 ? cliffDarkMat : cliffMat);
      col.scale.set(1, hScale, 1);
      col.position.set(Math.cos(a) * 4.18, 0.04 + (hScale - 0.8) * 0.14, Math.sin(a) * 4.18);
      col.castShadow = true;
      group.add(col);
    }

    const northCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.14, 2.38, 0.58, 12),
      cliffDarkMat
    );
    northCliff.position.set(-0.1, 0.62, -1.55);
    northCliff.scale.set(1.12, 1, 0.72);
    northCliff.castShadow = true;
    const northGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(2.12, 2.16, 0.14, 12),
      grassBrightMat
    );
    northGrass.position.set(-0.1, 0.89, -1.55);
    northGrass.scale.set(1.12, 1, 0.72);
    northGrass.receiveShadow = true;

    // 2 Steaming Emerald Geothermal Hot-Spring Pools tucked cleanly on SE & SW outer basalt shelves!
    const onsenWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x2dd4bf,
      emissive: 0x0d9488,
      emissiveIntensity: 0.35,
      roughness: 0.12,
      clearcoat: 0.85,
    });
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
    });
    [
      [3.38, 2.55],
      [-3.32, 2.52],
    ].forEach(([ox, oz]) => {
      const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.36, 12), cliffDarkMat);
      shelf.position.set(ox, 0.04, oz);
      shelf.castShadow = true;
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16), onsenWaterMat);
      pool.position.set(ox, 0.22, oz);
      const steam1 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), steamMat);
      steam1.position.set(ox - 0.1, 0.46, oz);
      const steam2 = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), steamMat);
      steam2.position.set(ox + 0.12, 0.62, oz - 0.08);
      group.add(shelf, pool, steam1, steam2);
    });

    group.add(basaltCliff, matchaGrass, northCliff, northGrass);
  } else {
    // ---- ARCHETYPE A (2024): CLASSIC ORIGINAL EYEZMAZE GROW ISLAND (Generous R=4.15!) ----
    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(4.16, 4.36, 0.54, 48),
      cliffMat
    );
    cliff.position.y = 0.1;
    cliff.castShadow = true;
    cliff.receiveShadow = true;

    const ledgeCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.65, 0.36, 20),
      cliffDarkMat
    );
    ledgeCliff.position.set(3.25, 0.02, 2.55);
    ledgeCliff.castShadow = true;
    const ledgeGrass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.58, 0.1, 20),
      grassMat
    );
    ledgeGrass.position.set(3.25, 0.22, 2.55);

    const grass = new THREE.Mesh(
      new THREE.CylinderGeometry(4.14, 4.18, 0.18, 48),
      grassMat
    );
    grass.position.y = 0.36;
    grass.receiveShadow = true;

    const highlandCliff = new THREE.Mesh(
      new THREE.CylinderGeometry(2.14, 2.38, 0.56, 36),
      cliffDarkMat
    );
    highlandCliff.position.set(-0.1, 0.62, -1.55);
    highlandCliff.scale.set(1.12, 1, 0.72);
    highlandCliff.castShadow = true;

    const highlandTop = new THREE.Mesh(
      new THREE.CylinderGeometry(2.12, 2.16, 0.14, 36),
      grassBrightMat
    );
    highlandTop.position.set(-0.1, 0.89, -1.55);
    highlandTop.scale.set(1.12, 1, 0.72);
    highlandTop.receiveShadow = true;

    const cMat1 = new THREE.MeshStandardMaterial({ color: 0x229944, roughness: 0.62 });
    const cMat2 = new THREE.MeshStandardMaterial({ color: 0x1b7d37, roughness: 0.66 });
    [
      [-1.12, 1.06, -2.08, 0.34],
      [-0.68, 1.08, -2.24, 0.4],
      [0.85, 1.08, -2.18, 0.38],
      [1.25, 1.05, -1.92, 0.32],
    ].forEach(([cx, cy, cz, r], i) => {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(r, 16, 12),
        i % 2 === 0 ? cMat1 : cMat2
      );
      bush.scale.set(1.15, 0.72, 1.05);
      bush.position.set(cx, cy, cz);
      bush.castShadow = true;
      group.add(bush);
    });

    group.add(cliff, ledgeCliff, ledgeGrass, grass, highlandCliff, highlandTop);
  }

  return { group, foamRing1, foamRing2, oceanColor: meta.oceanColor };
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

  // Build twin curved metallic rails slightly offset left/right of the centerline
  const leftPts: THREE.Vector3[] = [];
  const rightPts: THREE.Vector3[] = [];
  const segs = 72;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const pt = getRailwayPoint(a, archetype);
    const nextPt = getRailwayPoint(a + 0.02, archetype);
    const dir = nextPt.clone().sub(pt).normalize();
    // Side vector perpendicular to track tangent in XZ plane
    const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
    leftPts.push(pt.clone().addScaledVector(side, 0.11));
    rightPts.push(pt.clone().addScaledVector(side, -0.11));
  }

  const leftRail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPts, true), 96, 0.022, 6, true),
    railMat
  );
  const rightRail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPts, true), 96, 0.022, 6, true),
    railMat
  );
  track.add(leftRail, rightRail);

  // Cute wooden railway sleepers spaced evenly along the exposed track outside the mountain tunnel
  const sleeperGeo = new THREE.BoxGeometry(0.32, 0.024, 0.07);
  const numSleepers = 44;
  for (let i = 0; i < numSleepers; i++) {
    const a = (i / numSleepers) * Math.PI * 2;
    const pt = getRailwayPoint(a, archetype);
    // Skip inside mountain cliff interior & skip over twin-crescent bridge (which already has deck planks)
    if (pt.z < -0.52 && pt.x > -2.15 && pt.x < 2.1) continue;
    if (archetype === "twin-crescent" && pt.z > 1.25 && Math.abs(pt.x) < 1.32) continue;
    const nextPt = getRailwayPoint(a + 0.02, archetype);
    const yaw = Math.atan2(nextPt.x - pt.x, nextPt.z - pt.z);
    const sl = new THREE.Mesh(sleeperGeo, sleeperMat);
    sl.position.set(pt.x, pt.y - 0.008, pt.z);
    sl.rotation.y = yaw;
    sl.receiveShadow = true;
    track.add(sl);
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
 * 7. PARAMETRIC PHOTO-TO-3D CLAY ASSET GENERATOR (12 Sculpted Archetypes!)
 * Dynamically synthesizes a custom 3D glossy clay miniature dyed with the
 * real dominant & accent colors extracted from the user's uploaded photo!
 * =========================================================================
 */
export function buildCustomRecipeAsset3D(recipe: ProceduralAssetRecipe): THREE.Group {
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
