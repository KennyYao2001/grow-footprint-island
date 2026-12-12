import type {
  BiomeType,
  DockKind,
  IslandArchetype,
  MountainShapeKind,
  WorldSurroundingMode,
} from "@/types/footprint";

const ALL_ARCHETYPES: IslandArchetype[] = [
  "classic",
  "twin-crescent",
  "floating-cloud",
  "canyon-terrace",
  "atoll-ring",
  "volcanic-hotspring",
  "winter-glacier",
  "desert-oasis",
];

const ARCHETYPE_SURROUNDINGS: Record<
  IslandArchetype,
  { surroundings: WorldSurroundingMode; mountainShape: MountainShapeKind }
> = {
  classic: { surroundings: "ocean", mountainShape: "volcano-crater" },
  "twin-crescent": { surroundings: "lake", mountainShape: "twin-alpine" },
  "floating-cloud": { surroundings: "sky", mountainShape: "sky-crystal" },
  "canyon-terrace": { surroundings: "canyon", mountainShape: "red-butte" },
  "atoll-ring": { surroundings: "tropical", mountainShape: "tropical-piton" },
  "volcanic-hotspring": { surroundings: "caldera", mountainShape: "caldera-lava" },
  "winter-glacier": { surroundings: "polar", mountainShape: "glacier-spire" },
  "desert-oasis": { surroundings: "desert", mountainShape: "sandstone-spire" },
};

/**
 * =========================================================================
 * SINGLE SOURCE OF TRUTH: PER-ISLAND 3D WORLD BLUEPRINTS & COLLISION RULES
 * Shared by:
 *   1. GrowIsland3D.tsx & grow3dBuilders.ts (live 3D placement + terrain + runtime guards)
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

export interface TerraceLobe {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  topY: number;
  cliffH: number;
  grassH: number;
  seed: number;
}

export type HighlandStyle =
  | "crescent-c"
  | "twin-mound"
  | "cloud-stepped"
  | "mesa-stepped"
  | "coral-terrace"
  | "basalt-fort"
  | "ice-shelf"
  | "dune-plateau";

export type RailwayTrackShape =
  | "classic-oval"
  | "bridge-arch"
  | "sky-squircle"
  | "canyon-rect"
  | "lagoon-wave"
  | "basalt-hex"
  | "glacier-crest"
  | "oasis-curve";

export interface IslandRailwaySpec {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  trackShape: RailwayTrackShape;
  trackHalfWidth: number;
  trainHalfWidth: number;
  trainHeight: number;
  onkyClearanceRadius: number;
  /** Tunnel bounding region where track runs inside highland cliff */
  tunnelZMax: number;
  tunnelXMin: number;
  tunnelXMax: number;
  /** Exact angles for East & West tunnel portals on the cliff face */
  portalAngles: [number, number];
  tunnelStyle: "stone" | "wood-mine" | "crystal-sky" | "coral" | "lava-tube" | "ice-cave" | "sandstone";
  hasSouthBridge?: boolean;
}

export interface IslandDockSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  kind: DockKind;
  /** Radial shore distance at the dock's compass angle (for RULE 12 back-edge check) */
  shoreRadiusAtAngle: number;
}

export interface IslandWorldBlueprint {
  archetype: IslandArchetype;
  surroundings: WorldSurroundingMode;
  mountainShape: MountainShapeKind;
  highlandStyle: HighlandStyle;
  safeShoreRadius: number;
  highland: TerraceLobe;
  /** Optional authentic EYEZMAZE stepped mid-terraces / side cliff shelves! */
  stepLedges: TerraceLobe[];
  railway: IslandRailwaySpec;
  dock: IslandDockSpec;
  mountain: {
    x: number;
    z: number;
    baseRadius: number;
    height: number;
    secondaryOffset?: [number, number];
    secondaryRadius?: number;
    secondaryHeight?: number;
    craterPond?: { x: number; z: number; radius: number };
  };
  gondola: {
    start: { x: number; y: number; z: number };
    end: { x: number; y: number; z: number };
    sag: number;
    suitcaseRadius: number;
  };
  slots: {
    chalet: { x: number; z: number; rotY: number };
    mountainDual: { x: number; z: number; radius: number };
    wonder: { x: number; z: number };
    heritage: { x: number; z: number };
    heritageTree: { x: number; z: number };
    heritageDual: { x: number; z: number; radius: number };
    heritageThird: { x: number; z: number; radius: number };
    scenicBay: { x: number; z: number; radius: number };
    cityMain: { x: number; z: number };
    citySkyA: { x: number; z: number };
    cityDual: { x: number; z: number; radius: number };
    pond: { x: number; z: number; radius: number };
    treePine: { x: number; z: number };
    treeOak: { x: number; z: number };
    mushroom: { x: number; z: number };
    vinyl: { x: number; z: number };
    coastMain: { x: number; z: number };
    coastDual: { x: number; z: number; radius: number };
    coastPalm: { x: number; z: number };
    lighthouse: { x: number; z: number };
    fence: { x: number; z: number; rotY: number };
  };
  /** Dedicated permanent anchors for EYEZMAZE biome LV.2/LV.3 upgrade toys (NEVER shared with trip slots!) */
  upgradeAnchors: {
    mushroom: { x: number; z: number; radius: number };
    vinyl: { x: number; z: number; radius: number };
    skyscraper: { x: number; z: number; radius: number };
    chalet: { x: number; z: number; radius: number };
  };
  satelliteSlots: Array<{ id: string; label: string; x: number; y: number; z: number; rotY: number; radius: number }>;
  onkyHomeSpots: Array<{ id: string; x: number; z: number; radius: number }>;
  onkyBiomeSpots: Record<BiomeType, [number, number, number]>;
  streetLamps: Array<{ id: string; x: number; z: number; radius: number }>;
  parachuteSpot: { x: number; z: number; radius: number };
  rocketPad: { x: number; z: number; radius: number };
  iceTub: { x: number; z: number; radius: number };
  hasSatelliteIslet: boolean;
}

