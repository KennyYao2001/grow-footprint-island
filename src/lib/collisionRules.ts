import { BiomeType, IslandArchetype } from "@/types/footprint";

/**
 * =========================================================================
 * SINGLE SOURCE OF TRUTH: 3D COLLISION VOLUMES & HARD NON-CLIPPING RULES
 * Shared by:
 *   1. GrowIsland3D.tsx & grow3dBuilders.ts (live 3D placement + runtime guards)
 *   2. scripts/audit-collisions.mjs (`npm run test:collisions` hard-rule gate)
 * =========================================================================
 */

export interface CylinderVolume {
  kind: "cylinder";
  id: string;
  category: "building" | "mountain" | "water" | "onky" | "prop" | "dock" | "islet";
  x: number;
  z: number;
  minY: number;
  maxY: number;
  radius: number;
}

export interface ConeVolume {
  kind: "cone";
  id: string;
  x: number;
  z: number;
  baseY: number;
  height: number;
  baseRadius: number;
}

export type StaticVolume = CylinderVolume | ConeVolume;

export interface CollisionViolation {
  rule: string;
  archetype: IslandArchetype;
  entityA: string;
  entityB: string;
  clearance: number; // Negative = penetration depth!
  detail: string;
}

export interface CollisionAuditReport {
  passed: boolean;
  totalChecks: number;
  minSafeClearance: number;
  violations: CollisionViolation[];
}

export const RAILWAY_CONFIG = {
  rx: 2.42,
  rz: 1.66,
  centerZ: 0.24,
  trackHalfWidth: 0.17,
  trainHalfWidth: 0.16,
  trainHeight: 0.56,
  /** Hard keep-out radius around exposed railway centerline for resting/dropped Onkys & props */
  onkyClearanceRadius: 0.34,
};

export const SCENE_LAYOUT = {
  // Gondola anchored cleanly on the unobstructed front-right alpine slope (ZERO peak/chalet clipping!)
  gondola: {
    start: { x: 1.28, y: 1.44, z: -0.56 },
    end: { x: 0.62, y: 2.86, z: -0.92 },
    sag: 0.08,
    suitcaseRadius: 0.14,
  },
  // Initial resting spots of the 4 rounded-square clay Onkys — 100% clear of railway & buildings!
  onkyHomeSpots: [
    { id: "onky-hero", x: 0.14, z: 2.42, radius: 0.19 },
    { id: "onky-pink", x: 0.66, z: 2.48, radius: 0.19 },
    { id: "onky-yellow", x: 1.14, z: 2.48, radius: 0.19 },
    { id: "onky-baby", x: 0.90, z: 2.78, radius: 0.14 },
  ],
  // Target spots when Hero Onky runs to visit each biome — 100% clear of railway & buildings!
  onkyBiomeSpots: {
    mountain: [1.08, 0.96, -0.78],
    heritage: [-3.02, 0.45, 1.18],
    city: [2.95, 0.45, 1.62],
    forest: [-0.12, 0.45, 1.18],
    coast: [-0.45, 0.45, 2.72],
    wonder: [-1.58, 0.96, -0.68],
  } as Record<BiomeType, [number, number, number]>,
  // Parachute suitcase landing spot (outside railway corridor)
  parachuteSpot: { x: -1.85, z: 2.15, radius: 0.16 },
  // Rocket launchpad center (cleanly between central pond and south railway)
  rocketPad: { x: 0.0, z: 1.28, radius: 0.36 },
  // Ice-Coconut Slide NE Hot-Spring Tub (cleanly clear of BOTH island shoreline & palm islet!)
  iceTub: { x: 4.65, z: -2.18, radius: 0.44 },
  // Dual-Slot Landmark Showcase secondary positions (audited clear of railway, buildings & Onkys!)
  dualSlots: {
    heritage: { x: -3.05, z: -1.18, radius: 0.36 },
    city: { x: 3.05, z: -1.05, radius: 0.36 },
    coast: { x: 2.74, z: 2.18, radius: 0.36 },
  },
  // Tiny-Glade warm village streetlamps (audited clear of railway, buildings & Onkys!)
  streetLamps: [
    { id: "lamp-west", x: -2.78, z: 1.52, radius: 0.08 },
    { id: "lamp-east", x: 2.68, z: 1.72, radius: 0.08 },
    { id: "lamp-south", x: -0.78, z: 2.88, radius: 0.08 },
  ],
};

