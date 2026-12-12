import {
  AiSculpturePart,
  BIOMES,
  BiomeType,
  ProceduralAssetKind,
  TRAIT_META,
  TravelTrait,
} from "@/types/footprint";

export interface AiAssetBlueprint {
  name: string;
  parts: AiSculpturePart[];
  biome: BiomeType;
  trait: TravelTrait;
  fallbackKind: ProceduralAssetKind;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  inferredLocation: string;
  upgradeReason: string;
  aiReply: string;
  suggestions: string[];
  engine: "gemini" | "claude" | "openai" | "openrouter" | "antigravity" | "local-ai";
  modelUsed?: string;
}

function p(
  id: string,
  shape: AiSculpturePart["shape"],
  pos: [number, number, number],
  args: number[],
  color: string,
  extra?: Partial<AiSculpturePart>
): AiSculpturePart {
  return { id, shape, pos, args, color, ...extra };
}

/**
 * =========================================================================
 * 1. WORLD LANDMARK & COMPOSITIONAL 3D SCULPTURE ARCHITECT
 * Synthesizes bespoke multi-part 3D miniatures in EYEZMAZE cel-ink style!
 * =========================================================================
 */

function buildMountRushmoreParts(photoColors?: [string, string, string]): AiSculpturePart[] {
  const cliff = "#a89886";
  const cliffDark = "#8a7a69";
  const stoneFace = "#dfd5c5";
  const hairStone = "#cbc0ae";
  const pine = "#1c9c43";
  const accent = photoColors?.[2] || "#ef4444";

  const parts: AiSculpturePart[] = [
    // Layered granite mountain base & terraced Black Hills slope
    p("base-cliff", "cylinder", [0, 0.24, -0.05], [0.72, 0.88, 0.48, 8], cliffDark, { role: "base" }),
    p("main-mountain", "rock", [0, 0.72, -0.14], [0.68], cliff, { scale: [1.28, 1.05, 0.72], role: "main" }),
    p("left-ridge", "cone", [-0.56, 0.62, -0.12], [0.38, 0.76, 7], cliffDark, { role: "main" }),
    p("right-ridge", "cone", [0.56, 0.58, -0.1], [0.36, 0.68, 7], cliffDark, { role: "main" }),
    p("summit-crest", "rock", [0.02, 1.18, -0.16], [0.34], cliff, { scale: [1.35, 0.62, 0.68], role: "main" }),
  ];

  // 4 Sculpted Stone Presidential Portrait Busts carved side-by-side into the cliff face!
  // (Washington, Jefferson, Roosevelt, Lincoln — iconic staggered relief heights!)
  const heads: { x: number; y: number; z: number; tilt: number; scale: number }[] = [
    { x: -0.36, y: 0.86, z: 0.28, tilt: 0.08, scale: 1.05 },
    { x: -0.12, y: 0.82, z: 0.31, tilt: 0.03, scale: 1.0 },
    { x: 0.12, y: 0.76, z: 0.30, tilt: -0.03, scale: 0.98 },
    { x: 0.36, y: 0.78, z: 0.28, tilt: -0.08, scale: 1.02 },
  ];

  heads.forEach((h, i) => {
    // Bust neck/collar relief
    parts.push(
      p(`pres-bust-${i}`, "cylinder", [h.x, h.y - 0.14, h.z - 0.03], [0.075 * h.scale, 0.1 * h.scale, 0.12, 8], hairStone, { role: "accent" }),
      // Sculpted oval stone head
      p(`pres-head-${i}`, "sphere", [h.x, h.y, h.z], [0.105 * h.scale], stoneFace, {
        scale: [0.88, 1.16, 0.82],
        rot: [0, h.tilt, 0],
        role: "accent",
      }),
      // Carved stone hair crown
      p(`pres-hair-${i}`, "sphere", [h.x, h.y + 0.075 * h.scale, h.z - 0.01], [0.098 * h.scale], hairStone, {
        scale: [1.05, 0.52, 0.92],
        role: "roof",
      }),
      // Subtle carved brow & nose ridge
      p(`pres-nose-${i}`, "box", [h.x, h.y - 0.005, h.z + 0.078 * h.scale], [0.028, 0.06, 0.035], stoneFace, { role: "accent" })
    );
  });

  // Viewing deck + tiny decorative pine grove along the front canyon base
  parts.push(
    p("view-deck", "box", [0, 0.14, 0.44], [0.76, 0.08, 0.26], "#cbb694", { role: "base" }),
    p("flag-pole", "cylinder", [0.34, 0.32, 0.48], [0.014, 0.016, 0.32, 8], "#475569", { role: "flag" }),
    p("flag-cloth", "box", [0.42, 0.44, 0.48], [0.15, 0.09, 0.018], accent, { role: "flag" }),
    p("pine-l1", "cone", [-0.56, 0.36, 0.34], [0.16, 0.42, 8], pine, { role: "foliage" }),
    p("pine-l2", "cone", [-0.42, 0.32, 0.44], [0.13, 0.34, 8], "#15803d", { role: "foliage" }),
    p("pine-r1", "cone", [0.54, 0.34, 0.35], [0.15, 0.4, 8], pine, { role: "foliage" })
  );

  return parts;
}

function buildSydneyOperaParts(): AiSculpturePart[] {
  const sail = "#f8fafc";
  const podium = "#d6b88e";
  const glass = "#38bdf8";
  return [
    p("podium", "box", [0, 0.12, 0], [1.28, 0.24, 0.84], podium, { role: "base" }),
    p("water-lip", "cylinder", [0, 0.02, 0], [0.78, 0.82, 0.05, 16], "#22b8e8", { role: "water" }),
    // Iconic billowing overlapping Opera House shell sails
    p("sail-1", "cone", [-0.34, 0.56, 0.04], [0.32, 0.72, 10], sail, { scale: [0.82, 1.0, 1.25], rot: [0, 0, 0.18], role: "roof" }),
    p("sail-2", "cone", [-0.08, 0.68, -0.02], [0.36, 0.94, 10], sail, { scale: [0.85, 1.0, 1.3], rot: [0, 0, 0.12], role: "roof" }),
    p("sail-3", "cone", [0.22, 0.58, 0.06], [0.32, 0.74, 10], sail, { scale: [0.82, 1.0, 1.22], rot: [0, 0, 0.15], role: "roof" }),
    p("sail-4", "cone", [0.46, 0.42, 0.12], [0.24, 0.46, 10], "#e2e8f0", { scale: [0.85, 1.0, 1.15], rot: [0, 0, -0.14], role: "roof" }),
    p("glass-1", "box", [-0.08, 0.34, 0.24], [0.26, 0.22, 0.08], glass, { role: "accent" }),
    p("glass-2", "box", [0.22, 0.32, 0.26], [0.22, 0.18, 0.08], glass, { role: "accent" }),
  ];
}

