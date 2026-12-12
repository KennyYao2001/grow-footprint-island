import {
  ARCHETYPE_ORDER,
  BIOME_ORDER,
  BiomeType,
  ComboId,
  FootprintTrip,
  IslandArchetype,
  SecretEndingId,
  TRAIT_META,
  TravelTrait,
} from "@/types/footprint";
import { allocateIslandTripSlots, IslandSlotAllocation } from "./islandSlots";

export interface IslandDiversitySummary {
  starRating: 1 | 2 | 3 | 4 | 5;
  eraTitle: string;
  eraIcon: string;
  diversityScore: number; // 0..100
  developmentScore: number; // Animal-Crossing-inspired city/culture/culinary score
  sceneryScore: number; // Animal-Crossing-inspired nature/ocean/alpine score
  traitsUnlocked: TravelTrait[];
  uniqueAssetKinds: number;
  /** Tiny-Glade-inspired contextual procedural micro-decor unlocks! */
  hasWildflowers: boolean;
  hasStreetLamps: boolean;
  hasBeachDetails: boolean;
  nextMilestoneHint: string;
}

export interface ComputedBiomeState {
  biome: BiomeType;
  level: 0 | 1 | 2 | 3;
  /** Extra expansion count when user logs multiple trips in this same category (e.g. more skyscrapers for more cities!) */
  extraCount: number;
  trips: FootprintTrip[];
}

export interface YearSummary {
  year: string;
  tripCount: number;
  archetype: IslandArchetype;
}

export interface ComputedIslandState {
  year: string;
  availableYears: YearSummary[];
  archetype: IslandArchetype;
  tripsOnIsland: FootprintTrip[];
  /** Collision-safe 12-slot physical placement across all biomes (with smart cross-biome overflow borrowing!) */
  slotAllocation: IslandSlotAllocation;
  biomes: Record<BiomeType, ComputedBiomeState>;
  // Dynamic Cross-Biome Chemical Reactions
  combos: ComboId[];
  // Dynamic Annual Secret Ending (or null if island is still early)
  secretEnding: SecretEndingId | null;
  // Legacy synergy helpers still useful for 3D scene
  hasTrain: boolean;
  hasTrainTunnel: boolean;
  hasWaterfall: boolean;
  hasHotAirBalloon: boolean;
  skyMode: "day" | "sunset" | "aurora";
  totalLevel: number;
  maxLevel: number;
  uniqueCountryCount: number;
  diversity: IslandDiversitySummary;
}

const ARCHETYPE_CYCLE: IslandArchetype[] = ARCHETYPE_ORDER;

export function extractYear(trip: FootprintTrip): string {
  const demoMatch = (trip.date || "").match(/demo\s*(\d+)/i);
  if (demoMatch) return `Demo ${demoMatch[1]}`;
  const m = (trip.date || "").match(/(20\d{2})/);
  if (m) return m[1];
  return String(new Date(trip.createdAt || Date.now()).getFullYear());
}

/** Deterministic unique island archetype per year / demo island so every island looks completely different! */
export function getArchetypeForYear(year: string): IslandArchetype {
  const demoMatch = year.match(/^demo\s*(\d+)$/i);
  if (demoMatch) {
    const idx = Math.max(0, parseInt(demoMatch[1], 10) - 1) % ARCHETYPE_CYCLE.length;
    return ARCHETYPE_CYCLE[idx];
  }
  const num = parseInt(year, 10) || 2026;
  const idx = Math.abs(num - 2024) % ARCHETYPE_CYCLE.length;
  return ARCHETYPE_CYCLE[idx];
}

function extractCountry(location: string): string {
  const part = (location || "").split(/[·,，\-\s]+/)[0]?.trim();
  return part || "未知";
}

function inferTraitForTrip(trip: FootprintTrip): TravelTrait {
  if (trip.trait) return trip.trait;
  const kind = trip.customAsset?.kind;
  if (kind === "food-stall" || kind === "bookstore-cafe") return "culinary";
  if (kind === "city-skyline" || kind === "tower-spire" || kind === "ferris-wheel") return "modern";
  if (kind === "pagoda-eave" || kind === "sakura-shrine" || kind === "bridge-canal" || kind === "castle-europe") return "culture";
  if (kind === "coastal-villa" || kind === "lighthouse-bay") return "ocean";
  if (kind === "alpine-chalet" || kind === "volcano-crater" || kind === "pyramid-monument" || kind === "arch-canyon") return "alpine";
  if (kind === "camp-outdoor" || kind === "windmill-meadow" || kind === "hot-spring-onsen") return "nature";

  const txt = `${trip.title} ${trip.location}`;
  if (/拉面|咖啡|夜市|美食|书店|小铺|cafe|ramen|market/i.test(txt)) return "culinary";
  if (trip.biome === "city") return "modern";
  if (trip.biome === "heritage") return "culture";
  if (trip.biome === "coast") return "ocean";
  if (trip.biome === "mountain" || trip.biome === "wonder") return "alpine";
  return "nature";
}

