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

export type TrainTier = "none" | "trolley" | "steam" | "express";

export interface IslandDnaAxes {
  wilderness: number; // 🏔️ 山野自然 (mountain / forest / nature / alpine)
  story: number;      // 🎓 人文故事 (heritage / culture / campus / history)
  urban: number;      // 🌆 都市烟火 (city / modern / culinary)
  voyage: number;     // ✨ 海风奇遇 (coast / wonder / ocean / multi-city flights)
}

export type SecretRecipeId =
  | "national-parks"
  | "campus-memory"
  | "globe-trotter"
  | "festival-wonder"
  | "ice-and-ocean"
  | "full-family-kingdom";

export interface IslandRecipeStatus {
  id: SecretRecipeId;
  icon: string;
  name: string;
  unlocked: boolean;
  hint: string;
  rewardLabel: string;
  progressText: string;
}

export interface IslandDiversitySummary {
  starRating: 1 | 2 | 3 | 4 | 5;
  eraStage: 1 | 2 | 3 | 4;
  eraTitle: string;
  eraIcon: string;
  personalityIcon: string;
  personalityTitle: string;
  personalityTagline: string;
  diversityScore: number; // 0..100
  developmentScore: number; // Legacy summary score
  sceneryScore: number; // Legacy summary score
  dnaAxes: IslandDnaAxes;
  recipes: IslandRecipeStatus[];
  traitsUnlocked: TravelTrait[];
  uniqueAssetKinds: number;
  /** Tiny-Glade & EYEZMAZE 4-axis contextual procedural scene evolutions! */
  trainTier: TrainTier;
  hasWildflowers: boolean;
  hasStreetLamps: boolean;
  hasBeachDetails: boolean;
  hasFestiveBunting: boolean;
  hasWaterfallRainbow: boolean;
  hasPaperPlanes: boolean;
  hasSkyLanterns: boolean;
  hasPropellerPlane: boolean;
  hasMiniUfo: boolean;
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
  familyCount: 1 | 2 | 3 | 4;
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

  // Always keep the current real calendar year (e.g. 2026) available even when it has 0 trips,
  // so deleting all trips on the current year leaves a fresh empty island instead of hiding the year!
  const curRealYear = String(new Date().getFullYear());
  if (!byYear.has(curRealYear)) {
    byYear.set(curRealYear, []);
  }

  const sortedYears = Array.from(byYear.keys()).sort((a, b) => {
    const da = a.match(/^demo\s*(\d+)$/i);
    const db = b.match(/^demo\s*(\d+)$/i);
    if (da && db) return parseInt(da[1], 10) - parseInt(db[1], 10);
    if (da) return -1;
    if (db) return 1;
    return a.localeCompare(b);
  });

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

  // Preserve player's exact planting sequence (`visibleTripIds`) for authentic GROW Island turn-by-turn synergy!
  const visibleSet = visibleTripIds ? new Set(visibleTripIds) : null;
  const tripsOnIsland = visibleSet
    ? allYearTrips.filter((t) => visibleSet.has(t.id))
    : allYearTrips;

  const tripById = new Map(allYearTrips.map((t) => [t.id, t] as const));
  const orderedPlantedTrips: FootprintTrip[] = visibleTripIds
    ? visibleTripIds
        .map((id) => tripById.get(id))
        .filter((t): t is FootprintTrip => Boolean(t))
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

  // Track the exact turn index when each biome was FIRST planted by the player
  const firstTurnByBiome: Partial<Record<BiomeType, number>> = {};
  orderedPlantedTrips.forEach((tr, turnIdx) => {
    if (firstTurnByBiome[tr.biome] === undefined) {
      firstTurnByBiome[tr.biome] = turnIdx;
    }
  });

  const revealedOrder: BiomeType[] =
    activeBiomesOrder ??
    [...BIOME_ORDER]
      .filter((b) => grouped[b].length > 0)
      .sort((a, b) => (firstTurnByBiome[a] ?? 999) - (firstTurnByBiome[b] ?? 999));

  // Logical ecological/cultural partners for intuitive GROW Island chain-reaction leveling!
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