/** Helper to generate a clean, collision-verified blueprint parameterized by island character */
function makeBlueprint(cfg: {
  archetype: IslandArchetype;
  highlandStyle: HighlandStyle;
  highland: TerraceLobe;
  stepLedges: TerraceLobe[];
  safeShoreRadius?: number;
  railway: {
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    trackShape: RailwayTrackShape;
    portalAngles: [number, number];
    tunnelStyle: IslandRailwaySpec["tunnelStyle"];
    hasSouthBridge?: boolean;
  };
  dock: IslandDockSpec;
  mountainSide: "ne" | "nw" | "center";
  mountainPos: [number, number];
  mountainRadius?: number;
  mountainHeight?: number;
  secondaryOffset?: [number, number];
  craterPond?: { x: number; z: number; radius: number };
  chaletPos: [number, number, number]; // x, z, rotY
  wonderPos: [number, number];
  heritagePos?: [number, number];
  cityMainPos?: [number, number];
  citySkyAPos?: [number, number];
  coastMainPos?: [number, number];
  lighthousePos?: [number, number];
  hasSatelliteIslet?: boolean;
}): IslandWorldBlueprint {
  const meta = ARCHETYPE_SURROUNDINGS[cfg.archetype];
  const { cx, cz, rx, rz } = cfg.railway;
  const mx = cfg.mountainPos[0];
  const mz = cfg.mountainPos[1];
  const mR = cfg.mountainRadius ?? 0.96;
  const mH = cfg.mountainHeight ?? 2.05;

  // Place gondola strictly inside the flat 0.96 highland plateau & clear of mountain cones, chalet, and wonder!
  const gStart =
    cfg.mountainSide === "ne"
      ? { x: mx + 0.36, y: 1.48, z: mz + 0.86 }
      : cfg.mountainSide === "nw"
      ? { x: mx - 0.36, y: 1.48, z: mz + 0.86 }
      : { x: mx + 0.68, y: 1.48, z: mz + 0.84 };
  const gEnd =
    cfg.mountainSide === "ne"
      ? { x: mx + 0.22, y: 0.96 + mH * 0.86, z: mz + 0.56 }
      : cfg.mountainSide === "nw"
      ? { x: mx - 0.22, y: 0.96 + mH * 0.86, z: mz + 0.56 }
      : { x: mx + 0.30, y: 0.96 + mH * 0.86, z: mz + 0.58 };

  const heritage = cfg.heritagePos ?? [cx < -0.05 ? -3.3 : -3.22, 0.08];
  const cityMain = cfg.cityMainPos ?? [cx > 0.05 ? 3.26 : 3.16, -0.05];
  const citySkyA = cfg.citySkyAPos ?? [cx > 0.05 ? 3.3 : 3.24, 1.04];
  const coastMain = cfg.coastMainPos ?? [-1.52, 2.84];
  const lighthouse = cfg.lighthousePos ?? [1.98, 2.74];

  // Family 2 Adults + 2 Kids cleanly tucked in front of THIS island's south railway curve!
  const southRailZ = cz + rz; // e.g. ~1.88..1.90
  const famZBack = Number(Math.max(2.44, southRailZ + 0.56).toFixed(2));
  const famZFront = Number((famZBack + 0.38).toFixed(2));
  const famCenter = cx * 0.35 + 0.45;

  // Tunnel region tightly hugs the highland cliff above the railway
  const tunnelZMax = Number((cfg.highland.cz + cfg.highland.rz * 0.72).toFixed(2));
  const tunnelXMin = Number((cfg.highland.cx - cfg.highland.rx * 0.96).toFixed(2));
  const tunnelXMax = Number((cfg.highland.cx + cfg.highland.rx * 0.96).toFixed(2));

  return {
    archetype: cfg.archetype,
    surroundings: meta.surroundings,
    mountainShape: meta.mountainShape,
    highlandStyle: cfg.highlandStyle,
    safeShoreRadius: cfg.safeShoreRadius ?? 4.08,
    highland: cfg.highland,
    stepLedges: cfg.stepLedges,
    railway: {
      cx,
      cz,
      rx,
      rz,
      trackShape: cfg.railway.trackShape,
      trackHalfWidth: 0.17,
      trainHalfWidth: 0.16,
      trainHeight: 0.56,
      onkyClearanceRadius: 0.34,
      tunnelZMax,
      tunnelXMin,
      tunnelXMax,
      portalAngles: cfg.railway.portalAngles,
      tunnelStyle: cfg.railway.tunnelStyle,
      hasSouthBridge: cfg.railway.hasSouthBridge,
    },
    dock: cfg.dock,
    mountain: {
      x: mx,
      z: mz,
      baseRadius: mR,
      height: mH,
      secondaryOffset: cfg.secondaryOffset,
      secondaryRadius: cfg.secondaryOffset ? 0.62 : undefined,
      secondaryHeight: cfg.secondaryOffset ? 1.32 : undefined,
      craterPond: cfg.craterPond,
    },
    gondola: {
      start: gStart,
      end: gEnd,
      sag: 0.08,
      suitcaseRadius: 0.14,
    },
    slots: {
      chalet: { x: cfg.chaletPos[0], z: cfg.chaletPos[1], rotY: cfg.chaletPos[2] },
      mountainDual:
        cfg.mountainSide === "ne"
          ? { x: -0.58, z: -2.52, radius: 0.40 }
          : cfg.mountainSide === "nw"
          ? { x: 0.68, z: -2.52, radius: 0.40 }
          : { x: -0.78, z: -2.32, radius: 0.40 },
      wonder: { x: cfg.wonderPos[0], z: cfg.wonderPos[1] },
      heritage: { x: heritage[0], z: heritage[1] },
      heritageTree: { x: heritage[0] - 0.06, z: heritage[1] + 0.94 },
      heritageDual: { x: -3.02, z: -1.16, radius: 0.48 },
      heritageThird: { x: -2.72, z: 1.84, radius: 0.36 },
      scenicBay:
        cfg.archetype === "floating-cloud" || cfg.archetype === "canyon-terrace"
          ? { x: 2.78, z: -2.08, radius: 0.36 }
          : cfg.archetype === "winter-glacier"
          ? { x: -2.82, z: -2.08, radius: 0.36 }
          : cfg.mountainSide === "ne"
          ? { x: -2.15, z: -2.6, radius: 0.38 }
          : { x: 2.25, z: -2.45, radius: 0.38 },
      cityMain: { x: cityMain[0], z: cityMain[1] },
      citySkyA: { x: citySkyA[0], z: citySkyA[1] },
      cityDual: { x: 2.98, z: -1.16, radius: 0.44 },
      pond: { x: Number((cx - 0.06).toFixed(2)), z: Number((cz - 0.04).toFixed(2)), radius: 0.58 },
      treePine: { x: Number((cx - 1.22).toFixed(2)), z: Number((cz + 0.04).toFixed(2)) },
      treeOak: { x: Number((cx + 1.24).toFixed(2)), z: Number((cz - 0.04).toFixed(2)) },
      mushroom: { x: Number((cx - 1.06).toFixed(2)), z: Number((cz + 0.66).toFixed(2)) },
      vinyl: { x: Number((cx + 1.12).toFixed(2)), z: Number((cz + 0.64).toFixed(2)) },
      coastMain: { x: coastMain[0], z: coastMain[1] },
      coastDual: { x: 2.66, z: 2.18, radius: 0.42 },
      coastPalm: { x: -2.42, z: 2.56 },
      lighthouse: { x: lighthouse[0], z: lighthouse[1] },
      fence: { x: -2.62, z: -1.78, rotY: 0.58 },
    },
    upgradeAnchors: {
      mushroom:
        cfg.archetype === "twin-crescent"
          ? { x: -0.6, z: 1.32, radius: 0.22 }
          : cfg.archetype === "floating-cloud"
          ? { x: 0.36, z: 1.2, radius: 0.22 }
          : cfg.archetype === "canyon-terrace"
          ? { x: 0.6, z: 1.2, radius: 0.22 }
          : cfg.archetype === "atoll-ring"
          ? { x: 0.24, z: 1.32, radius: 0.22 }
          : cfg.archetype === "volcanic-hotspring" || cfg.archetype === "desert-oasis"
          ? { x: 0.48, z: 1.08, radius: 0.22 }
          : cfg.archetype === "winter-glacier"
          ? { x: 0.24, z: 1.08, radius: 0.22 }
          : { x: 0.24, z: 1.2, radius: 0.22 },
      vinyl:
        cfg.archetype === "twin-crescent"
          ? { x: 0.48, z: 1.32, radius: 0.22 }
          : cfg.archetype === "floating-cloud"
          ? { x: 1.68, z: 0.72, radius: 0.22 }
          : cfg.archetype === "canyon-terrace"
          ? { x: 1.8, z: 0.72, radius: 0.22 }
          : cfg.archetype === "atoll-ring"
          ? { x: 1.56, z: 0.72, radius: 0.22 }
          : cfg.archetype === "volcanic-hotspring" || cfg.archetype === "desert-oasis"
          ? { x: 1.8, z: 2.04, radius: 0.22 }
          : { x: 1.56, z: 1.92, radius: 0.22 },
      skyscraper:
        cfg.archetype === "twin-crescent" || cfg.archetype === "floating-cloud"
          ? { x: 2.64, z: 1.2, radius: 0.24 }
          : cfg.archetype === "canyon-terrace"
          ? { x: 1.56, z: 3.24, radius: 0.24 }
          : cfg.archetype === "desert-oasis"
          ? { x: 1.8, z: 0.6, radius: 0.24 }
          : { x: 2.52, z: 1.32, radius: 0.24 },
      chalet:
        cfg.archetype === "classic"
          ? { x: 0.72, z: -0.36, radius: 0.24 }
          : cfg.archetype === "twin-crescent"
          ? { x: -0.84, z: -0.36, radius: 0.24 }
          : cfg.archetype === "canyon-terrace" || cfg.archetype === "desert-oasis"
          ? { x: 0.12, z: -0.72, radius: 0.24 }
          : cfg.archetype === "volcanic-hotspring"
          ? { x: -1.68, z: -0.72, radius: 0.24 }
          : { x: 0.6, z: -0.36, radius: 0.24 },
    },
    satelliteSlots: [
      { id: "islet-1", label: "西南卫星浮岛", x: -4.65, y: 0.38, z: 3.35, rotY: 0.52, radius: 0.68 },
      { id: "islet-2", label: "东南卫星浮岛", x: 4.75, y: 0.38, z: 3.15, rotY: -0.52, radius: 0.68 },
      { id: "islet-3", label: "西北卫星浮岛", x: -5.15, y: 0.52, z: -1.35, rotY: 0.42, radius: 0.68 },
      { id: "islet-4", label: "东北卫星浮岛", x: 5.25, y: 0.52, z: -1.65, rotY: -0.42, radius: 0.68 },
    ],
    onkyHomeSpots: [
      { id: "onky-adult-1", x: Number((famCenter - 0.46).toFixed(2)), z: famZBack, radius: 0.19 },
      { id: "onky-adult-2", x: Number((famCenter + 0.46).toFixed(2)), z: famZBack, radius: 0.19 },
      { id: "onky-kid-1", x: Number((famCenter - 0.16).toFixed(2)), z: famZFront, radius: 0.14 },
      { id: "onky-kid-2", x: Number((famCenter + 0.18).toFixed(2)), z: famZFront, radius: 0.13 },
    ],
    onkyBiomeSpots: {
      mountain: [
        Number((cfg.chaletPos[0] + (cfg.mountainSide === "ne" ? -0.18 : 0.18)).toFixed(2)),
        0.96,
        Number((cfg.chaletPos[1] + 0.68).toFixed(2)),
      ],
      heritage: [-3.04, 0.45, 1.32],
      city: [2.98, 0.45, 1.66],
      forest: [Number((cx - 0.12).toFixed(2)), 0.45, Number((cz + 0.94).toFixed(2))],
      coast: [-0.54, 0.45, 2.86],
      wonder: [
        Number((cfg.wonderPos[0] + (cfg.wonderPos[0] < 0 ? 0.56 : -0.56)).toFixed(2)),
        0.96,
        Number((cfg.wonderPos[1] + 0.68).toFixed(2)),
      ],
    },
    streetLamps: [
      { id: "lamp-sw", x: -0.78, z: 2.48, radius: 0.14 },
      { id: "lamp-se", x: 1.48, z: 2.48, radius: 0.14 },
    ],
    parachuteSpot: { x: Number((cx + 0.14).toFixed(2)), z: Number((cz + 0.95).toFixed(2)), radius: 0.22 },
    rocketPad: { x: Number((cx - 0.08).toFixed(2)), z: Number((cz + 0.84).toFixed(2)), radius: 0.24 },
    iceTub: { x: 4.95, z: -2.65, radius: 0.42 },
    hasSatelliteIslet: cfg.hasSatelliteIslet ?? true,
  };
}