/**
 * Annual GROW Evolution + Diversity-Aware Progression Engine.
 * Synthesizes EYEZMAZE GROW synergies + Animal Crossing Development/Scenery
 * diversity balance + Tiny Glade contextual micro-decor unlocks!
 */
export function computeAnnualIslandState(
  allTrips: FootprintTrip[],
  selectedYear: string | null,
  activeBiomesOrder?: BiomeType[],
  endingOverride?: SecretEndingId | null,
  archetypeOverride?: IslandArchetype | null,
  visibleTripIds?: string[] | null
): ComputedIslandState {
  // Group all trips by Year
  const byYear = new Map<string, FootprintTrip[]>();
  for (const trip of allTrips) {
    const y = extractYear(trip);
    const list = byYear.get(y) || [];
    list.push(trip);
    byYear.set(y, list);
  }

  const sortedYears = Array.from(byYear.keys()).sort((a, b) => {
    const da = a.match(/^demo\s*(\d+)$/i);
    const db = b.match(/^demo\s*(\d+)$/i);
    if (da && db) return parseInt(da[1], 10) - parseInt(db[1], 10);
    if (da) return -1;
    if (db) return 1;
    return a.localeCompare(b);
  });
  if (sortedYears.length === 0) {
    const curYear = String(new Date().getFullYear());
    sortedYears.push(curYear);
    byYear.set(curYear, []);
  }

  const availableYears: YearSummary[] = sortedYears.map((y) => ({
    year: y,
    tripCount: (byYear.get(y) || []).length,
    archetype: getArchetypeForYear(y),
  }));

  const year =
    selectedYear && byYear.has(selectedYear)
      ? selectedYear
      : sortedYears[sortedYears.length - 1];

  const allYearTrips = [...(byYear.get(year) || [])].sort((a, b) => {
    const d = (a.date || "").localeCompare(b.date || "");
    return d !== 0 ? d : a.createdAt - b.createdAt;
  });

  // During chronological playback, reveal strictly the trips built so far in travel-date order!
  const visibleSet = visibleTripIds ? new Set(visibleTripIds) : null;
  const tripsOnIsland = visibleSet
    ? allYearTrips.filter((t) => visibleSet.has(t.id))
    : allYearTrips;

  const archetype = archetypeOverride || getArchetypeForYear(year);
  const slotAllocation = allocateIslandTripSlots(tripsOnIsland, archetype);

  const grouped: Record<BiomeType, FootprintTrip[]> = {
    mountain: [],
    heritage: [],
    city: [],
    forest: [],
    coast: [],
    wonder: [],
  };
  for (const trip of tripsOnIsland) {
    if (grouped[trip.biome]) grouped[trip.biome].push(trip);
  }

  const revealedOrder: BiomeType[] =
    activeBiomesOrder ?? BIOME_ORDER.filter((b) => grouped[b].length > 0);
  const revealedCount = revealedOrder.length;

  // Logical ecological/cultural partners for intuitive GROW synergy
  const LOGICAL_PARTNERS: Record<BiomeType, [BiomeType, BiomeType]> = {
    mountain: ["forest", "wonder"],   // 雪山融水养林谷 / 高海拔助观星
    forest: ["mountain", "coast"],    // 山水相连 / 生态海湾
    city: ["coast", "heritage"],      // 港口商贸促城市 / 古今都会联通
    heritage: ["city", "wonder"],     // 历史古都 / 文明奇观
    coast: ["city", "forest"],        // 海港贸易 / 椰林自然
    wonder: ["mountain", "heritage"], // 高原观星 / 古文明奇观
  };

  const revealedSet = new Set(revealedOrder);
  const biomes = {} as Record<BiomeType, ComputedBiomeState>;
  for (const b of BIOME_ORDER) {
    const pos = revealedOrder.indexOf(b);
    const bTrips = grouped[b];

    if (pos === -1 || bTrips.length === 0) {
      biomes[b] = { biome: b, level: 0, extraCount: 0, trips: bTrips };
      continue;
    }

    // Logical Leveling:
    // 1. Direct count of trips in this category (going to more cities -> more skyscrapers; more nature -> richer forest!)
    // 2. Logical partner synergies (only real ecological/trade/cultural pairs currently revealed!)
    const [p1, p2] = LOGICAL_PARTNERS[b];
    const partnerBonus = (revealedSet.has(p1) ? 1 : 0) + (revealedSet.has(p2) ? 1 : 0);
    const rawLevel = bTrips.length + partnerBonus;
    const level = Math.min(3, Math.max(1, rawLevel)) as 1 | 2 | 3;
    const extraCount = Math.max(0, bTrips.length - 1);

    biomes[b] = { biome: b, level, extraCount, trips: bTrips };
  }

  const activeCount = BIOME_ORDER.filter((b) => biomes[b].level > 0).length;
  const maxBiomeCount = BIOME_ORDER.filter((b) => biomes[b].level === 3).length;
  const totalLevel = BIOME_ORDER.reduce((s, b) => s + biomes[b].level, 0);

  const countries = new Set(
    revealedOrder.flatMap((b) => grouped[b]).map((t) => extractCountry(t.location))
  );
  const uniqueCountryCount = countries.size;

  // ================= CROSS-BIOME CHEMICAL REACTION COMBOS =================
  const combos: ComboId[] = [];
  if (biomes.mountain.level >= 2 && biomes.coast.level >= 2) {
    combos.push("ice-coconut-slide");
  }
  if (biomes.heritage.level >= 2 && biomes.coast.level >= 2) {
    combos.push("lantern-jellyfish");
  }
  if (biomes.city.level >= 2 && biomes.wonder.level >= 2) {
    combos.push("rooftop-aurora-cinema");
  }
  if (maxBiomeCount >= 3) {
    combos.push("film-coaster");
  }
  if (uniqueCountryCount >= 2 && activeCount >= 2) {
    combos.push("suitcase-airdrop");
  }

  // ================= ANNUAL SECRET ENDING (Based on Year's Travel DNA!) =================
  let secretEnding: SecretEndingId | null = null;
  if (endingOverride) {
    secretEnding = endingOverride;
  } else if (activeCount >= 4 && totalLevel >= 11) {
    const natureChillScore =
      biomes.coast.trips.length + biomes.forest.trips.length;
    const wonderScore =
      biomes.wonder.trips.length + biomes.mountain.trips.length;
    const activeTripsCount = revealedOrder.reduce(
      (s, b) => s + grouped[b].length,
      0
    );

    if (maxBiomeCount >= 6 && combos.length >= 3) {
      // Grand slam year -> Photo Hot-Air Balloon floating to next year's island!
      secretEnding = "next-year-balloon";
    } else if (activeTripsCount >= 6 || biomes.city.level >= 3 && wonderScore <= 2) {
      // High-density / urban adventurer year -> Annual Time Capsule Rocket!
      secretEnding = "time-capsule-rocket";
    } else if (wonderScore >= 2 && biomes.wonder.level >= 2) {
      // Aurora/Mountain wonder seeker year -> Alien UFO Tourists!
      secretEnding = "ufo-tourists";
    } else if (natureChillScore >= 2) {
      // Slow healing coast & forest year -> Cloud Whale & Soap Bubbles!
      secretEnding = "cloud-whale";
    } else {
      secretEnding = "next-year-balloon";
    }
  }

  const hasTrain =
    (biomes.city.level > 0 && biomes.heritage.level > 0) ||
    combos.includes("film-coaster") ||
    activeCount >= 4;
  const hasTrainTunnel = hasTrain && biomes.mountain.level >= 2;
  const hasWaterfall =
    biomes.mountain.level >= 3 ||
    (biomes.mountain.level >= 2 && biomes.forest.level >= 2);
  const hasHotAirBalloon =
    biomes.forest.level >= 3 ||
    secretEnding === "next-year-balloon" ||
    tripsOnIsland.length >= 5;

  let skyMode: "day" | "sunset" | "aurora" = "day";
  if (biomes.wonder.level >= 2 || secretEnding === "ufo-tourists") {
    skyMode = "aurora";
  } else if (activeCount >= 4) {
    skyMode = "sunset";
  }

  // ================= DIVERSITY-AWARE ERA & CONTEXTUAL DECOR ENGINE =================
  // Inspired by Animal Crossing (Development vs Scenery balance + anti-spam diversity),
  // Tiny Glade (context-sensitive procedural micro-decor), and GROW Island (clear Eras)!
  const activeTrips = revealedOrder.flatMap((b) => grouped[b]);
  const traitSet = new Set<TravelTrait>();
  const assetKindSet = new Set<string>();
  let developmentPts = 0;
  let sceneryPts = 0;

  for (const tr of activeTrips) {
    const trait = inferTraitForTrip(tr);
    traitSet.add(trait);
    const kindKey = tr.customAsset?.kind || tr.landmarkSprite || tr.biome;
    assetKindSet.add(kindKey);

    if (TRAIT_META[trait].axis === "development") {
      developmentPts += 20;
    } else {
      sceneryPts += 20;
    }
  }

  // Reward spread across biomes, traits, countries, and unique 3D landmark shapes (0..100)
  const traitsUnlocked = Array.from(traitSet);
  const diversityScore = Math.min(
    100,
    activeCount * 9 +
      traitsUnlocked.length * 8 +
      Math.min(5, uniqueCountryCount) * 4 +
      Math.min(6, assetKindSet.size) * 4
  );

  // Balance bonus: Animal Crossing style — high star ratings reward BOTH Development & Scenery!
  const developmentScore = Math.min(100, developmentPts + biomes.city.level * 10 + biomes.heritage.level * 8);
  const sceneryScore = Math.min(
    100,
    sceneryPts + biomes.forest.level * 9 + biomes.mountain.level * 8 + biomes.coast.level * 8
  );

  let starRating: 1 | 2 | 3 | 4 | 5 = 1;
  let eraTitle = "秘境荒岛";
  let eraIcon = "🌱";
  let nextMilestoneHint = "导入第 2 处不同风格的足迹，点亮环岛风貌！";

  if (diversityScore >= 85 && activeCount >= 5 && developmentScore >= 40 && sceneryScore >= 40) {
    starRating = 5;
    eraTitle = "满星奇旅岛";
    eraIcon = "👑";
    nextMilestoneHint = "已达成五星人文与自然双全岛！继续添加新地标可解锁双位同区陈列~";
  } else if (diversityScore >= 65 && activeCount >= 4) {
    starRating = 4;
    eraTitle = "环球奇遇岛";
    eraIcon = "✨";
    nextMilestoneHint =
      developmentScore < 40
        ? "再添 1 处城市/古建/烟火地标，达成五星人文自然双全！"
        : sceneryScore < 40
        ? "再添 1 处自然/雪山/海滨足迹，达成五星人文自然双全！"
        : "再点亮 1 块新地貌区即可晋升五星「满星奇旅岛」！";
  } else if (diversityScore >= 42 && activeCount >= 3) {
    starRating = 3;
    eraTitle = "环岛观光镇";
    eraIcon = "🚂";
    nextMilestoneHint = "探索第 4 类地貌或新国家足迹，升级四星「环球奇遇岛」并解锁更多联动！";
  } else if (activeCount >= 2 || activeTrips.length >= 2) {
    starRating = 2;
    eraTitle = "海风小村";
    eraIcon = "🏡";
    nextMilestoneHint = "点亮第 3 块地貌区即可通车环岛蒸汽小火车，晋升三星观光镇！";
  }

  const diversity: IslandDiversitySummary = {
    starRating,
    eraTitle,
    eraIcon,
    diversityScore,
    developmentScore,
    sceneryScore,
    traitsUnlocked,
    uniqueAssetKinds: assetKindSet.size,
    // Tiny Glade style contextual micro-decorations (clean, zero clutter!)
    hasWildflowers: sceneryScore >= 35 || biomes.forest.level >= 2,
    hasStreetLamps: developmentScore >= 35 || biomes.city.level >= 2 || biomes.heritage.level >= 2,
    hasBeachDetails: biomes.coast.level >= 2 || traitsUnlocked.includes("ocean"),
    nextMilestoneHint,
  };

  return {
    year,
    availableYears,
    archetype,
    tripsOnIsland,
    slotAllocation,
    biomes,
    combos,
    secretEnding,
    hasTrain,
    hasTrainTunnel,
    hasWaterfall,
    hasHotAirBalloon,
    skyMode,
    totalLevel,
    maxLevel: 18,
    uniqueCountryCount,
    diversity,
  };
}