    // Authentic EYEZMAZE GROW Island Turn-Based Synergy Curve:
    // - Planting a stamp awakens its biome at LV.1 (1.0 base growth).
    // - Additional stamps in the same biome add +1.0 each.
    // - Every SUBSEQUENT stamp planted on later turns nourishes already-planted biomes:
    //   +0.65 growth when a logical partner biome is planted after `b`, +0.25 natural turn aging otherwise!
    // - Early-planted seeds have turns to mature all the way to LV.3 MAX (LV.18/18 perfect game!),
    //   while seeds planted on the very last turn stay LV.1-LV.2 — genuine GROW puzzle replayability!
    const [p1, p2] = LOGICAL_PARTNERS[b];
    const partnerCount = (revealedSet.has(p1) ? 1 : 0) + (revealedSet.has(p2) ? 1 : 0);
    const firstTurn = firstTurnByBiome[b] ?? 0;
    let turnSynergy = 0;
    for (let ti = firstTurn + 1; ti < orderedPlantedTrips.length; ti++) {
      const laterBiome = orderedPlantedTrips[ti].biome;
      if (laterBiome === b) continue;
      if (laterBiome === p1 || laterBiome === p2) {
        turnSynergy += 0.65;
      } else {
        turnSynergy += 0.25;
      }
    }

    const ownExtra = Math.max(0, bTrips.length - 1);
    const growthPoints = 1.0 + ownExtra * 1.0 + turnSynergy + partnerCount * 0.35;
    const level: 1 | 2 | 3 =
      growthPoints >= 2.85 ? 3 : growthPoints >= 1.85 ? 2 : 1;