function buildColosseumParts(): AiSculpturePart[] {
  const stone = "#e6cfa8";
  const shadow = "#b89668";
  const arch = "#4a3728";
  const parts: AiSculpturePart[] = [
    p("base", "cylinder", [0, 0.07, 0], [0.68, 0.72, 0.14, 16], "#c7ae83", { scale: [1.14, 1, 0.9], role: "base" }),
    p("tier-1", "cylinder", [0, 0.26, 0], [0.62, 0.64, 0.26, 16], stone, { scale: [1.12, 1, 0.88], role: "main" }),
    p("tier-2", "cylinder", [0, 0.50, 0], [0.58, 0.60, 0.24, 16], stone, { scale: [1.12, 1, 0.88], role: "main" }),
    // Iconic stepped broken outer wall rising higher on the north side
    p("tier-3", "cylinder", [0, 0.72, -0.06], [0.54, 0.56, 0.22, 14], shadow, { scale: [1.05, 1, 0.72], role: "roof" }),
    p("arena", "cylinder", [0, 0.42, 0], [0.42, 0.42, 0.06, 16], "#d9b98b", { scale: [1.08, 1, 0.84], role: "accent" }),
  ];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(
      p(`arch-${i}`, "box", [Math.cos(a) * 0.64, 0.36, Math.sin(a) * 0.50], [0.09, 0.16, 0.09], arch, {
        rot: [0, -a, 0],
        role: "accent",
      })
    );
  }
  return parts;
}

function buildTajMahalParts(): AiSculpturePart[] {
  const marble = "#f8fafc";
  const gold = "#f59e0b";
  const parts: AiSculpturePart[] = [
    p("plinth", "box", [0, 0.10, 0], [1.16, 0.20, 1.06], "#e2e8f0", { role: "base" }),
    p("pool", "box", [0, 0.03, 0.62], [0.24, 0.04, 0.34], "#38bdf8", { role: "water" }),
    p("hall", "box", [0, 0.44, 0], [0.68, 0.48, 0.68], marble, { role: "main" }),
    p("arch-door", "box", [0, 0.38, 0.35], [0.22, 0.34, 0.04], "#475569", { role: "accent" }),
    // Iconic marble onion dome + golden finial
    p("dome-base", "cylinder", [0, 0.76, 0], [0.24, 0.26, 0.16, 16], marble, { role: "roof" }),
    p("dome", "sphere", [0, 0.96, 0], [0.29], marble, { scale: [1, 1.12, 1], role: "roof" }),
    p("finial", "cone", [0, 1.32, 0], [0.04, 0.18, 8], gold, { role: "accent" }),
  ];
  // 4 slender corner minarets
  [
    [-0.48, -0.44],
    [0.48, -0.44],
    [-0.48, 0.44],
    [0.48, 0.44],
  ].forEach(([mx, mz], i) => {
    parts.push(
      p(`minaret-${i}`, "cylinder", [mx, 0.56, mz], [0.045, 0.06, 0.76, 10], marble, { role: "main" }),
      p(`minaret-cap-${i}`, "sphere", [mx, 0.98, mz], [0.055], gold, { role: "roof" })
    );
  });
  return parts;
}

function buildGoldenGateParts(): AiSculpturePart[] {
  const red = "#e04a32";
  const deck = "#475569";
  return [
    p("water", "cylinder", [0, 0.03, 0], [0.76, 0.78, 0.05, 16], "#1d8fe1", { role: "water" }),
    p("deck", "box", [0, 0.28, 0], [1.34, 0.07, 0.24], deck, { role: "base" }),
    // Left Art-Deco suspension tower
    p("tL-a", "box", [-0.36, 0.62, -0.10], [0.08, 1.12, 0.08], red, { role: "main" }),
    p("tL-b", "box", [-0.36, 0.62, 0.10], [0.08, 1.12, 0.08], red, { role: "main" }),
    p("tL-c1", "box", [-0.36, 0.72, 0], [0.07, 0.07, 0.24], red, { role: "accent" }),
    p("tL-c2", "box", [-0.36, 1.06, 0], [0.07, 0.07, 0.24], red, { role: "accent" }),
    // Right Art-Deco suspension tower
    p("tR-a", "box", [0.36, 0.62, -0.10], [0.08, 1.12, 0.08], red, { role: "main" }),
    p("tR-b", "box", [0.36, 0.62, 0.10], [0.08, 1.12, 0.08], red, { role: "main" }),
    p("tR-c1", "box", [0.36, 0.72, 0], [0.07, 0.07, 0.24], red, { role: "accent" }),
    p("tR-c2", "box", [0.36, 1.06, 0], [0.07, 0.07, 0.24], red, { role: "accent" }),
    // Sweeping cable arcs
    p("cable-mid", "torus", [0, 1.08, 0.10], [0.38, 0.022], red, { rot: [0, 0, Math.PI], role: "accent" }),
    p("cable-mid2", "torus", [0, 1.08, -0.10], [0.38, 0.022], red, { rot: [0, 0, Math.PI], role: "accent" }),
  ];
}

function buildOrientalPearlParts(): AiSculpturePart[] {
  const pink = "#ec4899";
  const silver = "#e2e8f0";
  return [
    p("base", "cylinder", [0, 0.08, 0], [0.46, 0.56, 0.16, 14], silver, { role: "base" }),
    p("leg-1", "cylinder", [-0.22, 0.28, 0.16], [0.045, 0.06, 0.48, 8], silver, { rot: [0.32, 0, -0.4], role: "main" }),
    p("leg-2", "cylinder", [0.22, 0.28, 0.16], [0.045, 0.06, 0.48, 8], silver, { rot: [0.32, 0, 0.4], role: "main" }),
    p("leg-3", "cylinder", [0, 0.28, -0.24], [0.045, 0.06, 0.48, 8], silver, { rot: [-0.42, 0, 0], role: "main" }),
    p("shaft", "cylinder", [0, 0.72, 0], [0.075, 0.095, 1.12, 12], silver, { role: "main" }),
    p("orb-big", "sphere", [0, 0.52, 0], [0.24], pink, { role: "accent" }),
    p("orb-mid", "sphere", [0, 1.02, 0], [0.18], pink, { role: "accent" }),
    p("orb-top", "sphere", [0, 1.28, 0], [0.09], "#f472b6", { role: "roof" }),
    p("spire", "cone", [0, 1.52, 0], [0.028, 0.36, 8], silver, { role: "roof" }),
  ];
}