/** Exact railway centerline point matching grow3dBuilders.ts */
export function sampleRailwayPoint(
  angle: number,
  archetype: IslandArchetype
): { x: number; y: number; z: number } {
  const x = Math.cos(angle) * RAILWAY_CONFIG.rx;
  const z = RAILWAY_CONFIG.centerZ + Math.sin(angle) * RAILWAY_CONFIG.rz;
  let y = 0.465;
  if (archetype === "twin-crescent" && z > 1.05 && Math.abs(x) < 1.38) {
    const t = Math.cos((x / 1.38) * (Math.PI / 2));
    y += 0.22 * t * t;
  }
  return { x, y, z };
}

export function isInsideTrainTunnel(x: number, z: number): boolean {
  return z < -0.52 && x > -2.2 && x < 2.15;
}

/** Shortest horizontal distance from point (x, z) to the EXPOSED (non-tunnel) railway centerline */
export function distanceToExposedRailway(x: number, z: number): number {
  let minDist = Infinity;
  const samples = 96;
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * Math.PI * 2;
    const rx = Math.cos(a) * RAILWAY_CONFIG.rx;
    const rz = RAILWAY_CONFIG.centerZ + Math.sin(a) * RAILWAY_CONFIG.rz;
    if (isInsideTrainTunnel(rx, rz)) continue;
    const d = Math.hypot(x - rx, z - rz);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

/** Exact 3D clearance from a sphere at (px, py, pz, r) to a vertical cone */
export function sphereVsConeClearance(
  px: number,
  py: number,
  pz: number,
  sphereRadius: number,
  cone: ConeVolume
): number {
  const topY = cone.baseY + cone.height;
  if (py + sphereRadius < cone.baseY) {
    return cone.baseY - (py + sphereRadius);
  }
  if (py - sphereRadius > topY) {
    return py - sphereRadius - topY;
  }
  // Effective cone radius at clamped elevation y
  const clampedY = Math.max(cone.baseY, Math.min(topY, py));
  const frac = (topY - clampedY) / cone.height;
  const coneRadiusAtY = cone.baseRadius * frac;
  const horizDist = Math.hypot(px - cone.x, pz - cone.z);
  return horizDist - (coneRadiusAtY + sphereRadius);
}

/** Exact 3D clearance between two upright cylinders */
export function cylinderVsCylinderClearance(
  a: CylinderVolume,
  b: CylinderVolume
): number {
  // Check vertical separation first
  const vertSep = Math.max(a.minY - b.maxY, b.minY - a.maxY);
  const horizSep = Math.hypot(a.x - b.x, a.z - b.z) - (a.radius + b.radius);
  if (vertSep > 0) return vertSep;
  return horizSep;
}

export function getStaticSceneVolumes(archetype: IslandArchetype): {
  cones: ConeVolume[];
  cylinders: CylinderVolume[];
} {
  const cones: ConeVolume[] = [
    {
      kind: "cone",
      id: "snow-peak-main",
      x: 0.25,
      z: -1.58,
      baseY: 0.96,
      height: 2.15,
      baseRadius: 1.15,
    },
    {
      kind: "cone",
      id: "snow-peak-secondary",
      x: 0.25 - 0.92,
      z: -1.58 + 0.25,
      baseY: 0.96,
      height: 1.38,
      baseRadius: 0.75,
    },
  ];

  const dockZ =
    archetype === "twin-crescent"
      ? 3.86
      : archetype === "canyon-terrace"
      ? 4.3
      : archetype === "atoll-ring" || archetype === "floating-cloud"
      ? 4.44
      : archetype === "volcanic-hotspring"
      ? 4.38
      : 4.48;

  const cylinders: CylinderVolume[] = [
    // Northern Highland
    { kind: "cylinder", id: "chalet", category: "building", x: 1.38, z: -1.35, minY: 0.96, maxY: 1.68, radius: 0.36 },
    { kind: "cylinder", id: "wonder", category: "building", x: -1.48, z: -1.48, minY: 0.96, maxY: 2.25, radius: 0.56 },
    // Heritage (West + Dual-Slot Secondary)
    { kind: "cylinder", id: "heritage", category: "building", x: -3.22, z: 0.08, minY: 0.45, maxY: 2.05, radius: 0.62 },
    { kind: "cylinder", id: "heritage-secondary", category: "building", x: SCENE_LAYOUT.dualSlots.heritage.x, z: SCENE_LAYOUT.dualSlots.heritage.z, minY: 0.45, maxY: 1.65, radius: SCENE_LAYOUT.dualSlots.heritage.radius },
    // City (East + Dual-Slot Secondary)
    { kind: "cylinder", id: "city-main", category: "building", x: 3.22, z: -0.05, minY: 0.45, maxY: 2.3, radius: 0.56 },
    { kind: "cylinder", id: "city-skyA", category: "building", x: 3.42, z: 0.96, minY: 0.45, maxY: 1.85, radius: 0.34 },
    { kind: "cylinder", id: "city-extraTower", category: "building", x: SCENE_LAYOUT.dualSlots.city.x, z: SCENE_LAYOUT.dualSlots.city.z, minY: 0.45, maxY: 2.05, radius: SCENE_LAYOUT.dualSlots.city.radius },
    // Forest (Inner Meadow)
    { kind: "cylinder", id: "pond", category: "water", x: -0.08, z: 0.2, minY: 0.41, maxY: 0.47, radius: 0.64 },
    { kind: "cylinder", id: "tree-pine", category: "prop", x: -1.28, z: 0.28, minY: 0.45, maxY: 1.31, radius: 0.25 },
    { kind: "cylinder", id: "tree-oak", category: "prop", x: 1.32, z: 0.18, minY: 0.45, maxY: 1.27, radius: 0.25 },
    { kind: "cylinder", id: "mushroom-tent", category: "prop", x: -1.12, z: 0.96, minY: 0.45, maxY: 1.15, radius: 0.36 },
    { kind: "cylinder", id: "vinyl-stump", category: "prop", x: 1.18, z: 0.92, minY: 0.45, maxY: 0.98, radius: 0.36 },
    // Coast (South + Dual-Slot Secondary)
    { kind: "cylinder", id: "coast-landmark", category: "building", x: -1.5, z: 2.82, minY: 0.45, maxY: 2.05, radius: 0.58 },
    { kind: "cylinder", id: "coast-secondary", category: "building", x: SCENE_LAYOUT.dualSlots.coast.x, z: SCENE_LAYOUT.dualSlots.coast.z, minY: 0.45, maxY: 1.72, radius: SCENE_LAYOUT.dualSlots.coast.radius },
    { kind: "cylinder", id: "coast-palm", category: "prop", x: -2.35, z: 2.58, minY: 0.45, maxY: 1.4, radius: 0.24 },
    { kind: "cylinder", id: "lighthouse", category: "building", x: 1.96, z: 2.72, minY: 0.45, maxY: 1.75, radius: 0.34 },
    { kind: "cylinder", id: "dock", category: "dock", x: 0.0, z: dockZ, minY: -0.05, maxY: 0.42, radius: 0.38 },
    // Tiny-Glade Village Streetlamps
    ...SCENE_LAYOUT.streetLamps.map((l) => ({
      kind: "cylinder" as const,
      id: l.id,
      category: "prop" as const,
      x: l.x,
      z: l.z,
      minY: 0.45,
      maxY: 1.05,
      radius: l.radius,
    })),
    // Satellite palm islet
    { kind: "cylinder", id: "palm-islet", category: "islet", x: 5.95, z: -1.15, minY: -0.22, maxY: 1.4, radius: 0.85 },
  ];

  return { cones, cylinders };
}

/**
 * HARD-RULE 3D COLLISION AUDIT
 * Exhaustively tests all static volumes, all 4 Onky home & target spots,
 * the railway corridor, the gondola cable path, the ice-coconut slide,
 * and the parachute drop across ALL 4 annual island archetypes!
 */
export function runFullCollisionAudit(): CollisionAuditReport {
  const archetypes: IslandArchetype[] = [
    "classic",
    "twin-crescent",
    "canyon-terrace",
    "atoll-ring",
    "floating-cloud",
    "volcanic-hotspring",
  ];
  const violations: CollisionViolation[] = [];
  let totalChecks = 0;
  let minSafeClearance = Infinity;

  const record = (
    rule: string,
    archetype: IslandArchetype,
    entityA: string,
    entityB: string,
    clearance: number,
    detail: string
  ) => {
    totalChecks++;
    if (clearance < 0) {
      violations.push({ rule, archetype, entityA, entityB, clearance, detail });
    } else if (clearance < minSafeClearance) {
      minSafeClearance = clearance;
    }
  };

  for (const arch of archetypes) {
    const { cones, cylinders } = getStaticSceneVolumes(arch);

    // RULE 1: Static Building/Prop vs Static Building/Prop (zero overlapping structures)
    for (let i = 0; i < cylinders.length; i++) {
      for (let j = i + 1; j < cylinders.length; j++) {
        const a = cylinders[i];
        const b = cylinders[j];
        const c = cylinderVsCylinderClearance(a, b);
        record(
          "STATIC_VS_STATIC",
          arch,
          a.id,
          b.id,
          c,
          `Static volumes overlap by ${Math.abs(c).toFixed(3)}u`
        );
      }
    }

    // RULE 2: Static Buildings & Pond vs Exposed Railway & Train Envelope
    for (const cyl of cylinders) {
      if (cyl.minY >= 0.96) continue; // Elevated on northern highland above railway!
      if (cyl.category === "dock" || cyl.category === "islet") continue;
      const dRail = distanceToExposedRailway(cyl.x, cyl.z);
      const clearance = dRail - (cyl.radius + RAILWAY_CONFIG.trainHalfWidth);
      record(
        "STATIC_VS_RAILWAY",
        arch,
        cyl.id,
        "railway-train-envelope",
        clearance,
        `${cyl.id} is only ${dRail.toFixed(2)}u from exposed rail (needs >= ${(cyl.radius + RAILWAY_CONFIG.trainHalfWidth).toFixed(2)}u)`
      );
    }

    // RULE 3: All 4 Resting Onkys vs Railway Track & Static Buildings/Water
    for (const onky of SCENE_LAYOUT.onkyHomeSpots) {
      const dRail = distanceToExposedRailway(onky.x, onky.z);
      const railClr = dRail - (onky.radius + RAILWAY_CONFIG.trainHalfWidth + 0.06);
      record(
        "ONKY_HOME_VS_RAILWAY",
        arch,
        onky.id,
        "railway-train-envelope",
        railClr,
        `${onky.id} at (${onky.x}, ${onky.z}) is ${dRail.toFixed(2)}u from rail — train hits Onky!`
      );

      const onkyCyl: CylinderVolume = {
        kind: "cylinder",
        id: onky.id,
        category: "onky",
        x: onky.x,
        z: onky.z,
        minY: 0.45,
        maxY: 1.05,
        radius: onky.radius,
      };
      for (const cyl of cylinders) {
        if (cyl.minY >= 0.96) continue;
        const clr = cylinderVsCylinderClearance(onkyCyl, cyl);
        record(
          "ONKY_HOME_VS_STATIC",
          arch,
          onky.id,
          cyl.id,
          clr,
          `${onky.id} clips into ${cyl.id} by ${Math.abs(clr).toFixed(3)}u`
        );
      }
    }

    // RULE 4: All 6 Hero Onky Biome Check-in Spots vs Railway & Buildings
    for (const [bName, [ox, oy, oz]] of Object.entries(SCENE_LAYOUT.onkyBiomeSpots)) {
      if (oy < 0.8) {
        const dRail = distanceToExposedRailway(ox, oz);
        const railClr = dRail - (0.19 + RAILWAY_CONFIG.trainHalfWidth);
        record(
          "ONKY_BIOME_SPOT_VS_RAILWAY",
          arch,
          `spot-${bName}`,
          "railway-train-envelope",
          railClr,
          `Biome spot ${bName} (${ox}, ${oz}) is too close to rail (${dRail.toFixed(2)}u)`
        );
      }
      const spotCyl: CylinderVolume = {
        kind: "cylinder",
        id: `spot-${bName}`,
        category: "onky",
        x: ox,
        z: oz,
        minY: oy,
        maxY: oy + 0.62,
        radius: 0.18,
      };
      for (const cyl of cylinders) {
        const clr = cylinderVsCylinderClearance(spotCyl, cyl);
        record(
          "ONKY_BIOME_SPOT_VS_STATIC",
          arch,
          `spot-${bName}`,
          cyl.id,
          clr,
          `Biome spot ${bName} clips into ${cyl.id}`
        );
      }
    }

    // RULE 5: Suitcase Gondola (50 samples along p in [0, 1]) vs BOTH Snow Mountain Cones & Chalet!
    const { start, end, sag, suitcaseRadius } = SCENE_LAYOUT.gondola;
    for (let s = 0; s <= 50; s++) {
      const p = s / 50;
      const gx = start.x + (end.x - start.x) * p;
      const gy = start.y + (end.y - start.y) * p - Math.sin(p * Math.PI) * sag;
      const gz = start.z + (end.z - start.z) * p;

      for (const cone of cones) {
        const clr = sphereVsConeClearance(gx, gy, gz, suitcaseRadius, cone);
        record(
          "GONDOLA_VS_MOUNTAIN",
          arch,
          `gondola(p=${p.toFixed(2)})`,
          cone.id,
          clr,
          `Gondola at (${gx.toFixed(2)}, ${gy.toFixed(2)}, ${gz.toFixed(2)}) penetrates ${cone.id} by ${Math.abs(clr).toFixed(3)}u`
        );
      }

      // Check against chalet
      const chalet = cylinders.find((c) => c.id === "chalet");
      if (chalet) {
        const gCyl: CylinderVolume = {
          kind: "cylinder",
          id: "gondola",
          category: "prop",
          x: gx,
          z: gz,
          minY: gy - suitcaseRadius,
          maxY: gy + suitcaseRadius,
          radius: suitcaseRadius,
        };
        const clr = cylinderVsCylinderClearance(gCyl, chalet);
        record(
          "GONDOLA_VS_CHALET",
          arch,
          `gondola(p=${p.toFixed(2)})`,
          "chalet",
          clr,
          `Gondola clips chalet at p=${p.toFixed(2)}`
        );
      }
    }

    // RULE 6: Parachute Landing Spot vs Railway & Static Props
    const ps = SCENE_LAYOUT.parachuteSpot;
    const paraRailClr = distanceToExposedRailway(ps.x, ps.z) - (ps.radius + RAILWAY_CONFIG.trainHalfWidth);
    record(
      "PARACHUTE_VS_RAILWAY",
      arch,
      "parachute-landing",
      "railway-train-envelope",
      paraRailClr,
      `Parachute landing (${ps.x}, ${ps.z}) overlaps railway!`
    );

    // RULE 7: Rocket Launchpad vs Snow Mountain, Pond & Railway
    const rp = SCENE_LAYOUT.rocketPad;
    const pond = cylinders.find((c) => c.id === "pond");
    if (pond) {
      const rClr = Math.hypot(rp.x - pond.x, rp.z - pond.z) - (rp.radius + pond.radius);
      record(
        "ROCKET_PAD_VS_POND",
        arch,
        "rocket-pad",
        "pond",
        rClr,
        `Rocket pad overlaps central pond`
      );
    }
    const rocketRailClr = distanceToExposedRailway(rp.x, rp.z) - (rp.radius + RAILWAY_CONFIG.trainHalfWidth);
    record(
      "ROCKET_PAD_VS_RAILWAY",
      arch,
      "rocket-pad",
      "railway-train-envelope",
      rocketRailClr,
      `Rocket pad overlaps railway corridor`
    );

    // RULE 8: Onky-vs-Onky home spot non-overlap
    for (let i = 0; i < SCENE_LAYOUT.onkyHomeSpots.length; i++) {
      for (let j = i + 1; j < SCENE_LAYOUT.onkyHomeSpots.length; j++) {
        const a = SCENE_LAYOUT.onkyHomeSpots[i];
        const b = SCENE_LAYOUT.onkyHomeSpots[j];
        const clr = Math.hypot(a.x - b.x, a.z - b.z) - (a.radius + b.radius);
        record(
          "ONKY_VS_ONKY_HOME",
          arch,
          a.id,
          b.id,
          clr,
          `${a.id} overlaps ${b.id}`
        );
      }
    }

    // RULE 9: Sailboat Outer Ocean Path (z >= 5.36) vs Harbor Dock across ALL 4 archetypes!
    const dockCyl = cylinders.find((c) => c.id === "dock");
    if (dockCyl) {
      for (let s = 0; s < 32; s++) {
        const bAng = (s / 32) * Math.PI * 2;
        const bx = Math.sin(bAng) * 3.05;
        const bz = 5.58 + Math.cos(bAng * 2) * 0.22;
        const boatClr = Math.hypot(bx - dockCyl.x, bz - dockCyl.z) - (0.48 + dockCyl.radius);
        record(
          "SAILBOAT_VS_DOCK",
          arch,
          `sailboat(${s})`,
          "dock",
          boatClr,
          `Sailboat at (${bx.toFixed(2)}, ${bz.toFixed(2)}) clips harbor dock`
        );
      }
    }

    // RULE 10: Ice-Coconut Slide NE Hot-Spring Tub vs Palm Islet & Island Cliff!
    const palmIslet = cylinders.find((c) => c.id === "palm-islet");
    const { x: tubX, z: tubZ, radius: tubR } = SCENE_LAYOUT.iceTub;
    if (palmIslet) {
      const tubIsletClr = Math.hypot(tubX - palmIslet.x, tubZ - palmIslet.z) - (tubR + palmIslet.radius);
      record(
        "ICE_TUB_VS_ISLET",
        arch,
        "ice-hot-spring-tub",
        "palm-islet",
        tubIsletClr,
        `Ice-slide hot-spring tub overlaps eastern palm islet`
      );
    }
    const tubShoreClr = Math.hypot(tubX, tubZ) - (4.22 + tubR);
    record(
      "ICE_TUB_VS_SHORE",
      arch,
      "ice-hot-spring-tub",
      "main-island-cliff",
      tubShoreClr,
      `Ice-slide hot-spring tub overlaps main island shoreline`
    );
  }

  return {
    passed: violations.length === 0,
    totalChecks,
    minSafeClearance: Number.isFinite(minSafeClearance) ? minSafeClearance : 0,
    violations,
  };
}