/**
 * =========================================================================
 * 8 COMPLETELY UNIQUE ISLAND WORLD BLUEPRINTS!
 * Different terrain relief, mountain location & silhouette, dock position
 * & architecture, railway & tunnel path, and surrounding world logic!
 * =========================================================================
 */
export const ISLAND_BLUEPRINTS: Record<IslandArchetype, IslandWorldBlueprint> = {
  // 1. CLASSIC: Faithful EYEZMAZE C-shaped stepped plateau (matching reference!), NE Volcano Crater + Crater Lake, SW Pier!
  classic: makeBlueprint({
    archetype: "classic",
    highlandStyle: "crescent-c",
    highland: { cx: 0.08, cz: -1.62, rx: 2.48, rz: 1.56, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 4.3 },
    stepLedges: [
      // Clear outer cliff shoulders (ZERO overlap with tunnel portals, dual slots, or buildings!)
      { cx: 1.85, cz: -2.72, rx: 0.72, rz: 0.54, topY: 0.72, cliffH: 0.34, grassH: 0.12, seed: 2.1 },
      { cx: 3.56, cz: 2.02, rx: 0.46, rz: 0.38, topY: 0.62, cliffH: 0.24, grassH: 0.10, seed: 6.4 },
    ],
    railway: {
      cx: -0.16,
      cz: 0.28,
      rx: 2.30,
      rz: 1.56,
      trackShape: "classic-oval",
      portalAngles: [-0.46, -Math.PI + 0.42],
      tunnelStyle: "stone",
    },
    dock: {
      x: -1.48,
      y: -0.18,
      z: 4.46,
      rotY: -0.32,
      scale: 0.40,
      kind: "harbor-pier",
      shoreRadiusAtAngle: 4.24,
    },
    mountainSide: "ne",
    mountainPos: [0.88, -1.60],
    mountainRadius: 0.92,
    mountainHeight: 1.98,
    craterPond: { x: 1.92, z: -1.92, radius: 0.24 },
    chaletPos: [-0.36, -1.66, 0.25],
    wonderPos: [-1.52, -1.48],
    heritagePos: [-3.28, 0.08],
    cityMainPos: [3.16, 0.02],
  }),

  // 2. TWIN-CRESCENT: East-West dual lobes + central sandy cove + wooden railway trestle bridge + NW Twin Alpine Spires!
  "twin-crescent": makeBlueprint({
    archetype: "twin-crescent",
    highlandStyle: "twin-mound",
    highland: { cx: -0.10, cz: -1.56, rx: 2.42, rz: 1.54, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 5.1 },
    stepLedges: [
      { cx: -1.92, cz: -2.68, rx: 0.70, rz: 0.52, topY: 0.72, cliffH: 0.34, grassH: 0.12, seed: 1.9 },
    ],
    railway: {
      cx: 0.0,
      cz: 0.24,
      rx: 2.40,
      rz: 1.64,
      trackShape: "bridge-arch",
      portalAngles: [-0.41, -Math.PI + 0.36],
      tunnelStyle: "stone",
      hasSouthBridge: true,
    },
    dock: {
      x: 0.0,
      y: -0.18,
      z: 4.02,
      rotY: 0.0,
      scale: 0.40,
      kind: "harbor-pier",
      shoreRadiusAtAngle: 3.56,
    },
    mountainSide: "nw",
    mountainPos: [-0.72, -1.56],
    mountainRadius: 0.92,
    mountainHeight: 2.15,
    secondaryOffset: [-0.72, 0.22],
    chaletPos: [0.58, -1.58, -0.35],
    wonderPos: [1.56, -1.44],
    hasSatelliteIslet: false,
  }),

  // 3. FLOATING-CLOUD: ZERO OCEAN! Pure Sky & Sea of Clouds, Crystal Spire Center-North, EAST Sky-Airship Pier!
  "floating-cloud": makeBlueprint({
    archetype: "floating-cloud",
    highlandStyle: "cloud-stepped",
    highland: { cx: -0.04, cz: -1.58, rx: 2.44, rz: 1.54, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 7.2 },
    stepLedges: [
      { cx: -1.88, cz: -2.70, rx: 0.68, rz: 0.52, topY: 0.74, cliffH: 0.34, grassH: 0.12, seed: 3.4 },
      { cx: 1.88, cz: -2.70, rx: 0.68, rz: 0.52, topY: 0.72, cliffH: 0.32, grassH: 0.12, seed: 8.1 },
    ],
    railway: {
      cx: -0.04,
      cz: 0.28,
      rx: 2.34,
      rz: 1.56,
      trackShape: "sky-squircle",
      portalAngles: [-0.36, -Math.PI + 0.36],
      tunnelStyle: "crystal-sky",
    },
    dock: {
      x: 4.48,
      y: 0.32,
      z: 0.46,
      rotY: 1.47,
      scale: 0.42,
      kind: "sky-airship",
      shoreRadiusAtAngle: 4.10,
    },
    mountainSide: "center",
    mountainPos: [0.18, -1.58],
    mountainRadius: 0.94,
    mountainHeight: 2.12,
    chaletPos: [1.38, -1.42, -0.45],
    wonderPos: [-1.46, -1.48],
    hasSatelliteIslet: false,
  }),

  // 4. CANYON-TERRACE: 3-Tier West-to-East Red-Rock Mesa, Flat-Topped Western Butte, Timber Mine Tunnel, SE Pier!
  "canyon-terrace": makeBlueprint({
    archetype: "canyon-terrace",
    highlandStyle: "mesa-stepped",
    safeShoreRadius: 3.98,
    highland: { cx: -0.14, cz: -1.56, rx: 2.44, rz: 1.54, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 2.7 },
    stepLedges: [
      { cx: -1.94, cz: -2.68, rx: 0.74, rz: 0.54, topY: 0.76, cliffH: 0.36, grassH: 0.12, seed: 5.5 },
      { cx: 1.88, cz: -2.72, rx: 0.68, rz: 0.50, topY: 0.68, cliffH: 0.28, grassH: 0.12, seed: 9.2 },
    ],
    railway: {
      cx: 0.14,
      cz: 0.32,
      rx: 2.26,
      rz: 1.54,
      trackShape: "canyon-rect",
      portalAngles: [-0.40, -Math.PI + 0.48],
      tunnelStyle: "wood-mine",
    },
    dock: {
      x: 1.66,
      y: -0.18,
      z: 4.38,
      rotY: 0.36,
      scale: 0.40,
      kind: "harbor-pier",
      shoreRadiusAtAngle: 4.24,
    },
    mountainSide: "nw",
    mountainPos: [-0.84, -1.54],
    mountainRadius: 0.94,
    mountainHeight: 1.92,
    chaletPos: [0.46, -1.58, -0.25],
    wonderPos: [1.54, -1.42],
    cityMainPos: [3.26, -0.05],
    citySkyAPos: [3.30, 1.04],
    hasSatelliteIslet: false,
  }),

  // 5. ATOLL-RING: Tropical Coral Atoll, East-NE Twin Emerald Pitons, WSW Lagoon Jetty, Coral Tunnel!
  "atoll-ring": makeBlueprint({
    archetype: "atoll-ring",
    highlandStyle: "coral-terrace",
    highland: { cx: 0.14, cz: -1.56, rx: 2.44, rz: 1.54, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 6.3 },
    stepLedges: [
      { cx: 1.92, cz: -2.68, rx: 0.72, rz: 0.54, topY: 0.72, cliffH: 0.32, grassH: 0.12, seed: 4.8 },
    ],
    railway: {
      cx: -0.14,
      cz: 0.30,
      rx: 2.28,
      rz: 1.54,
      trackShape: "lagoon-wave",
      portalAngles: [-0.40, -Math.PI + 0.46],
      tunnelStyle: "coral",
    },
    dock: {
      x: -2.06,
      y: -0.18,
      z: 4.22,
      rotY: -0.45,
      scale: 0.40,
      kind: "harbor-pier",
      shoreRadiusAtAngle: 4.24,
    },
    mountainSide: "ne",
    mountainPos: [0.92, -1.54],
    mountainRadius: 0.94,
    mountainHeight: 1.96,
    secondaryOffset: [0.68, 0.24],
    chaletPos: [-0.34, -1.62, 0.28],
    wonderPos: [-1.48, -1.46],
    heritagePos: [-3.28, 0.08],
  }),

  // 6. VOLCANIC-HOTSPRING: Hexagonal Basalt Cliffs, NW Glowing Caldera Volcano, Lava-Tube Tunnel, SE Pier!
  "volcanic-hotspring": makeBlueprint({
    archetype: "volcanic-hotspring",
    highlandStyle: "basalt-fort",
    safeShoreRadius: 4.0,
    highland: { cx: -0.10, cz: -1.56, rx: 2.44, rz: 1.54, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 8.6 },
    stepLedges: [
      { cx: -1.90, cz: -2.70, rx: 0.68, rz: 0.52, topY: 0.72, cliffH: 0.34, grassH: 0.12, seed: 2.4 },
    ],
    railway: {
      cx: 0.12,
      cz: 0.30,
      rx: 2.20,
      rz: 1.54,
      trackShape: "basalt-hex",
      portalAngles: [-0.38, -Math.PI + 0.48],
      tunnelStyle: "lava-tube",
    },
    dock: {
      x: 1.66,
      y: -0.18,
      z: 4.38,
      rotY: 0.36,
      scale: 0.40,
      kind: "harbor-pier",
      shoreRadiusAtAngle: 4.24,
    },
    mountainSide: "nw",
    mountainPos: [-0.76, -1.54],
    mountainRadius: 0.96,
    mountainHeight: 1.94,
    chaletPos: [0.54, -1.58, -0.32],
    wonderPos: [1.56, -1.42],
    cityMainPos: [3.28, -0.05],
    citySkyAPos: [3.28, 1.04],
    hasSatelliteIslet: false,
  }),

  // 7. WINTER-GLACIER (NEW!): Snow-White & Crystal-Cyan Glacier, NE Faceted Iceberg Peak, Glowing Ice-Cave Tunnel, WEST Ice Pier!
  "winter-glacier": makeBlueprint({
    archetype: "winter-glacier",
    highlandStyle: "ice-shelf",
    highland: { cx: 0.12, cz: -1.56, rx: 2.44, rz: 1.54, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 3.1 },
    stepLedges: [
      { cx: 1.92, cz: -2.68, rx: 0.72, rz: 0.52, topY: 0.74, cliffH: 0.34, grassH: 0.12, seed: 7.7 },
      { cx: -1.92, cz: -2.70, rx: 0.66, rz: 0.50, topY: 0.68, cliffH: 0.28, grassH: 0.12, seed: 1.3 },
    ],
    railway: {
      cx: -0.12,
      cz: 0.30,
      rx: 2.28,
      rz: 1.54,
      trackShape: "glacier-crest",
      portalAngles: [-0.42, -Math.PI + 0.46],
      tunnelStyle: "ice-cave",
    },
    dock: {
      x: -4.22,
      y: -0.18,
      z: 1.98,
      rotY: -1.13,
      scale: 0.40,
      kind: "ice-pier",
      shoreRadiusAtAngle: 4.24,
    },
    mountainSide: "ne",
    mountainPos: [0.88, -1.54],
    mountainRadius: 0.94,
    mountainHeight: 2.18,
    secondaryOffset: [0.68, 0.22],
    chaletPos: [-0.36, -1.62, 0.26],
    wonderPos: [-1.48, -1.46],
    heritagePos: [-3.28, 0.08],
    hasSatelliteIslet: false,
  }),

  // 8. DESERT-OASIS (NEW!): ZERO OCEAN! Golden Sand-Dune Sea, NW Sandstone Spire, Sandstone Arch Tunnel, SE Caravan Sand-Skiff Post!
  "desert-oasis": makeBlueprint({
    archetype: "desert-oasis",
    highlandStyle: "dune-plateau",
    highland: { cx: -0.12, cz: -1.56, rx: 2.44, rz: 1.54, topY: 0.96, cliffH: 0.58, grassH: 0.14, seed: 9.4 },
    stepLedges: [
      { cx: -1.92, cz: -2.68, rx: 0.72, rz: 0.54, topY: 0.74, cliffH: 0.34, grassH: 0.12, seed: 4.1 },
      { cx: 3.56, cz: 2.02, rx: 0.46, rz: 0.38, topY: 0.62, cliffH: 0.24, grassH: 0.10, seed: 6.8 },
    ],
    railway: {
      cx: 0.14,
      cz: 0.32,
      rx: 2.30,
      rz: 1.58,
      trackShape: "oasis-curve",
      portalAngles: [-0.40, -Math.PI + 0.48],
      tunnelStyle: "sandstone",
    },
    dock: {
      x: 1.82,
      y: -0.02,
      z: 4.30,
      rotY: 0.40,
      scale: 0.42,
      kind: "caravan-post",
      shoreRadiusAtAngle: 4.24,
    },
    mountainSide: "nw",
    mountainPos: [-0.82, -1.54],
    mountainRadius: 0.94,
    mountainHeight: 2.08,
    secondaryOffset: [-0.68, 0.24],
    chaletPos: [0.48, -1.58, -0.28],
    wonderPos: [1.54, -1.42],
    cityMainPos: [3.26, -0.05],
    citySkyAPos: [3.30, 1.04],
    hasSatelliteIslet: false,
  }),
};