function buildStonehengeParts(): AiSculpturePart[] {
  const stone = "#94a3b8";
  const darkStone = "#64748b";
  const parts: AiSculpturePart[] = [
    p("turf", "cylinder", [0, 0.05, 0], [0.68, 0.74, 0.10, 16], "#7cc422", { role: "base" }),
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 0.42;
    const z = Math.sin(a) * 0.42;
    parts.push(
      p(`pillar-${i}a`, "box", [x - Math.sin(a) * 0.1, 0.34, z + Math.cos(a) * 0.1], [0.11, 0.52, 0.09], i % 2 === 0 ? stone : darkStone, { rot: [0, -a, 0], role: "main" }),
      p(`pillar-${i}b`, "box", [x + Math.sin(a) * 0.1, 0.34, z - Math.cos(a) * 0.1], [0.11, 0.52, 0.09], i % 2 === 0 ? darkStone : stone, { rot: [0, -a, 0], role: "main" }),
      p(`lintel-${i}`, "box", [x, 0.62, z], [0.13, 0.10, 0.34], stone, { rot: [0, -a, 0], role: "roof" })
    );
  }
  return parts;
}

function buildGreatWallParts(): AiSculpturePart[] {
  const brick = "#cbd5e1";
  const ridge = "#65a30d";
  const tower = "#94a3b8";
  return [
    p("hill-l", "rock", [-0.36, 0.24, 0.06], [0.46], ridge, { scale: [1.1, 0.72, 0.9], role: "base" }),
    p("hill-r", "rock", [0.36, 0.42, -0.08], [0.52], "#4d7c0f", { scale: [1.15, 0.95, 0.9], role: "base" }),
    p("wall-1", "box", [-0.26, 0.44, 0.08], [0.56, 0.24, 0.18], brick, { rot: [0, 0.25, 0.22], role: "main" }),
    p("wall-2", "box", [0.18, 0.62, -0.02], [0.56, 0.24, 0.18], brick, { rot: [0, -0.22, 0.32], role: "main" }),
    p("tower-l", "box", [-0.46, 0.52, 0.12], [0.24, 0.36, 0.24], tower, { role: "accent" }),
    p("tower-r", "box", [0.42, 0.86, -0.08], [0.28, 0.42, 0.28], tower, { role: "accent" }),
    p("flag", "box", [0.48, 1.18, -0.08], [0.14, 0.09, 0.02], "#ef4444", { role: "flag" }),
    p("pole", "cylinder", [0.42, 1.12, -0.08], [0.014, 0.014, 0.22, 6], "#475569", { role: "flag" }),
  ];
}

function buildPisaTowerParts(): AiSculpturePart[] {
  const cream = "#f5f0e1";
  const parts: AiSculpturePart[] = [
    p("base", "cylinder", [0, 0.06, 0], [0.42, 0.48, 0.12, 16], "#cbd5e1", { role: "base" }),
  ];
  for (let i = 0; i < 6; i++) {
    const tiltX = i * 0.042;
    parts.push(
      p(`tier-${i}`, "cylinder", [tiltX, 0.22 + i * 0.20, 0], [0.21, 0.22, 0.18, 14], i % 2 === 0 ? cream : "#e7dec8", {
        rot: [0, 0, -0.14],
        role: "main",
      })
    );
  }
  parts.push(
    p("belfry", "cylinder", [0.26, 1.40, 0], [0.14, 0.15, 0.18, 14], cream, { rot: [0, 0, -0.14], role: "roof" })
  );
  return parts;
}

function buildHotAirBalloonCappadociaParts(colors: [string, string, string]): AiSculpturePart[] {
  return [
    p("canyon-base", "rock", [0, 0.18, 0], [0.56], "#d4a373", { scale: [1.3, 0.55, 1.1], role: "base" }),
    p("chimney-1", "cone", [-0.32, 0.48, 0.12], [0.16, 0.56, 8], "#c98b5b", { role: "main" }),
    p("chimney-2", "cone", [0.34, 0.44, -0.1], [0.14, 0.48, 8], "#b87a4b", { role: "main" }),
    p("balloon-1", "sphere", [-0.05, 1.06, 0], [0.28], colors[0], { scale: [1, 1.18, 1], role: "roof" }),
    p("band-1", "torus", [-0.05, 1.06, 0], [0.27, 0.036], colors[2], { rot: [Math.PI / 2, 0, 0], role: "accent" }),
    p("basket-1", "box", [-0.05, 0.68, 0], [0.1, 0.09, 0.1], "#92400e", { role: "accent" }),
    p("balloon-2", "sphere", [0.36, 0.92, 0.14], [0.16], colors[1], { scale: [1, 1.15, 1], role: "roof" }),
  ];
}

function buildCastleParts(colors: [string, string, string]): AiSculpturePart[] {
  return [
    p("base", "box", [0, 0.28, 0], [0.76, 0.56, 0.68], "#f8fafc", { role: "main" }),
    p("door", "box", [0, 0.18, 0.35], [0.18, 0.28, 0.04], "#7c4a26", { role: "accent" }),
    p("tower-c", "cylinder", [0, 0.72, -0.05], [0.17, 0.19, 0.68, 12], "#f8fafc", { role: "main" }),
    p("roof-c", "cone", [0, 1.24, -0.05], [0.24, 0.42, 12], colors[0], { role: "roof" }),
    p("tower-l", "cylinder", [-0.36, 0.56, 0.22], [0.12, 0.13, 0.56, 10], "#f1f5f9", { role: "main" }),
    p("roof-l", "cone", [-0.36, 0.98, 0.22], [0.17, 0.30, 10], colors[1], { role: "roof" }),
    p("tower-r", "cylinder", [0.36, 0.56, 0.22], [0.12, 0.13, 0.56, 10], "#f1f5f9", { role: "main" }),
    p("roof-r", "cone", [0.36, 0.98, 0.22], [0.17, 0.30, 10], colors[1], { role: "roof" }),
    p("flag", "box", [0.06, 1.48, -0.05], [0.12, 0.07, 0.02], colors[2], { role: "flag" }),
  ];
}