    biomes[b] = { biome: b, level, extraCount: ownExtra, trips: bTrips };
  }

  const activeCount = BIOME_ORDER.filter((b) => biomes[b].level > 0).length;
  const maxBiomeCount = BIOME_ORDER.filter((b) => biomes[b].level === 3).length;
  const totalLevel = BIOME_ORDER.reduce((s, b) => s + biomes[b].level, 0);
  const activeTrips = revealedOrder.flatMap((b) => grouped[b]);
  const activeTripCount = activeTrips.length;

  const countries = new Set(activeTrips.map((t) => extractCountry(t.location)));
  const uniqueCountryCount = countries.size;
  const uniqueLocations = new Set(
    activeTrips.map((t) => (t.location || t.title || "").trim().toLowerCase()).filter(Boolean)
  );
  const uniquePlaceCount = uniqueLocations.size;

  // 4 Clear GROW Island Era Stages (gives crisp 4-Act progression from 1 -> 12 trips!)
  const eraStage: 1 | 2 | 3 | 4 =
    activeTripCount >= 9 || totalLevel >= 16
      ? 4
      : activeTripCount >= 6 || totalLevel >= 10
      ? 3
      : activeTripCount >= 3 || totalLevel >= 5
      ? 2
      : 1;

  // Family 2 Adults + 2 Kids progression synced directly to the 4 Island Eras!
  const familyCount: 1 | 2 | 3 | 4 = eraStage;

  // ================= SECRET RECIPES CODEX (EYEZMAZE Discovery Loop!) =================
  const parkTrips = biomes.mountain.trips.length + biomes.forest.trips.length;
  const heritageTrips = biomes.heritage.trips.length;
  const cityWonderLv = biomes.city.level + biomes.wonder.level;

  const recipes: IslandRecipeStatus[] = [
    {
      id: "national-parks",
      icon: "🏔️",
      name: "国家公园收藏家",
      unlocked: parkTrips >= 3,
      hint: "在山川与生态区累计记录 3 处自然秘境",
      rewardLabel: "解锁高地瀑布 + 七彩彩虹拱",
      progressText: `${Math.min(3, parkTrips)}/3`,
    },
    {
      id: "campus-memory",
      icon: "🎓",
      name: "青春与人文巡礼",
      unlocked: heritageTrips >= 2,
      hint: "在古迹人文区留下至少 2 处校园或人文记忆",
      rewardLabel: "解锁庆典彩旗 + 纸飞机与夜景许愿灯",
      progressText: `${Math.min(2, heritageTrips)}/2`,
    },
    {
      id: "globe-trotter",
      icon: "🌍",
      name: "跨城飞行家",
      unlocked: uniqueCountryCount >= 2 || uniquePlaceCount >= 3,
      hint: "足迹跨越 ≥ 3 座城市或 ≥ 2 个国家",
      rewardLabel: "解锁高空复古螺旋桨小飞机绕岛巡航",
      progressText: uniqueCountryCount >= 2 ? `${uniqueCountryCount}国` : `${Math.min(3, uniquePlaceCount)}/3城`,
    },
    {
      id: "festival-wonder",
      icon: "🏆",
      name: "盛事与奇观见证者",
      unlocked: biomes.city.level >= 2 && biomes.wonder.level >= 2,
      hint: "将都市烟火与奇观梦境双双升至 LV.2",
      rewardLabel: "解锁屋顶极光露天影院",
      progressText: `LV.${Math.min(4, cityWonderLv)}/4`,
    },
    {
      id: "ice-and-ocean",
      icon: "🌊",
      name: "山海交响曲",
      unlocked: biomes.mountain.level >= 2 && biomes.coast.level >= 2,
      hint: "将山川地貌与滨水港湾双双升至 LV.2",
      rewardLabel: "解锁椰子冰川滑道机关",
      progressText: `${biomes.mountain.level >= 2 ? 1 : 0}+${biomes.coast.level >= 2 ? 1 : 0}/2`,
    },
    {
      id: "full-family-kingdom",
      icon: "👨‍👩‍👧‍👦",
      name: "四口奇旅王国",
      unlocked: activeCount >= 6 && (totalLevel >= 16 || activeTripCount >= 10),
      hint: "点亮全部 6 大地貌，且年度成长达 LV.16（或记录 10 站）",
      rewardLabel: "一家四口满员齐聚 + 6/6 全满解锁萌版小 UFO",
      progressText: `LV.${Math.min(16, totalLevel)}/16`,
    },
  ];
  const unlockedRecipeSet = new Set(recipes.filter((r) => r.unlocked).map((r) => r.id));

  // ================= CROSS-BIOME CHEMICAL REACTION COMBOS =================
  const combos: ComboId[] = [];
  if (unlockedRecipeSet.has("ice-and-ocean")) {
    combos.push("ice-coconut-slide");
  }
  if (biomes.heritage.level >= 2 && biomes.coast.level >= 2) {
    combos.push("lantern-jellyfish");
  }
  if (unlockedRecipeSet.has("festival-wonder")) {
    combos.push("rooftop-aurora-cinema");
  }
  if (maxBiomeCount >= 2 && eraStage >= 3) {
    combos.push("film-coaster");
  }
  if (unlockedRecipeSet.has("globe-trotter") && activeCount >= 2) {
    combos.push("suitcase-airdrop");
  }

  // ================= ANNUAL SECRET ENDING (Based on Year's Travel DNA!) =================
  let secretEnding: SecretEndingId | null = null;
  if (endingOverride) {
    secretEnding = endingOverride;
  } else if (eraStage >= 3 && activeCount >= 4) {
    const natureChillScore =
      biomes.coast.trips.length + biomes.forest.trips.length;
    const wonderScore =
      biomes.wonder.trips.length + biomes.mountain.trips.length;

    if (unlockedRecipeSet.has("full-family-kingdom") && combos.length >= 3) {
      secretEnding = "next-year-balloon";
    } else if (activeTripCount >= 8 || (biomes.city.level >= 3 && wonderScore <= 2)) {
      secretEnding = "time-capsule-rocket";
    } else if (wonderScore >= 2 && biomes.wonder.level >= 2) {
      secretEnding = "ufo-tourists";
    } else if (natureChillScore >= 2) {
      secretEnding = "cloud-whale";
    } else {
      secretEnding = "next-year-balloon";
    }
  }

  // 4-Act Visual Infrastructure Evolution (visible stage-by-stage growth during ▶ replay!)
  const hasWaterfall =
    unlockedRecipeSet.has("national-parks") || biomes.mountain.level >= 3;
  const hasHotAirBalloon =
    eraStage >= 2 && (biomes.forest.level >= 2 || activeTripCount >= 4 || secretEnding === "next-year-balloon");

  let skyMode: "day" | "sunset" | "aurora" = "day";
  if (biomes.wonder.level >= 3 || secretEnding === "ufo-tourists") {
    skyMode = "aurora";
  } else if (eraStage >= 3) {
    skyMode = "sunset";
  }

  // ================= 4-DIMENSION TRAVEL DNA & DYNAMIC PERSONALITY ENGINE =================
  const traitSet = new Set<TravelTrait>();
  const assetKindSet = new Set<string>();
  let wildernessRaw = 0;
  let storyRaw = 0;
  let urbanRaw = 0;
  let voyageRaw = 0;

  for (const tr of activeTrips) {
    const trait = inferTraitForTrip(tr);
    traitSet.add(trait);
    const kindKey = tr.customAsset?.kind || tr.landmarkSprite || tr.biome;
    assetKindSet.add(kindKey);

    // Weighted contribution across the 4 expressive travel DNA axes (scaled so 4+ focused trips reach 100%)
    if (tr.biome === "mountain" || tr.biome === "forest") wildernessRaw += 22;
    if (trait === "nature" || trait === "alpine") wildernessRaw += 10;

    if (tr.biome === "heritage") storyRaw += 24;
    if (trait === "culture") storyRaw += 12;

    if (tr.biome === "city") urbanRaw += 24;
    if (trait === "modern" || trait === "culinary") urbanRaw += 12;

    if (tr.biome === "coast" || tr.biome === "wonder") voyageRaw += 22;
    if (trait === "ocean") voyageRaw += 10;
  }

  const dnaAxes: IslandDnaAxes = {
    wilderness: Math.min(100, wildernessRaw),
    story: Math.min(100, storyRaw),
    urban: Math.min(100, urbanRaw),
    voyage: Math.min(100, voyageRaw + Math.min(20, Math.max(0, uniquePlaceCount - 1) * 5)),
  };

  const traitsUnlocked = Array.from(traitSet);
  const unlockedRecipeCount = unlockedRecipeSet.size;

  const diversityScore = Math.min(
    100,
    activeCount * 8 +
      traitsUnlocked.length * 6 +
      unlockedRecipeCount * 5 +
      Math.min(6, assetKindSet.size) * 3
  );

  // Preserve summary scores for any legacy consumer
  const developmentScore = Math.min(100, Math.round((dnaAxes.story + dnaAxes.urban) / 2));
  const sceneryScore = Math.min(100, Math.round((dnaAxes.wilderness + dnaAxes.voyage) / 2));

  // Dynamic Annual Personality Archetype reflecting THIS year's true travel character!
  let personalityIcon = "🌱";
  let personalityTitle = "秘境启程岛";
  let personalityTagline = "种下第一批旅行照片，唤醒你的年度专属岛屿性格";

  if (activeTripCount > 0) {
    const minAxis = Math.min(dnaAxes.wilderness, dnaAxes.story, dnaAxes.urban, dnaAxes.voyage);
    const maxAxis = Math.max(dnaAxes.wilderness, dnaAxes.story, dnaAxes.urban, dnaAxes.voyage);
    if (unlockedRecipeSet.has("full-family-kingdom") || (activeTripCount >= 9 && minAxis >= 45)) {
      personalityIcon = "👑";
      personalityTitle = "全能大满贯奇旅岛";
      personalityTagline = "山野、人文、都市与海风奇遇四维齐放的梦想之年";
    } else if (dnaAxes.wilderness === maxAxis && dnaAxes.wilderness >= 45) {
      personalityIcon = "🏔️";
      personalityTitle = dnaAxes.story >= 45 ? "山野与人文巡礼岛" : "荒野自然探险岛";
      personalityTagline =
        dnaAxes.story >= 45
          ? "既有国家公园的壮阔雪山旷野，又藏着珍贵的校园与人文时光"
          : "热爱山川、国家公园与自然旷野的自由灵魂";
    } else if (dnaAxes.story === maxAxis && dnaAxes.story >= 40) {
      personalityIcon = "🎓";
      personalityTitle = "时光纪念馆之岛";
      personalityTagline = "把校园青春、古建光影与难忘记忆珍藏在立体微缩世界";
    } else if (dnaAxes.urban === maxAxis && dnaAxes.urban >= 40) {
      personalityIcon = "🌆";
      personalityTitle = "摩登烟火都会岛";
      personalityTagline = "穿梭霓虹天际线与人间烟火的活力都市收藏家";
    } else if (dnaAxes.voyage === maxAxis && dnaAxes.voyage >= 40) {
      personalityIcon = "🏆";
      personalityTitle = "海风与盛事奇遇岛";
      personalityTagline = "追逐阳光海湾、世界盛事与未知奇观的环球玩家";
    } else {
      personalityIcon = "🧭";
      personalityTitle = "自由漫游成长岛";
      personalityTagline = "每一张新足迹都在悄悄塑造这座岛的独一无二性格";
    }
  }

  // Star Rating & 4-Act Era Title (5★ now genuinely earned around 9-12 trips / LV.16+!)
  let starRating: 1 | 2 | 3 | 4 | 5 = 1;
  let eraTitle = "初登荒岛";
  let eraIcon = "🌱";
  let nextMilestoneHint = "导入第 3 处足迹进入「🏕️ 旅人营地」，迎来第 2 位伙伴与野花路灯！";

  if (eraStage === 4 && unlockedRecipeCount >= 4) {
    starRating = 5;
    eraTitle = "奇旅王国";
    eraIcon = "👑";
    nextMilestoneHint =
      totalLevel < 18
        ? `已达成五星奇旅王国（当前 LV.${totalLevel}/18）！继续补齐剩余地标冲刺满级 LV.18/18~`
        : "已达成终极 LV.18/18 五星奇旅王国！所有地貌与四口之家全部齐聚！";
  } else if (eraStage >= 3 && activeCount >= 4) {
    starRating = 4;
    eraTitle = "环岛小镇";
    eraIcon = "🚂";
    const needTrips = Math.max(0, 9 - activeTripCount);
    const needLv = Math.max(0, 16 - totalLevel);
    nextMilestoneHint =
      needTrips > 0 && needLv > 0
        ? `再添 ${Math.min(needTrips, needLv)} 处足迹（或升级至 LV.16）即可晋升五星「👑 奇旅王国」，迎来第 4 位家庭成员！`
        : "再解锁 1 个隐藏配方即可晋升五星「👑 奇旅王国」！";
  } else if (eraStage >= 2 && activeCount >= 3) {
    starRating = 3;
    eraTitle = "旅人营地";
    eraIcon = "🏕️";
    nextMilestoneHint = `还差 ${Math.max(1, 6 - activeTripCount)} 站即可进入「🚂 环岛小镇」，铺通蒸汽小火车并迎来第 3 位伙伴！`;
  } else if (activeTripCount >= 2) {
    starRating = 2;
    eraTitle = eraStage >= 2 ? "旅人营地" : "海风小村";
    eraIcon = eraStage >= 2 ? "🏕️" : "🏡";
    nextMilestoneHint =
      eraStage >= 2
        ? "探索第 3 类不同地貌即可升至三星营地，准备迎接环岛小火车！"
        : "再记录 1 处足迹即可进入「🏕️ 旅人营地」，点亮野花路灯并迎来第 2 位伙伴！";
  }

  // 3-Stage Rail Transport Evolution (EYEZMAZE Blue Trolley -> Classic Steam -> Neon Bullet Express!)
  let trainTier: TrainTier = "none";
  if (eraStage >= 4 && dnaAxes.urban >= 80) {
    trainTier = "express";
  } else if (eraStage >= 3 || combos.includes("film-coaster")) {
    trainTier = "steam";
  } else if (eraStage >= 2) {
    trainTier = "trolley";
  }
  const hasTrain = trainTier !== "none";
  const hasTrainTunnel = hasTrain && biomes.mountain.level >= 2;

  const hasWaterfallRainbow =
    hasWaterfall && (dnaAxes.wilderness >= 85 || unlockedRecipeSet.has("national-parks"));
  const hasPaperPlanes = dnaAxes.story >= 70 || unlockedRecipeSet.has("campus-memory");
  const hasSkyLanterns = hasPaperPlanes;
  const hasPropellerPlane = dnaAxes.voyage >= 70 || unlockedRecipeSet.has("globe-trotter");
  const hasMiniUfo = unlockedRecipeCount >= recipes.length || totalLevel >= 18;

  const diversity: IslandDiversitySummary = {
    starRating,
    eraStage,
    eraTitle,
    eraIcon,
    personalityIcon,
    personalityTitle,
    personalityTagline,
    diversityScore,
    developmentScore,
    sceneryScore,
    dnaAxes,
    recipes,
    traitsUnlocked,
    uniqueAssetKinds: assetKindSet.size,
    // 4-Act + 4-DNA EYEZMAZE contextual scene evolutions!
    trainTier,
    hasWildflowers: eraStage >= 2 || biomes.forest.level >= 2,
    hasStreetLamps: eraStage >= 2 || biomes.city.level >= 2 || biomes.heritage.level >= 2,
    hasBeachDetails: biomes.coast.level >= 1 || traitsUnlocked.includes("ocean"),
    hasFestiveBunting: unlockedRecipeSet.has("campus-memory") || eraStage >= 4,
    hasWaterfallRainbow,
    hasPaperPlanes,
    hasSkyLanterns,
    hasPropellerPlane,
    hasMiniUfo,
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
    familyCount,
    uniqueCountryCount,
    diversity,
  };
}