export function getIslandBlueprint(archetype: IslandArchetype): IslandWorldBlueprint {
  return ISLAND_BLUEPRINTS[archetype] ?? ISLAND_BLUEPRINTS.classic;
}

// Backwards-compatible default exports referencing classic blueprint
export const RAILWAY_CONFIG = ISLAND_BLUEPRINTS.classic.railway;

export const SCENE_LAYOUT = {
  gondola: ISLAND_BLUEPRINTS.classic.gondola,
  onkyHomeSpots: ISLAND_BLUEPRINTS.classic.onkyHomeSpots,
  onkyBiomeSpots: ISLAND_BLUEPRINTS.classic.onkyBiomeSpots,
  dualSlots: {
    heritage: ISLAND_BLUEPRINTS.classic.slots.heritageDual,
    city: ISLAND_BLUEPRINTS.classic.slots.cityDual,
    coast: ISLAND_BLUEPRINTS.classic.slots.coastDual,
  },
  streetLamps: ISLAND_BLUEPRINTS.classic.streetLamps,
  parachuteSpot: ISLAND_BLUEPRINTS.classic.parachuteSpot,
  rocketPad: ISLAND_BLUEPRINTS.classic.rocketPad,
  iceTub: ISLAND_BLUEPRINTS.classic.iceTub,
};