function buildOnsenVolcanoParts(colors: [string, string, string]): AiSculpturePart[] {
  return [
    p("rock-base", "rock", [0, 0.24, -0.1], [0.64], "#57534e", { scale: [1.25, 0.68, 1.1], role: "base" }),
    p("volcano", "cone", [-0.2, 0.76, -0.22], [0.42, 0.88, 10], "#78716c", { role: "main" }),
    p("lava", "sphere", [-0.2, 1.18, -0.22], [0.12], "#fb923c", { emissive: "#ea580c", role: "light" }),
    p("pool-rim", "torus", [0.22, 0.32, 0.22], [0.32, 0.08], "#78716c", { rot: [Math.PI / 2, 0, 0], role: "base" }),
    p("pool-water", "cylinder", [0.22, 0.32, 0.22], [0.29, 0.29, 0.05, 16], "#2dd4bf", { emissive: "#0d9488", role: "water" }),
    p("pavilion-roof", "cone", [0.34, 0.68, 0.1], [0.28, 0.18, 4], colors[0], { rot: [0, Math.PI / 4, 0], role: "roof" }),
    p("steam-1", "sphere", [0.16, 0.56, 0.24], [0.09], "#ffffff", { role: "cloud" }),
    p("steam-2", "sphere", [0.28, 0.70, 0.18], [0.07], "#ffffff", { role: "cloud" }),
  ];
}

function buildGenericCompositionalParts(
  prompt: string,
  biome: BiomeType,
  colors: [string, string, string]
): AiSculpturePart[] {
  const text = prompt.toLowerCase();
  const [c1, c2, c3] = colors;

  if (biome === "mountain" || /山|峰|冰川|雪|峡谷|火山/.test(text)) {
    return [
      p("base", "rock", [0, 0.2, 0], [0.64], "#78716c", { scale: [1.25, 0.55, 1.1], role: "base" }),
      p("peak-1", "cone", [0, 0.76, -0.05], [0.54, 1.12, 9], c1, { role: "main" }),
      p("snow-1", "cone", [0, 1.14, -0.05], [0.22, 0.38, 9], "#ffffff", { role: "snow" }),
      p("peak-2", "cone", [-0.42, 0.52, 0.14], [0.34, 0.72, 8], c2, { role: "main" }),
      p("cabin", "box", [0.38, 0.32, 0.28], [0.28, 0.24, 0.24], "#fff7ed", { role: "accent" }),
      p("cabin-roof", "cone", [0.38, 0.52, 0.28], [0.24, 0.18, 4], c3, { rot: [0, Math.PI / 4, 0], role: "roof" }),
    ];
  }
  if (biome === "coast" || /海|岛|灯塔|沙滩|湾|渔村|邮轮|帆船/.test(text)) {
    return [
      p("sand", "cylinder", [0, 0.08, 0], [0.68, 0.74, 0.16, 16], "#f6de9c", { role: "base" }),
      p("villa", "box", [-0.14, 0.36, 0], [0.56, 0.42, 0.48], "#ffffff", { role: "main" }),
      p("dome", "sphere", [-0.14, 0.62, 0], [0.24], c1, { role: "roof" }),
      p("tower", "cylinder", [0.34, 0.54, -0.08], [0.12, 0.16, 0.78, 12], "#ffffff", { role: "main" }),
      p("tower-cap", "cone", [0.34, 1.02, -0.08], [0.16, 0.22, 12], c3, { role: "roof" }),
      p("palm-t", "cylinder", [-0.44, 0.32, 0.28], [0.04, 0.06, 0.44, 8], "#9a5b32", { rot: [0.15, 0, 0.2], role: "foliage" }),
      p("palm-top", "sphere", [-0.50, 0.56, 0.32], [0.18], "#16a34a", { scale: [1.3, 0.55, 1.3], role: "foliage" }),
    ];
  }
  if (biome === "city" || /城|楼|塔|街|夜市|咖啡|书店|摩天/.test(text)) {
    return [
      p("plaza", "box", [0, 0.08, 0], [1.06, 0.16, 0.94], "#cbd5e1", { role: "base" }),
      p("tower-main", "box", [-0.16, 0.64, -0.06], [0.42, 0.98, 0.42], c1, { role: "main" }),
      p("tower-top", "cone", [-0.16, 1.26, -0.06], [0.18, 0.30, 8], c3, { role: "roof" }),
      p("shop", "box", [0.32, 0.38, 0.14], [0.38, 0.46, 0.38], c2, { role: "main" }),
      p("awning", "box", [0.32, 0.42, 0.36], [0.40, 0.08, 0.14], c3, { rot: [0.35, 0, 0], role: "roof" }),
      p("sign", "sphere", [0.32, 0.72, 0.14], [0.1], "#fef08a", { emissive: "#f59e0b", role: "light" }),
    ];
  }
  if (biome === "forest" || /林|树|草|湖|营|牧场|花|公园/.test(text)) {
    return [
      p("meadow", "cylinder", [0, 0.07, 0], [0.68, 0.74, 0.14, 16], "#8cd61e", { role: "base" }),
      p("cabin", "box", [-0.08, 0.34, 0], [0.54, 0.40, 0.46], "#d97706", { role: "main" }),
      p("roof", "cone", [-0.08, 0.68, 0], [0.48, 0.34, 4], c1, { rot: [0, Math.PI / 4, 0], role: "roof" }),
      p("pine-1", "cone", [0.42, 0.48, -0.14], [0.22, 0.62, 8], "#15803d", { role: "foliage" }),
      p("pine-2", "cone", [-0.46, 0.42, 0.18], [0.18, 0.50, 8], "#16a34a", { role: "foliage" }),
      p("lantern", "sphere", [0.24, 0.30, 0.32], [0.07], "#fef08a", { emissive: "#f59e0b", role: "light" }),
    ];
  }
  // Heritage / Wonder default sculpted pavilion monument
  return [
    p("plinth", "box", [0, 0.10, 0], [0.96, 0.20, 0.96], "#e2e8f0", { role: "base" }),
    p("body", "cylinder", [0, 0.46, 0], [0.34, 0.38, 0.52, 10], c2, { role: "main" }),
    p("roof-1", "cone", [0, 0.84, 0], [0.58, 0.28, 8], c1, { role: "roof" }),
    p("roof-2", "cone", [0, 1.10, 0], [0.40, 0.24, 8], c1, { role: "roof" }),
    p("ornament", "sphere", [0, 1.28, 0], [0.08], c3, { emissive: c3, role: "light" }),
  ];
}

/** Semantic color extractor for natural Chinese/English prompt modifiers */
const COLOR_WORDS: [RegExp, string][] = [
  [/粉|樱花|pink|rose/i, "#f472b6"],
  [/红|朱红|red|crimson/i, "#ef4444"],
  [/蓝|海蓝|天蓝|blue|cyan/i, "#38bdf8"],
  [/紫|薰衣草|purple|violet/i, "#a855f7"],
  [/金|黄|暖黄|gold|yellow/i, "#f59e0b"],
  [/绿|抹茶|森|green|emerald/i, "#22c55e"],
  [/白|雪白|玉|white/i, "#f8fafc"],
  [/黑|玄武|暗|black|dark/i, "#334155"],
  [/橘|橙|日落|orange/i, "#f97316"],
];