/**
 * =========================================================================
 * EXACT 3D TERRAIN HEIGHTFIELD (Single Source of Truth!)
 * Matches the exact rendered grass plateau surfaces of buildIslandTerrain3D
 * across ALL 8 island archetypes — guarantees zero Onky/building sinking!
 * =========================================================================
 */
export function getExactTerrainHeight(
  x: number,
  z: number,
  archetype: IslandArchetype
): number {
  const bp = getIslandBlueprint(archetype);

  // 1. Upper Highland Plateau (topY = 0.96)
  const hl = bp.highland;
  const nDist = Math.hypot((x - hl.cx) / hl.rx, (z - hl.cz) / hl.rz);
  if (nDist <= 1.0) {
    return hl.topY;
  }

  // 2. Stepped Mid-Terrace / Side Cliff Ledges (only check outside railway & lower buildings? No — exact height!)
  for (const ledge of bp.stepLedges) {
    const lDist = Math.hypot((x - ledge.cx) / ledge.rx, (z - ledge.cz) / ledge.rz);
    if (lDist <= 0.94) {
      return ledge.topY;
    }
  }

  // 3. Twin-Crescent Seamless Single-Mesh Crescent Lake Island
  if (archetype === "twin-crescent") {
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    let dSouth = ang - Math.PI / 2;
    while (dSouth > Math.PI) dSouth -= Math.PI * 2;
    while (dSouth < -Math.PI) dSouth += Math.PI * 2;
    const coveIndent = 0.122 * Math.exp(-(dSouth * dSouth) / (2 * 0.34 * 0.34));
    const twinLobe = 0.034 * Math.cos(2 * ang);
    const shoreR = 4.18 * (1 + twinLobe - coveIndent);
    if (r <= shoreR) {
      return 0.45;
    }
    return -0.22;
  }

  // 4. Main Island Lower Meadow Plateau (radius ~4.15, flush top = 0.45)
  const mainDist = Math.hypot(x, z);
  if (mainDist <= 4.12) {
    return 0.45;
  }
  return bp.surroundings === "sky" ? -2.2 : -0.22;
}

/** Exact per-island shaped railway centerline point (Single Source of Truth shared with grow3dBuilders.ts!) */
export function sampleRailwayPoint(
  angle: number,
  archetype: IslandArchetype
): { x: number; y: number; z: number } {
  const bp = getIslandBlueprint(archetype);
  const r = bp.railway;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);

  let ux = ca;
  let uz = sa;
  let y = 0.465;

  // Apply BOLD, unmistakably visible yet building-safe track silhouettes per island archetype!
  switch (r.trackShape) {
    case "sky-squircle": {
      // Crisp squared-off sky avenue + smooth elevated Sky-Viaduct span cleanly across the open south front!
      const p = 0.80;
      ux = Math.sign(ca) * Math.pow(Math.abs(ca), p);
      uz = Math.sign(sa) * Math.pow(Math.abs(sa), p);
      if (sa > 0.28) {
        const s = Math.sin(Math.min(1, (sa - 0.28) / 0.72) * Math.PI * 0.5);
        y += 0.16 * s * s;
      }
      break;
    }
    case "canyon-rect": {
      // Bold rectangular canyon mine-cart rail + raised eastern timber trestle cleanly outside mesa walls!
      const p = 0.76;
      ux = Math.sign(ca) * Math.pow(Math.abs(ca), p);
      uz = Math.sign(sa) * Math.pow(Math.abs(sa), p);
      if (sa > 0.22 && ca > -0.30) {
        const t = Math.sin(Math.min(1, (sa - 0.22) / 0.78) * Math.PI);
        y += 0.15 * t;
      }
      break;
    }
    case "lagoon-wave": {
      // Playful visibly-waving tropical coastal boardwalk track!
      const wave = 1 + 0.075 * Math.sin(angle * 4 - 0.5);
      ux = ca * wave;
      uz = sa * (1 - 0.055 * Math.cos(angle * 3));
      break;
    }
    case "basalt-hex": {
      // Bold chamfered 6-sided basalt hexagonal rail echoing the volcanic columns!
      const hex = 1 + 0.068 * Math.cos(angle * 6);
      ux = ca * hex;
      uz = sa * hex;
      break;
    }
    case "glacier-crest": {
      // Dramatic Polar Express high snow-arch viaduct climbing cleanly over the south snow basin!
      const crest = Math.max(0, sa);
      uz = sa * (1 - 0.05 * crest);
      if (sa > 0.12 && Math.abs(ca) < 0.86) {
        const t = Math.cos((ca / 0.86) * (Math.PI / 2));
        y += 0.26 * t * t;
      }
      break;
    }
    case "oasis-curve": {
      // Noticeably pinched kidney/crescent desert oasis track hugging the emerald pond!
      const dip = sa > 0 ? 0.125 * Math.pow(sa, 3) : 0;
      ux = ca * (1 + 0.04 * Math.sin(angle * 2));
      uz = sa - dip;
      break;
    }
    default:
      break;
  }

  const x = r.cx + ux * r.rx;
  const z = r.cz + uz * r.rz;
  if (r.hasSouthBridge && z > 1.05 && Math.abs(x) < 1.38) {
    const t = Math.cos((x / 1.38) * (Math.PI / 2));
    y += 0.22 * t * t;
  }
  return { x, y, z };
}

/** Exact 2D footprint test against THIS island's 2nd-tier highland cliff wall (shared by tunnel masking & collision audit!) */
export function isPointInsideHighlandWall(
  x: number,
  z: number,
  archetype: IslandArchetype,
  pad = 0
): boolean {
  const bp = getIslandBlueprint(archetype);
  const hl = bp.highland;
  if (bp.highlandStyle === "mesa-stepped" || bp.highlandStyle === "dune-plateau") {
    // Matches the exact rectangular mesa/kasbah bottom footprint in grow3dBuilders.ts!
    const halfW = (hl.rx * 1.82 * 1.06) / 2 + pad;
    const halfD = (hl.rz * 1.62 * 1.06) / 2 + pad;
    return Math.abs(x - hl.cx) < halfW && Math.abs(z - hl.cz) < halfD;
  }
  const rx = hl.rx * 1.09 + pad;
  const rz = hl.rz * 1.09 + pad;
  return Math.hypot((x - hl.cx) / rx, (z - hl.cz) / rz) < 1.0;
}

export function isInsideTrainTunnel(
  x: number,
  z: number,
  archetype: IslandArchetype = "classic"
): boolean {
  const r = getIslandBlueprint(archetype).railway;
  if (isPointInsideHighlandWall(x, z, archetype, 0.02)) {
    return true;
  }
  return z < r.tunnelZMax && x > r.tunnelXMin && x < r.tunnelXMax;
}

/** Shortest horizontal distance from point (x, z) to the EXPOSED (non-tunnel) railway centerline */
export function distanceToExposedRailway(
  x: number,
  z: number,
  archetype: IslandArchetype = "classic"
): number {
  let minDist = Infinity;
  const samples = 180;
  for (let i = 0; i < samples; i++) {
    const ang = (i / samples) * Math.PI * 2;
    const pt = sampleRailwayPoint(ang, archetype);
    if (isInsideTrainTunnel(pt.x, pt.z, archetype)) continue;
    const d = Math.hypot(x - pt.x, z - pt.z);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

/** Signed clearance between two vertical cylinders (negative = overlap!) */
export function cylinderVsCylinderClearance(a: CylinderVolume, b: CylinderVolume): number {
  if (a.maxY <= b.minY || b.maxY <= a.minY) return 999;
  const horizDist = Math.hypot(a.x - b.x, a.z - b.z);
  return horizDist - (a.radius + b.radius);
}

/** Signed clearance between a 3D sphere and a vertical cone (negative = penetration!) */
export function sphereVsConeClearance(
  sx: number,
  sy: number,
  sz: number,
  sr: number,
  cone: ConeVolume
): number {
  if (sy + sr < cone.baseY || sy - sr > cone.baseY + cone.height) {
    return 999;
  }
  const hClamped = Math.max(0, Math.min(cone.height, sy - cone.baseY));
  const coneRadiusAtY = cone.baseRadius * (1 - hClamped / cone.height);
  const horizDist = Math.hypot(sx - cone.x, sz - cone.z);
  return horizDist - (coneRadiusAtY + sr);
}

/** Build the complete list of static 3D collision volumes for an island archetype */
export function getStaticSceneVolumes(archetype: IslandArchetype): {
  cones: ConeVolume[];
  cylinders: CylinderVolume[];
} {
  const bp = getIslandBlueprint(archetype);
  const s = bp.slots;
  const m = bp.mountain;

  const cones: ConeVolume[] = [
    {
      kind: "cone",
      id: "mountain-main",
      x: m.x,
      z: m.z,
      baseY: 0.96,
      height: m.height,
      baseRadius: m.baseRadius,
    },
  ];
  if (m.secondaryOffset && m.secondaryRadius && m.secondaryHeight) {
    cones.push({
      kind: "cone",
      id: "mountain-secondary",
      x: m.x + m.secondaryOffset[0],
      z: m.z + m.secondaryOffset[1],
      baseY: 0.96,
      height: m.secondaryHeight,
      baseRadius: m.secondaryRadius,
    });
  }

  const cylinders: CylinderVolume[] = [
    // Upper Highland
    { kind: "cylinder", id: "chalet", category: "building", x: s.chalet.x, z: s.chalet.z, minY: 0.96, maxY: 1.68, radius: 0.34 },
    { kind: "cylinder", id: "mountain-secondary-asset", category: "building", x: s.mountainDual.x, z: s.mountainDual.z, minY: 0.96, maxY: 1.95, radius: s.mountainDual.radius },
    { kind: "cylinder", id: "wonder", category: "building", x: s.wonder.x, z: s.wonder.z, minY: 0.96, maxY: 2.25, radius: 0.54 },
    // Heritage (West + Dual + Third SW Meadow + Scenic Bay Slot #14)
    { kind: "cylinder", id: "heritage", category: "building", x: s.heritage.x, z: s.heritage.z, minY: 0.45, maxY: 2.05, radius: 0.56 },
    { kind: "cylinder", id: "heritage-secondary", category: "building", x: s.heritageDual.x, z: s.heritageDual.z, minY: 0.45, maxY: 1.65, radius: s.heritageDual.radius },
    { kind: "cylinder", id: "heritage-third", category: "building", x: s.heritageThird.x, z: s.heritageThird.z, minY: 0.45, maxY: 1.65, radius: s.heritageThird.radius },
    { kind: "cylinder", id: "scenic-bay", category: "building", x: s.scenicBay.x, z: s.scenicBay.z, minY: 0.45, maxY: 1.75, radius: s.scenicBay.radius },
    // City (East + Dual-Slot Secondary)
    { kind: "cylinder", id: "city-main", category: "building", x: s.cityMain.x, z: s.cityMain.z, minY: 0.45, maxY: 2.3, radius: 0.54 },
    { kind: "cylinder", id: "city-skyA", category: "building", x: s.citySkyA.x, z: s.citySkyA.z, minY: 0.45, maxY: 1.85, radius: 0.34 },
    { kind: "cylinder", id: "city-extraTower", category: "building", x: s.cityDual.x, z: s.cityDual.z, minY: 0.45, maxY: 2.05, radius: s.cityDual.radius },
    // Forest (Inner Meadow)
    { kind: "cylinder", id: "pond", category: "water", x: s.pond.x, z: s.pond.z, minY: 0.41, maxY: 0.47, radius: s.pond.radius },
    { kind: "cylinder", id: "tree-pine", category: "prop", x: s.treePine.x, z: s.treePine.z, minY: 0.45, maxY: 1.31, radius: 0.24 },
    { kind: "cylinder", id: "tree-oak", category: "prop", x: s.treeOak.x, z: s.treeOak.z, minY: 0.45, maxY: 1.27, radius: 0.24 },
    { kind: "cylinder", id: "mushroom-tent", category: "prop", x: s.mushroom.x, z: s.mushroom.z, minY: 0.45, maxY: 1.15, radius: 0.34 },
    { kind: "cylinder", id: "vinyl-stump", category: "prop", x: s.vinyl.x, z: s.vinyl.z, minY: 0.45, maxY: 0.98, radius: 0.34 },
    // Coast (South + Dual-Slot Secondary)
    { kind: "cylinder", id: "coast-landmark", category: "building", x: s.coastMain.x, z: s.coastMain.z, minY: 0.45, maxY: 2.05, radius: 0.56 },
    { kind: "cylinder", id: "coast-secondary", category: "building", x: s.coastDual.x, z: s.coastDual.z, minY: 0.45, maxY: 1.72, radius: s.coastDual.radius },
    { kind: "cylinder", id: "coast-palm", category: "prop", x: s.coastPalm.x, z: s.coastPalm.z, minY: 0.45, maxY: 1.4, radius: 0.24 },
    { kind: "cylinder", id: "lighthouse", category: "building", x: s.lighthouse.x, z: s.lighthouse.z, minY: 0.45, maxY: 1.75, radius: 0.34 },
    { kind: "cylinder", id: "dock", category: "dock", x: bp.dock.x, z: bp.dock.z, minY: bp.dock.y - 0.1, maxY: bp.dock.y + 0.55, radius: 0.38 },
    // Permanent Dedicated Biome LV.2/LV.3 Upgrade Toys (NEVER shared with trip slots!)
    { kind: "cylinder", id: "upgrade-mushroom", category: "prop", x: bp.upgradeAnchors.mushroom.x, z: bp.upgradeAnchors.mushroom.z, minY: 0.45, maxY: 1.05, radius: bp.upgradeAnchors.mushroom.radius },
    { kind: "cylinder", id: "upgrade-vinyl", category: "prop", x: bp.upgradeAnchors.vinyl.x, z: bp.upgradeAnchors.vinyl.z, minY: 0.45, maxY: 0.92, radius: bp.upgradeAnchors.vinyl.radius },
    { kind: "cylinder", id: "upgrade-skyscraper", category: "building", x: bp.upgradeAnchors.skyscraper.x, z: bp.upgradeAnchors.skyscraper.z, minY: 0.45, maxY: 1.78, radius: bp.upgradeAnchors.skyscraper.radius },
    { kind: "cylinder", id: "upgrade-chalet", category: "building", x: bp.upgradeAnchors.chalet.x, z: bp.upgradeAnchors.chalet.z, minY: 0.96, maxY: 1.56, radius: bp.upgradeAnchors.chalet.radius },
    // Tiny-Glade Village Streetlamps
    ...bp.streetLamps.map((l) => ({
      kind: "cylinder" as const,
      id: l.id,
      category: "prop" as const,
      x: l.x,
      z: l.z,
      minY: 0.45,
      maxY: 1.05,
      radius: l.radius,
    })),
  ];

  if (m.craterPond) {
    cylinders.push({
      kind: "cylinder",
      id: "crater-pond",
      category: "water",
      x: m.craterPond.x,
      z: m.craterPond.z,
      minY: 0.96,
      maxY: 1.08,
      radius: m.craterPond.radius,
    });
  }

  if (bp.hasSatelliteIslet) {
    cylinders.push({
      kind: "cylinder",
      id: "palm-islet",
      category: "islet",
      x: 5.95,
      z: -1.15,
      minY: -0.22,
      maxY: 1.4,
      radius: 0.85,
    });
  }

  return { cones, cylinders };
}

/**
 * HARD-RULE 3D COLLISION AUDIT
 * Exhaustively tests all static volumes, all 4 Onky home & target spots,
 * the railway corridor, the gondola cable path, the ice-coconut slide,
 * docks, shorelines, and ground-flush heights across ALL 8 island archetypes!
 */
export function runFullCollisionAudit(): CollisionAuditReport {
  const archetypes: IslandArchetype[] = ALL_ARCHETYPES;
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
    const bp = getIslandBlueprint(arch);
    const { cones, cylinders } = getStaticSceneVolumes(arch);

    // RULE 1: Static Building/Prop vs Static Building/Prop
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

    // RULE 2: Static Buildings & Pond vs Exposed Railway & Full Sleeper/Train Envelope
    for (const cyl of cylinders) {
      if (cyl.minY >= 0.96) continue;
      if (cyl.category === "dock" || cyl.category === "islet") continue;
      const dRail = distanceToExposedRailway(cyl.x, cyl.z, arch);
      const railHalf = Math.max(bp.railway.trainHalfWidth, 0.20);
      const clearance = dRail - (cyl.radius + railHalf);
      record(
        "STATIC_VS_RAILWAY",
        arch,
        cyl.id,
        "railway-train-envelope",
        clearance,
        `${cyl.id} is only ${dRail.toFixed(2)}u from exposed rail (needs >= ${(cyl.radius + railHalf).toFixed(2)}u)`
      );
    }

    // RULE 3: All 4 Resting Onkys (2 Adults + 2 Kids) vs Railway Track & Static Buildings/Water
    for (const onky of bp.onkyHomeSpots) {
      const dRail = distanceToExposedRailway(onky.x, onky.z, arch);
      const railClr = dRail - (onky.radius + bp.railway.trainHalfWidth + 0.06);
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
    for (const [bName, [ox, oy, oz]] of Object.entries(bp.onkyBiomeSpots)) {
      if (oy < 0.8) {
        const dRail = distanceToExposedRailway(ox, oz, arch);
        const railClr = dRail - (0.19 + bp.railway.trainHalfWidth);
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

    // RULE 5: Suitcase Gondola (50 samples along p in [0, 1]) vs Mountain Cones & Chalet
    const { start, end, sag, suitcaseRadius } = bp.gondola;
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

    // RULE 6: Parachute Landing Spot vs Railway
    const ps = bp.parachuteSpot;
    const paraRailClr = distanceToExposedRailway(ps.x, ps.z, arch) - (ps.radius + bp.railway.trainHalfWidth);
    record(
      "PARACHUTE_VS_RAILWAY",
      arch,
      "parachute-landing",
      "railway-train-envelope",
      paraRailClr,
      `Parachute landing (${ps.x}, ${ps.z}) overlaps railway!`
    );

    // RULE 7: Rocket Launchpad vs Pond & Railway
    const rp = bp.rocketPad;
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
    const rocketRailClr = distanceToExposedRailway(rp.x, rp.z, arch) - (rp.radius + bp.railway.trainHalfWidth);
    record(
      "ROCKET_PAD_VS_RAILWAY",
      arch,
      "rocket-pad",
      "railway-train-envelope",
      rocketRailClr,
      `Rocket pad overlaps railway corridor`
    );

    // RULE 8: Onky-vs-Onky home spot non-overlap
    for (let i = 0; i < bp.onkyHomeSpots.length; i++) {
      for (let j = i + 1; j < bp.onkyHomeSpots.length; j++) {
        const a = bp.onkyHomeSpots[i];
        const b = bp.onkyHomeSpots[j];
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

    // RULE 9 & RULE 12: Sailboat vs Dock + Radial Dock Back-Edge vs Island Grass Rim!
    const dockCyl = cylinders.find((c) => c.id === "dock");
    if (dockCyl) {
      if (bp.surroundings !== "sky" && bp.surroundings !== "desert") {
        for (let s = 0; s < 32; s++) {
          const bAng = (s / 32) * Math.PI * 2;
          const bx = Math.sin(bAng) * 3.15;
          const bz = 6.02 + Math.cos(bAng * 2) * 0.22;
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

      const dockHalfDepth = 0.384;
      const radialDist = Math.hypot(dockCyl.x, dockCyl.z);
      const dockBackEdgeRadial = radialDist - dockHalfDepth;
      record(
        "DOCK_BACK_VS_GRASS_RIM",
        arch,
        "dock-back-edge",
        `grass-rim(${arch})`,
        dockBackEdgeRadial - bp.dock.shoreRadiusAtAngle,
        `Dock radial back edge (${dockBackEdgeRadial.toFixed(2)}) burrows into grass rim (${bp.dock.shoreRadiusAtAngle.toFixed(2)})!`
      );
    }

    // RULE 13: Every Lower-Meadow Building & Prop Strictly Inside Flat Dry Grass!
    for (const cyl of cylinders) {
      if (cyl.minY >= 0.96) continue;
      if (cyl.category === "dock" || cyl.category === "islet") continue;
      const outerEdge = Math.hypot(cyl.x, cyl.z) + cyl.radius;
      record(
        "BUILDING_INSIDE_ISLAND_SHORE",
        arch,
        cyl.id,
        `shore-edge(${arch})`,
        bp.safeShoreRadius - outerEdge,
        `${cyl.id} outer edge (${outerEdge.toFixed(2)}u) overhangs ${arch} safe shoreline (${bp.safeShoreRadius.toFixed(2)}u)`
      );
    }

    // RULE 14: Volcanic Hot-Spring Tide-Pool Ledges vs All Lower Buildings & Palms!
    if (arch === "volcanic-hotspring") {
      const pools = [
        { id: "volcanic-pool-se", x: 3.88, z: 2.48, radius: 0.60 },
        { id: "volcanic-pool-sw", x: -3.88, z: 2.48, radius: 0.60 },
      ];
      for (const pool of pools) {
        for (const cyl of cylinders) {
          if (cyl.minY >= 0.96 || cyl.category === "dock" || cyl.category === "islet") continue;
          const clr = Math.hypot(pool.x - cyl.x, pool.z - cyl.z) - (pool.radius + cyl.radius);
          record(
            "VOLCANIC_POOL_VS_BUILDING",
            arch,
            pool.id,
            cyl.id,
            clr,
            `${pool.id} clips ${cyl.id} by ${Math.abs(clr).toFixed(3)}u`
          );
        }
      }
    }

    // RULE 10: Ice-Coconut Slide NE Hot-Spring Tub vs Palm Islet & Island Cliff!
    const palmIslet = cylinders.find((c) => c.id === "palm-islet");
    const { x: tubX, z: tubZ, radius: tubR } = bp.iceTub;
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

    // RULE 11: Exact Ground Flush Check — NO Onky may ever sink into grass or float on ANY archetype!
    for (const onky of bp.onkyHomeSpots) {
      const h = getExactTerrainHeight(onky.x, onky.z, arch);
      const err = Math.abs(h - 0.45);
      record(
        "ONKY_GROUND_FLUSH",
        arch,
        onky.id,
        `terrain(${arch})`,
        0.02 - err,
        `${onky.id} ground height is ${h.toFixed(3)}u instead of flush 0.450u (sinks/floats by ${err.toFixed(3)}u)`
      );
    }
    for (const [bName, [ox, oy, oz]] of Object.entries(bp.onkyBiomeSpots)) {
      const h = getExactTerrainHeight(ox, oz, arch);
      const err = Math.abs(h - oy);
      record(
        "ONKY_BIOME_GROUND_FLUSH",
        arch,
        `spot-${bName}`,
        `terrain(${arch})`,
        0.04 - err,
        `Biome spot ${bName} ground height ${h.toFixed(3)}u mismatches target ${oy.toFixed(3)}u`
      );
    }

    // RULE 15: Stepped Cliff Ledges vs Lower Buildings, Dual Slots, Fence & Train Tunnel Portals!
    const portalPts = bp.railway.portalAngles.map((ang, i) => ({
      id: `tunnel-portal-${i}`,
      ...sampleRailwayPoint(ang, arch),
      radius: 0.36,
    }));
    for (let li = 0; li < bp.stepLedges.length; li++) {
      const ledge = bp.stepLedges[li];
      const ledgeR = Math.max(ledge.rx, ledge.rz);
      for (const cyl of cylinders) {
        if (cyl.minY >= 0.96 || cyl.category === "dock" || cyl.category === "islet") continue;
        const clr = Math.hypot(ledge.cx - cyl.x, ledge.cz - cyl.z) - (ledgeR + cyl.radius);
        record(
          "STEP_LEDGE_VS_STATIC",
          arch,
          `step-ledge-${li}`,
          cyl.id,
          clr,
          `step-ledge-${li} overlaps ${cyl.id} by ${Math.abs(clr).toFixed(3)}u`
        );
      }
      for (const pt of portalPts) {
        const clr = Math.hypot(ledge.cx - pt.x, ledge.cz - pt.z) - (ledgeR + pt.radius);
        record(
          "STEP_LEDGE_VS_PORTAL",
          arch,
          `step-ledge-${li}`,
          pt.id,
          clr,
          `step-ledge-${li} buries ${pt.id} by ${Math.abs(clr).toFixed(3)}u`
        );
      }
      const fenceClr = Math.hypot(ledge.cx - bp.slots.fence.x, ledge.cz - bp.slots.fence.z) - (ledgeR + 0.32);
      record(
        "STEP_LEDGE_VS_FENCE",
        arch,
        `step-ledge-${li}`,
        "wooden-fence",
        fenceClr,
        `step-ledge-${li} overlaps wooden fence`
      );
    }

    // RULE 16: Gondola Lower Mast Must Stand Solidly on 0.96 Highland Plateau (NEVER overhanging cliff!)
    const gStart = bp.gondola.start;
    const hl = bp.highland;
    const mastHighlandNorm = Math.hypot((gStart.x - hl.cx) / hl.rx, (gStart.z - hl.cz) / hl.rz);
    record(
      "GONDOLA_MAST_ON_HIGHLAND",
      arch,
      "gondola-lower-mast",
      `highland(${arch})`,
      0.95 - mastHighlandNorm,
      `Gondola lower mast at (${gStart.x.toFixed(2)}, ${gStart.z.toFixed(2)}) overhangs highland edge (norm=${mastHighlandNorm.toFixed(2)})!`
    );

    // RULE 18: Exposed Railway & Tunnel Portals vs ALL Highland Rim Decorations across ALL 8 Islands!
    const rimProps: Array<{ id: string; x: number; z: number; r: number }> = [];
    if (bp.highlandStyle === "cloud-stepped") {
      for (let i = 0; i < 4; i++) {
        const a = 0.92 + (i / 3) * (Math.PI - 1.84);
        const px = hl.cx + Math.cos(a) * (hl.rx * 0.94);
        const pz = hl.cz + Math.sin(a) * (hl.rz * 0.94);
        rimProps.push({ id: `cloud-crystal-${i}`, x: px, z: pz, r: 0.20 });
        rimProps.push({ id: `cloud-balcony-${i}`, x: px, z: pz + 0.06, r: 0.28 });
      }
    } else if (bp.highlandStyle === "mesa-stepped") {
      const d = hl.rz * 1.62;
      rimProps.push({ id: "canyon-ladder", x: hl.cx + 0.15, z: hl.cz + d * 0.54, r: 0.20 });
    } else if (bp.highlandStyle === "coral-terrace") {
      rimProps.push({ id: "atoll-plunge-pool", x: hl.cx - 0.18, z: hl.cz + hl.rz * 1.02 + 0.12, r: 0.40 });
    } else if (bp.highlandStyle === "basalt-fort") {
      rimProps.push({ id: "onsen-L", x: hl.cx - 0.42, z: hl.cz + hl.rz * 1.04, r: 0.38 });
      rimProps.push({ id: "onsen-R", x: hl.cx + 0.48, z: hl.cz + hl.rz * 1.03, r: 0.38 });
      for (let i = 0; i < 4; i++) {
        const a = 0.96 + (i / 3) * (Math.PI - 2.16);
        rimProps.push({
          id: `basalt-col-${i}`,
          x: hl.cx + Math.cos(a) * (hl.rx * 0.94),
          z: hl.cz + Math.sin(a) * (hl.rz * 0.94),
          r: 0.28,
        });
      }
    } else if (bp.highlandStyle === "ice-shelf") {
      rimProps.push({ id: "ice-slab2", x: hl.cx - 0.95, z: hl.cz + 0.52, r: 0.62 });
    } else if (bp.highlandStyle === "crescent-c") {
      rimProps.push({ id: "classic-stairs", x: hl.cx - 0.16, z: hl.cz + hl.rz * 0.94 + 0.22, r: 0.36 });
    }

    for (const rp of rimProps) {
      const dRail = distanceToExposedRailway(rp.x, rp.z, arch);
      const clr = dRail - (rp.r + 0.19);
      record(
        "RAILWAY_VS_HIGHLAND_RIM_PROP",
        arch,
        rp.id,
        "railway-track",
        clr,
        `${rp.id} clips exposed railway by ${Math.abs(clr).toFixed(3)}u`
      );
      for (const pt of portalPts) {
        const pClr = Math.hypot(pt.x - rp.x, pt.z - rp.z) - (0.30 + rp.r);
        record(
          "PORTAL_VS_HIGHLAND_RIM_PROP",
          arch,
          pt.id,
          rp.id,
          pClr,
          `${pt.id} overlaps ${rp.id} by ${Math.abs(pClr).toFixed(3)}u`
        );
      }
    }

    // RULE 17: Mountain Cones (Main & Secondary) vs Highland Buildings (Chalet, Wonder, Crater Pond)
    for (const cone of cones) {
      const mNorm = Math.hypot((cone.x - hl.cx) / hl.rx, (cone.z - hl.cz) / hl.rz);
      record(
        "MOUNTAIN_ON_HIGHLAND",
        arch,
        cone.id,
        `highland(${arch})`,
        0.92 - mNorm,
        `${cone.id} center (${cone.x.toFixed(2)}, ${cone.z.toFixed(2)}) hangs off highland edge (norm=${mNorm.toFixed(2)})`
      );
      for (const cyl of cylinders) {
        if (cyl.minY < 0.96) continue;
        const clr = Math.hypot(cone.x - cyl.x, cone.z - cyl.z) - (cone.baseRadius * 0.86 + cyl.radius);
        record(
          "MOUNTAIN_VS_HIGHLAND_BUILDING",
          arch,
          cone.id,
          cyl.id,
          clr,
          `${cone.id} clips highland ${cyl.id} by ${Math.abs(clr).toFixed(3)}u`
        );
      }
    }

    // RULE 18: Highland Buildings (Chalet & Wonder) Must Stand Strictly Inside the 0.96 Highland Plateau!
    for (const cyl of cylinders) {
      if (cyl.minY < 0.96) continue;
      const bNorm = Math.hypot((cyl.x - hl.cx) / hl.rx, (cyl.z - hl.cz) / hl.rz);
      record(
        "HIGHLAND_BUILDING_ON_PLATEAU",
        arch,
        cyl.id,
        `highland(${arch})`,
        0.96 - bNorm,
        `Highland ${cyl.id} at (${cyl.x.toFixed(2)}, ${cyl.z.toFixed(2)}) overhangs highland cliff (norm=${bNorm.toFixed(2)})`
      );
    }
  }

  return {
    passed: violations.length === 0,
    totalChecks,
    minSafeClearance: Number.isFinite(minSafeClearance) ? minSafeClearance : 0,
    violations,
  };
}