function detectColorMention(text: string): string | null {
  for (const [re, hex] of COLOR_WORDS) {
    if (re.test(text)) return hex;
  }
  return null;
}

/**
 * Generates an initial AI 3D Asset Blueprint + Predefined Upgrade Category Recommendation
 * from ANY user prompt + photo color palette!
 */
export function generateLocalAiBlueprint(
  prompt: string,
  photoColors?: [string, string, string]
): AiAssetBlueprint {
  const clean = prompt.trim() || "旅行纪念微缩建筑";
  const text = clean.toLowerCase();
  const baseColors: [string, string, string] = photoColors ?? ["#38bdf8", "#f8fafc", "#f59e0b"];
  const mentionedColor = detectColorMention(clean);
  if (mentionedColor) baseColors[0] = mentionedColor;

  // 1. Recognize iconic world landmarks for true sculpted bespoke 3D miniatures!
  if (/总统山|rushmore|拉什莫尔/.test(text)) {
    return {
      name: "美国总统山微缩岩雕",
      parts: buildMountRushmoreParts(baseColors),
      biome: "mountain",
      trait: "culture",
      fallbackKind: "arch-canyon",
      primaryColor: "#a89886",
      secondaryColor: "#dfd5c5",
      accentColor: "#1c9c43",
      inferredLocation: "美国 · 南达科他州",
      upgradeReason: "「美国总统山」融合了壮阔山岩地貌与世界级人文雕刻，AI 按物理环境推荐落位「⛰️ 山川地貌」，按旅行体验点亮「🏛️ 人文古韵」风貌标签！",
      aiReply: "已为你雕刻了「美国总统山」专属 3D 微缩模型：分层花岗岩山体上浮雕了 4 座浅石色总统头像，山脚配了观景平台、小红旗与松树林。你可以直接对我说「加点积雪」「岩石深一点」或「换到奇观区」来继续微调！",
      suggestions: ["加一点山顶积雪", "多加几棵松树", "加上暖光探照灯", "把岩石颜色调暖"],
      engine: "local-ai",
    };
  }

  if (/悉尼歌剧院|sydney opera|歌剧院/.test(text)) {
    return {
      name: "悉尼歌剧院白帆壳顶",
      parts: buildSydneyOperaParts(),
      biome: "coast",
      trait: "modern",
      fallbackKind: "coastal-villa",
      primaryColor: "#f8fafc",
      secondaryColor: "#d6b88e",
      accentColor: "#38bdf8",
      inferredLocation: "澳大利亚 · 悉尼",
      upgradeReason: "「悉尼歌剧院」是海港现代建筑奇观，AI 按物理环境推荐落位「⛵ 滨水港湾」，按旅行体验点亮「🌆 摩登都市」风貌标签！",
      aiReply: "已生成「悉尼歌剧院」专属 3D 模型：四组错落叠放的白色贝壳帆顶架在海港暖石基座上。想要海边日落暖色壳顶或加灯光可以直接告诉我~",
      suggestions: ["帆顶改成晚霞暖金色", "加海港暖光路灯", "再拉高一点", "加两朵小白云"],
      engine: "local-ai",
    };
  }

  if (/斗兽场|竞技场|colosseum|罗马/.test(text)) {
    return {
      name: "罗马斗兽场拱门微缩",
      parts: buildColosseumParts(),
      biome: "heritage",
      trait: "culture",
      fallbackKind: "castle-europe",
      primaryColor: "#e6cfa8",
      secondaryColor: "#b89668",
      accentColor: "#4a3728",
      inferredLocation: "意大利 · 罗马",
      upgradeReason: "「罗马斗兽场」属于经典古文明建筑，AI 按物理环境推荐落位「🏛️ 古迹人文」，并点亮「🏛️ 人文古韵」风貌标签！",
      aiReply: "已为你搭建了三层阶梯残壁与拱廊环绕的「罗马斗兽场」3D 微缩模型！想调暖石材色或加夜景暖灯都可以继续和我对话修改。",
      suggestions: ["加夜景暖光灯", "把石材调成落日暖橘", "加几棵绿树", "放大一点"],
      engine: "local-ai",
    };
  }

  if (/泰姬陵|taj mahal|印度/.test(text)) {
    return {
      name: "泰姬陵白玉洋葱顶",
      parts: buildTajMahalParts(),
      biome: "wonder",
      trait: "culture",
      fallbackKind: "pyramid-monument",
      primaryColor: "#f8fafc",
      secondaryColor: "#f59e0b",
      accentColor: "#38bdf8",
      inferredLocation: "印度 · 阿格拉",
      upgradeReason: "「泰姬陵」是世界奇迹级陵殿建筑，AI 推荐落位「✨ 奇观梦境」高地，并点亮「🏛️ 人文古韵」风貌标签！",
      aiReply: "已雕刻完成带中央白玉洋葱圆顶、四角宣礼塔和碧蓝倒影池的「泰姬陵」3D 模型！你可以让我微调配色或加月光暖灯。",
      suggestions: ["圆顶加金色光芒", "倒影池加小花", "改成粉红晚霞色", "加两朵白云"],
      engine: "local-ai",
    };
  }

  if (/金门大桥|golden gate|旧金山|大桥/.test(text)) {
    return {
      name: "金门大桥朱红悬索塔",
      parts: buildGoldenGateParts(),
      biome: "coast",
      trait: "modern",
      fallbackKind: "bridge-canal",
      primaryColor: "#e04a32",
      secondaryColor: "#475569",
      accentColor: "#1d8fe1",
      inferredLocation: "美国 · 旧金山",
      upgradeReason: "「金门大桥」是跨海工程地标，AI 按物理环境推荐落位「⛵ 滨水港湾」，按旅行体验点亮「🌆 摩登都市」风貌标签！",
      aiReply: "已搭建国际橙双门悬索桥塔与弧形钢缆的「金门大桥」3D 模型！想要海雾白云或夜景桥灯随时告诉我。",
      suggestions: ["加几朵海雾白云", "加上桥塔暖光灯", "把桥身再拉高一点", "放到都市区"],
      engine: "local-ai",
    };
  }

  if (/东方明珠|上海|陆家嘴/.test(text)) {
    return {
      name: "东方明珠双球电视塔",
      parts: buildOrientalPearlParts(),
      biome: "city",
      trait: "modern",
      fallbackKind: "tower-spire",
      primaryColor: "#ec4899",
      secondaryColor: "#e2e8f0",
      accentColor: "#f472b6",
      inferredLocation: "中国 · 上海",
      upgradeReason: "「东方明珠」是摩登天际线代表，AI 按物理环境推荐落位「🌆 都市烟火」，并点亮「🌆 摩登都市」风貌标签！",
      aiReply: "已生成三脚斜撑 + 标志性粉红大小球体 + 针形塔尖的「东方明珠」3D 模型！想调球体颜色或加霓虹灯光随时说~",
      suggestions: ["球体加发光霓虹", "改成金色塔球", "再拉高一点", "加两朵小云"],
      engine: "local-ai",
    };
  }

  if (/巨石阵|stonehenge/.test(text)) {
    return {
      name: "巨石阵神秘石环",
      parts: buildStonehengeParts(),
      biome: "wonder",
      trait: "alpine",
      fallbackKind: "pyramid-monument",
      primaryColor: "#94a3b8",
      secondaryColor: "#7cc422",
      accentColor: "#64748b",
      inferredLocation: "英国 · 威尔特郡",
      upgradeReason: "「巨石阵」属于神秘自然人文奇观，AI 推荐落位「🌌 观星奇观」高地，并点亮「❄️ 极境奇观」风貌标签！",
      aiReply: "已在青草坡上摆出环形三石门结构的「巨石阵」3D 微缩模型！可以继续让我加神秘发光符文或小花。",
      suggestions: ["中央加神秘发光晶石", "加几棵小树", "草坪加小花", "岩石调深一点"],
      engine: "local-ai",
    };
  }

  if (/长城|great wall|八达岭|慕田峪/.test(text)) {
    return {
      name: "山脊万里长城烽火台",
      parts: buildGreatWallParts(),
      biome: "heritage",
      trait: "culture",
      fallbackKind: "pagoda-eave",
      primaryColor: "#cbd5e1",
      secondaryColor: "#65a30d",
      accentColor: "#ef4444",
      inferredLocation: "中国 · 北京",
      upgradeReason: "「万里长城」是山脊古建筑奇迹，AI 推荐落位「⛩️ 古社老城」丰富古建风貌，并点亮「🏛️ 人文古韵」标签！",
      aiReply: "已沿翠绿山脊搭建了蜿蜒城墙、双烽火台和小红旗的「万里长城」3D 微缩模型！想要秋叶红枫或雪景长城可以直接告诉我。",
      suggestions: ["加一点冬日积雪", "多加几棵松树", "加上暖光烽火灯", "放到雪峰区"],
      engine: "local-ai",
    };
  }

  if (/比萨斜塔|pisa/.test(text)) {
    return {
      name: "比萨斜塔倾斜圆柱楼",
      parts: buildPisaTowerParts(),
      biome: "heritage",
      trait: "culture",
      fallbackKind: "tower-spire",
      primaryColor: "#f5f0e1",
      secondaryColor: "#e7dec8",
      accentColor: "#cbd5e1",
      inferredLocation: "意大利 · 比萨",
      upgradeReason: "「比萨斜塔」是经典欧洲历史地标，AI 推荐落位「⛩️ 古社老城」，并点亮「🏛️ 人文古韵」标签！",
      aiReply: "已生成带经典倾角的 6 层奶油大理石「比萨斜塔」3D 微缩模型！想调倾角、加绿树或暖灯都可以继续微调。",
      suggestions: ["加几棵绿树", "加一盏暖灯", "把塔身调暖一点", "加两朵白云"],
      engine: "local-ai",
    };
  }

  if (/热气球|卡帕多奇亚|土耳其|cappadocia/.test(text)) {
    return {
      name: "卡帕多奇亚热气球奇岩",
      parts: buildHotAirBalloonCappadociaParts(baseColors),
      biome: "wonder",
      trait: "alpine",
      fallbackKind: "arch-canyon",
      primaryColor: baseColors[0],
      secondaryColor: "#d4a373",
      accentColor: baseColors[2],
      inferredLocation: "土耳其 · 卡帕多奇亚",
      upgradeReason: "「热气球奇岩」极具奇幻奇观气质，AI 按物理环境推荐落位「✨ 奇观梦境」，并点亮「✨ 奇境探索」风貌标签！",
      aiReply: "已生成精灵烟囱峡谷岩柱 + 升空双热气球的 3D 微缩场景！想换气球配色或加云朵都可以直接告诉我。",
      suggestions: ["气球改成粉红色", "加几朵小白云", "加暖光灯火", "把模型放大一点"],
      engine: "local-ai",
    };
  }

  if (/迪士尼|环球影城|游乐园|主题乐园|disneyland|universal/.test(text)) {
    return {
      name: `${clean.slice(0, 6)}梦幻乐园城堡`,
      parts: buildCastleParts(["#f472b6", "#fff7ed", "#38bdf8"]),
      biome: "wonder",
      trait: "alpine",
      fallbackKind: "castle-europe",
      primaryColor: "#f472b6",
      secondaryColor: "#fff7ed",
      accentColor: "#38bdf8",
      inferredLocation: "梦幻世界 · 主题乐园",
      upgradeReason: "「梦幻主题乐园」属于奇幻梦境体验，AI 按物理环境推荐落位「✨ 奇观梦境」，按旅行体验点亮「✨ 奇境探索」风貌标签！",
      aiReply: `已为你搭建粉蓝尖顶「${clean.slice(0, 8)}」梦幻城堡！想加烟花暖灯、白云或换主色可以直接告诉我。`,
      suggestions: ["加梦幻暖光灯火", "加两朵小白云", "屋顶改成梦幻紫", "再放大一点"],
      engine: "local-ai",
    };
  }

  if (/城堡|古堡|新天鹅堡|castle/.test(text)) {
    return {
      name: `${clean.slice(0, 6)}童话尖顶古堡`,
      parts: buildCastleParts(baseColors),
      biome: "heritage",
      trait: "culture",
      fallbackKind: "castle-europe",
      primaryColor: baseColors[0],
      secondaryColor: baseColors[1],
      accentColor: baseColors[2],
      inferredLocation: "欧洲 · 童话古堡",
      upgradeReason: "「童话尖顶古堡」充满历史人文氛围，AI 按物理环境推荐落位「🏛️ 古迹人文」，并点亮「🏛️ 人文古韵」风貌标签！",
      aiReply: `已结合照片配色为你搭建了三塔尖顶「${clean.slice(0, 8)}」童话城堡！想改粉色/蓝色屋顶、加积雪或松树都可以继续对话调整。`,
      suggestions: ["屋顶改成粉红色", "加一点童话积雪", "加几棵松树", "加上暖光窗灯"],
      engine: "local-ai",
    };
  }

  if (/温泉|火山|冰岛|蓝湖|富士山|onsen|volcano/.test(text)) {
    return {
      name: `${clean.slice(0, 6)}火山温泉汤池`,
      parts: buildOnsenVolcanoParts(baseColors),
      biome: "mountain",
      trait: "nature",
      fallbackKind: "hot-spring-onsen",
      primaryColor: baseColors[0],
      secondaryColor: "#2dd4bf",
      accentColor: "#fb923c",
      inferredLocation: "地热奇境 · 山岳温泉",
      upgradeReason: "「山岳火山温泉」结合山地地貌与自然疗愈体验，AI 按物理环境推荐落位「⛰️ 山川地貌」，按旅行体验点亮「🌿 自然户外」风貌标签！",
      aiReply: "已生成玄武岩火山口 + 翡翠冒热气温泉汤池的专属 3D 模型！想要多加几棵松树、加雪或改汤屋屋顶颜色可以直接告诉我~",
      suggestions: ["火山顶加一点积雪", "加几棵松树", "汤池加暖光灯笼", "放到生态田园"],
      engine: "local-ai",
    };
  }

  // General intelligent classification into one of the 6 predefined biomes & 6 predefined traits
  let biome: BiomeType = "heritage";
  let trait: TravelTrait = "culture";
  let fallbackKind: ProceduralAssetKind = "pagoda-eave";
  if (/山|峰|雪|冰川|峡谷|徒步/.test(text)) {
    biome = "mountain";
    trait = "alpine";
    fallbackKind = "alpine-chalet";
  } else if (/海|岛|灯塔|沙滩|日落|湾|船/.test(text)) {
    biome = "coast";
    trait = "ocean";
    fallbackKind = "coastal-villa";
  } else if (/城|楼|塔|街|涩谷|东京|纽约|摩天|霓虹/.test(text)) {
    biome = "city";
    trait = "modern";
    fallbackKind = "city-skyline";
  } else if (/咖啡|书店|美食|夜市|拉面|小吃|甜品/.test(text)) {
    biome = "city";
    trait = "culinary";
    fallbackKind = "bookstore-cafe";
  } else if (/林|树|草|湖|营|牧场|花|公园|自然/.test(text)) {
    biome = "forest";
    trait = "nature";
    fallbackKind = "camp-outdoor";
  } else if (/极光|星|沙漠|金字塔|奇观|宇宙/.test(text)) {
    biome = "wonder";
    trait = "alpine";
    fallbackKind = "pyramid-monument";
  }

  const bm = BIOMES[biome];
  const tm = TRAIT_META[trait];
  return {
    name: `${clean.slice(0, 10)} · 专属微缩`,
    parts: buildGenericCompositionalParts(clean, biome, baseColors),
    biome,
    trait,
    fallbackKind,
    primaryColor: baseColors[0],
    secondaryColor: baseColors[1],
    accentColor: baseColors[2],
    inferredLocation: clean.slice(0, 12),
    upgradeReason: `AI 判断「${clean.slice(0, 10)}」最契合「${bm.icon} ${bm.short}」地貌，建议升级该区域并点亮「${tm.icon} ${tm.label}」风貌标签！`,
    aiReply: `已根据你的标题「${clean}」与照片主色，实时组合出专属 3D 微缩模型！你可以在下方对话框继续让我改配色、加积雪/松树/灯光/小红旗，或者切换升级区域。`,
    suggestions: ["屋顶换个暖配色", "加几棵小松树", "加上暖光灯笼", "再拉高一点"],
    engine: "local-ai",
  };
}

/**
 * =========================================================================
 * 2. MULTI-TURN CONVERSATIONAL 3D MODEL ITERATOR
 * Applies natural-language edits directly onto the live 3D parts JSON tree!
 * =========================================================================
 */
export function iterateLocalAiBlueprint(
  current: AiAssetBlueprint,
  instruction: string
): AiAssetBlueprint {
  const text = instruction.trim();
  const nextParts: AiSculpturePart[] = current.parts.map((pt) => ({
    ...pt,
    pos: [...pt.pos] as [number, number, number],
    args: [...pt.args],
    rot: pt.rot ? ([...pt.rot] as [number, number, number]) : undefined,
    scale: pt.scale ? ([...pt.scale] as [number, number, number]) : undefined,
  }));

  let biome = current.biome;
  let trait = current.trait;
  const changes: string[] = [];

  // 1. Check if user wants to change the predefined upgrade category (biome or trait)
  if (/雪峰|山岳|山地/.test(text)) {
    biome = "mountain";
    changes.push("升级目标切换为「🏔️ 雪峰高地」");
  } else if (/古社|古镇|老城|人文/.test(text)) {
    biome = "heritage";
    trait = "culture";
    changes.push("升级目标切换为「⛩️ 古社老城 · 🏛️ 人文古韵」");
  } else if (/都市|霓虹|城市/.test(text)) {
    biome = "city";
    trait = "modern";
    changes.push("升级目标切换为「🏙️ 霓虹都市 · 🌆 摩登都市」");
  } else if (/林间|森林|自然|户外/.test(text)) {
    biome = "forest";
    trait = "nature";
    changes.push("升级目标切换为「🌲 林间秘境 · 🌿 自然户外」");
  } else if (/南岸|港湾|海滨|海岸/.test(text)) {
    biome = "coast";
    trait = "ocean";
    changes.push("升级目标切换为「🏖️ 南岸港湾 · 🌊 蔚蓝海风」");
  } else if (/奇观|观星|极光/.test(text)) {
    biome = "wonder";
    trait = "alpine";
    changes.push("升级目标切换为「🌌 观星奇观 · ❄️ 极境奇观」");
  }

  // 2. Color edits (targeted by semantic part role if mentioned!)
  const newColor = detectColorMention(text);
  if (newColor) {
    const targetRoof = /顶|帽|帆|瓦|球|roof/i.test(text);
    const targetRock = /岩|石|山|墙|底|rock|stone/i.test(text);
    nextParts.forEach((pt) => {
      if (targetRoof && (pt.role === "roof" || pt.role === "accent")) {
        pt.color = newColor;
      } else if (targetRock && (pt.role === "main" || pt.role === "base")) {
        pt.color = newColor;
      } else if (!targetRoof && !targetRock && (pt.role === "roof" || pt.role === "accent")) {
        pt.color = newColor;
      }
    });
    changes.push(`已将对应部位配色更新为 ${newColor}`);
  } else if (/暖|日落|夕阳|晚霞/.test(text) && !/暖光|暖灯/.test(text)) {
    nextParts.forEach((pt) => {
      if (pt.role === "roof" || pt.role === "accent") pt.color = "#fb923c";
      if (pt.role === "main") pt.color = "#d6a478";
    });
    changes.push("已切换为温暖日落金色系配色");
  } else if (/深一点|暗一点/.test(text)) {
    nextParts.forEach((pt) => {
      if (pt.role === "main" || pt.role === "base") pt.color = "#6b5d50";
    });
    changes.push("已加深主体材质色调，增强厚重感");
  }

  // 3. Proportions / height / scale edits
  if (/高一点|拉高|高大/.test(text)) {
    nextParts.forEach((pt) => {
      pt.pos[1] *= 1.16;
      const sc = pt.scale ?? [1, 1, 1];
      pt.scale = [sc[0], sc[1] * 1.16, sc[2]];
    });
    changes.push("整体纵向拉高 16%，轮廓更挺拔");
  } else if (/胖一点|宽一点|壮一点/.test(text)) {
    nextParts.forEach((pt) => {
      const sc = pt.scale ?? [1, 1, 1];
      pt.scale = [sc[0] * 1.15, sc[1], sc[2] * 1.15];
    });
    changes.push("横向比例增宽 15%，更有胖乎乎黏土感");
  }

  // 4. Remove elements
  if (/去掉雪|不要雪/.test(text)) {
    const filtered = nextParts.filter((pt) => pt.role !== "snow");
    nextParts.length = 0;
    nextParts.push(...filtered);
    changes.push("已移除积雪装饰");
  }
  if (/去掉树|不要树/.test(text)) {
    const filtered = nextParts.filter((pt) => pt.role !== "foliage");
    nextParts.length = 0;
    nextParts.push(...filtered);
    changes.push("已移除周围树木");
  }

  // 5. Additive sculpted micro-elements!
  const uid = Date.now().toString(36).slice(-3);
  if (/雪|积雪|snow/i.test(text) && !/去|不/.test(text)) {
    const maxY = Math.max(...nextParts.map((pt) => pt.pos[1]), 0.8);
    nextParts.push(
      p(`ai-snow-1-${uid}`, "sphere", [0, maxY + 0.08, -0.06], [0.24], "#ffffff", { scale: [1.45, 0.42, 1.1], role: "snow" }),
      p(`ai-snow-2-${uid}`, "sphere", [-0.26, maxY - 0.08, -0.02], [0.16], "#ffffff", { scale: [1.3, 0.4, 1.0], role: "snow" }),
      p(`ai-snow-3-${uid}`, "sphere", [0.26, maxY - 0.1, -0.02], [0.16], "#ffffff", { scale: [1.3, 0.4, 1.0], role: "snow" })
    );
    changes.push("在顶部铺上了蓬松卡通积雪");
  }
  if (/树|松树|绿植|林|tree|pine/i.test(text) && !/去|不/.test(text)) {
    nextParts.push(
      p(`ai-tree-1-${uid}`, "cone", [-0.58, 0.36, 0.24], [0.16, 0.42, 8], "#15803d", { role: "foliage" }),
      p(`ai-tree-2-${uid}`, "cone", [0.58, 0.34, 0.26], [0.15, 0.38, 8], "#16a34a", { role: "foliage" })
    );
    changes.push("在底座两侧种上了手绘小青松");
  }
  if (/灯|发光|暖光|霓虹|灯笼|light|glow/i.test(text)) {
    nextParts.push(
      p(`ai-lamp-1-${uid}`, "sphere", [-0.36, 0.36, 0.46], [0.075], "#fef08a", { emissive: "#f59e0b", role: "light" }),
      p(`ai-lamp-2-${uid}`, "sphere", [0.36, 0.36, 0.46], [0.075], "#fef08a", { emissive: "#f59e0b", role: "light" })
    );
    changes.push("点亮了暖黄色微缩灯笼/探照灯");
  }
  if (/旗|小旗|flag/i.test(text)) {
    const maxY = Math.max(...nextParts.map((pt) => pt.pos[1]), 0.8);
    nextParts.push(
      p(`ai-flag-pole-${uid}`, "cylinder", [0.04, maxY + 0.18, 0], [0.014, 0.016, 0.34, 6], "#475569", { role: "flag" }),
      p(`ai-flag-cloth-${uid}`, "box", [0.13, maxY + 0.30, 0], [0.16, 0.10, 0.02], "#ef4444", { role: "flag" })
    );
    changes.push("在最高点插上了一面迎风小红旗");
  }
  if (/云|白云|雾|cloud/i.test(text)) {
    const maxY = Math.max(...nextParts.map((pt) => pt.pos[1]), 0.8);
    nextParts.push(
      p(`ai-cloud-1-${uid}`, "sphere", [-0.46, maxY + 0.12, -0.18], [0.14], "#ffffff", { scale: [1.4, 0.75, 1.0], role: "cloud" }),
      p(`ai-cloud-2-${uid}`, "sphere", [0.46, maxY + 0.06, -0.16], [0.12], "#ffffff", { scale: [1.35, 0.72, 1.0], role: "cloud" })
    );
    changes.push("在建筑上空飘起了蓬松白云");
  }
  if (/花|野花|flower/i.test(text)) {
    const fCols = ["#f472b6", "#fde047", "#ffffff", "#93c5fd"];
    fCols.forEach((fc, idx) => {
      const a = idx * 1.4 - 1.8;
      nextParts.push(
        p(`ai-fl-${idx}-${uid}`, "sphere", [Math.cos(a) * 0.48, 0.12, 0.36 + Math.sin(a) * 0.12], [0.055], fc, {
          scale: [1.2, 0.55, 1.2],
          role: "foliage",
        })
      );
    });
    changes.push("在底座草缘点缀了糖果色小野花");
  }
  if (/水|池|湖|河|water|pond/i.test(text)) {
    nextParts.push(
      p(`ai-pond-${uid}`, "cylinder", [0, 0.06, 0.48], [0.34, 0.36, 0.05, 16], "#38bdf8", { role: "water" })
    );
    changes.push("在前方添了一汪湛蓝小水池");
  }

  // Fallback subtle creative polish if user gave a freeform aesthetic request
  if (changes.length === 0) {
    nextParts.push(
      p(`ai-detail-${uid}`, "sphere", [0.34, 0.42, 0.36], [0.07], "#fde047", { emissive: "#f59e0b", role: "light" })
    );
    changes.push(`已结合「${text.slice(0, 14)}」微调了细节层次并添上暖光点缀`);
  }

  const bm = BIOMES[biome];
  const tm = TRAIT_META[trait];
  return {
    ...current,
    parts: nextParts,
    biome,
    trait,
    upgradeReason: `AI 推荐落位「${bm.icon} ${bm.short}」升级该区域，并点亮「${tm.icon} ${tm.label}」风貌标签！`,
    aiReply: `完成修改：${changes.join("；")}！3D 预览已实时刷新，满意的话直接点右下角种上小岛，或继续告诉我怎么改~`,
  };
}
