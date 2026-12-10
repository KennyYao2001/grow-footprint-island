import {
  BIOMES,
  BiomeType,
  ClayLandmarkId,
  FootprintTrip,
  ProceduralAssetKind,
  ProceduralAssetRecipe,
  RegionStyle,
  TRAIT_META,
  TravelTrait,
} from "@/types/footprint";
import { detectClayLandmark, detectRegionStyle } from "./regionAssets";

export interface PhotoVisualSignals {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  greeneryRatio: number;
  waterBlueRatio: number;
  snowBrightRatio: number;
  warmNightRatio: number;
  sandWarmRatio: number;
}

export interface AssetKindMeta {
  kind: ProceduralAssetKind;
  icon: string;
  label: string;
  defaultBiome: BiomeType;
  trait: TravelTrait;
  desc: string;
}

export const ASSET_KIND_CATALOG: AssetKindMeta[] = [
  { kind: "city-skyline", icon: "🏙️", label: "都市摩天楼群", defaultBiome: "city", trait: "modern", desc: "错落高楼与温暖夜景窗灯" },
  { kind: "tower-spire", icon: "🗼", label: "地标观景塔", defaultBiome: "city", trait: "modern", desc: "标志性观景高塔与顶灯" },
  { kind: "ferris-wheel", icon: "🎡", label: "海滨/都市摩天轮", defaultBiome: "city", trait: "modern", desc: "彩色轿厢旋转摩天轮" },
  { kind: "food-stall", icon: "🍜", label: "街巷风味小铺", defaultBiome: "city", trait: "culinary", desc: "条纹雨棚与暖灯特色小店" },
  { kind: "bookstore-cafe", icon: "☕", label: "转角咖啡书店", defaultBiome: "city", trait: "culinary", desc: "暖黄橱窗与露天遮阳伞" },
  { kind: "alpine-chalet", icon: "🏔️", label: "雪山木屋", defaultBiome: "mountain", trait: "alpine", desc: "积雪尖顶峰与高山木屋" },
  { kind: "volcano-crater", icon: "🌋", label: "火山地热口", defaultBiome: "mountain", trait: "alpine", desc: "玄武岩火山锥与暖橙熔岩辉光" },
  { kind: "camp-outdoor", icon: "🏕️", label: "自然露营营地", defaultBiome: "forest", trait: "nature", desc: "户外帐篷、篝火与绿树" },
  { kind: "windmill-meadow", icon: "🌾", label: "田园风车牧场", defaultBiome: "forest", trait: "nature", desc: "奶油风车塔与田野花丛" },
  { kind: "hot-spring-onsen", icon: "♨️", label: "山林温泉汤屋", defaultBiome: "forest", trait: "nature", desc: "竹篱热汤池与雾气汤屋" },
  { kind: "pagoda-eave", icon: "🏮", label: "飞檐古亭阁", defaultBiome: "heritage", trait: "culture", desc: "重檐古建与红灯笼" },
  { kind: "sakura-shrine", icon: "⛩️", label: "花树鸟居神社", defaultBiome: "heritage", trait: "culture", desc: "朱红鸟居与繁花树冠" },
  { kind: "castle-europe", icon: "🏰", label: "童话尖顶古堡", defaultBiome: "heritage", trait: "culture", desc: "欧式石砌堡垒与尖顶彩旗" },
  { kind: "bridge-canal", icon: "🌉", label: "水城石拱桥", defaultBiome: "heritage", trait: "culture", desc: "水乡拱桥与河畔彩屋" },
  { kind: "coastal-villa", icon: "🏖️", label: "海岛白屋椰林", defaultBiome: "coast", trait: "ocean", desc: "海滨露台小屋与热带椰树" },
  { kind: "lighthouse-bay", icon: "🚨", label: "海湾红白灯塔", defaultBiome: "coast", trait: "ocean", desc: "海岸条纹灯塔与礁石" },
  { kind: "pyramid-monument", icon: "🏜️", label: "奇观石碑金字塔", defaultBiome: "wonder", trait: "alpine", desc: "古文明奇观与金色顶石" },
  { kind: "arch-canyon", icon: "🪨", label: "丹霞红岩拱门", defaultBiome: "wonder", trait: "alpine", desc: "壮丽赤红天然石拱与沙丘" },
];

export const ASSET_KIND_MAP: Record<ProceduralAssetKind, AssetKindMeta> =
  ASSET_KIND_CATALOG.reduce((acc, item) => {
    acc[item.kind] = item;
    return acc;
  }, {} as Record<ProceduralAssetKind, AssetKindMeta>);

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("")
  );
}

/** Lift muddy/dark raw photo RGB into cheerful, toy-like glossy clay color */
function clayHarmonize(r: number, g: number, b: number): string {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  let h = 0;
  let s = 0;
  let l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rf) h = (gf - bf) / d + (gf < bf ? 6 : 0);
    else if (max === gf) h = (bf - rf) / d + 2;
    else h = (rf - gf) / d + 4;
    h /= 6;
  }

  // Keep clay colors bright, soft, and lively
  l = Math.max(0.38, Math.min(0.76, l * 0.9 + 0.12));
  s = Math.max(0.28, Math.min(0.78, s * 1.15 + 0.08));

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return rgbToHex(
    hue2rgb(p, q, h + 1 / 3) * 255,
    hue2rgb(p, q, h) * 255,
    hue2rgb(p, q, h - 1 / 3) * 255
  );
}

/** Extract dominant clay-harmonized colors & scene mood directly from uploaded photo */
export async function extractPhotoVisualSignals(
  imageUrl: string
): Promise<PhotoVisualSignals> {
  const fallback: PhotoVisualSignals = {
    primaryColor: "#f59e0b",
    secondaryColor: "#38bdf8",
    accentColor: "#fb7185",
    greeneryRatio: 0.15,
    waterBlueRatio: 0.15,
    snowBrightRatio: 0.1,
    warmNightRatio: 0.1,
    sandWarmRatio: 0.1,
  };

  if (typeof window === "undefined") return fallback;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let greenPx = 0;
        let bluePx = 0;
        let brightPx = 0;
        let darkWarmPx = 0;
        let sandPx = 0;
        const total = size * size;

        // Simple 3-bucket spatial color sampling (upper, mid, lower/accent)
        const buckets: { r: number; g: number; b: number; n: number }[] = [
          { r: 0, g: 0, b: 0, n: 0 },
          { r: 0, g: 0, b: 0, n: 0 },
          { r: 0, g: 0, b: 0, n: 0 },
        ];

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const lum = (r + g + b) / 3;

            if (g > r * 1.12 && g > b * 1.1 && g > 55) greenPx++;
            if (b > r * 1.15 && b > g * 0.92 && b > 80) bluePx++;
            if (lum > 205 && Math.abs(r - b) < 28) brightPx++;
            if (lum < 72 || (r > 180 && g > 110 && b < 110)) darkWarmPx++;
            if (r > 150 && g > 115 && b < 120 && r > b * 1.25) sandPx++;

            const bIdx = y < size * 0.35 ? 1 : y > size * 0.65 ? 2 : 0;
            buckets[bIdx].r += r;
            buckets[bIdx].g += g;
            buckets[bIdx].b += b;
            buckets[bIdx].n++;
          }
        }

        const avg = (b: { r: number; g: number; b: number; n: number }) =>
          b.n > 0 ? clayHarmonize(b.r / b.n, b.g / b.n, b.b / b.n) : "#f59e0b";

        resolve({
          primaryColor: avg(buckets[0]),
          secondaryColor: avg(buckets[1]),
          accentColor: avg(buckets[2]),
          greeneryRatio: greenPx / total,
          waterBlueRatio: bluePx / total,
          snowBrightRatio: brightPx / total,
          warmNightRatio: darkWarmPx / total,
          sandWarmRatio: sandPx / total,
        });
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = imageUrl;
  });
}

export interface GeneratedAssetPlan {
  biome: BiomeType;
  trait: TravelTrait;
  regionStyle: RegionStyle;
  landmarkSprite: ClayLandmarkId;
  customAsset: ProceduralAssetRecipe;
  inferredLocation: string;
  upgradeSummary: string;
  upgradeDetail: string;
}

interface KeywordRule {
  pattern: RegExp;
  biome: BiomeType;
  kind: ProceduralAssetKind;
  reason: string;
}

const KEYWORD_RULES: KeywordRule[] = [
  {
    pattern: /摩天轮|游乐场|迪士尼|环球影城|ferris|disney|universal|london eye/i,
    biome: "city",
    kind: "ferris-wheel",
    reason: "识别到地标摩天轮/游乐主题",
  },
  {
    pattern: /铁塔|晴空塔|东方明珠|电视塔|塔|tower|eiffel|skytree|spire|space needle/i,
    biome: "city",
    kind: "tower-spire",
    reason: "识别到城市观景高塔地标",
  },
  {
    pattern: /咖啡|书店|甜品|面包|法式街角|cafe|coffee|bookstore|bakery|bistro/i,
    biome: "city",
    kind: "bookstore-cafe",
    reason: "识别到文艺咖啡馆与街角书店",
  },
  {
    pattern: /拉面|夜市|小吃|美食|餐厅|居酒屋|茶馆|面馆|火锅|ramen|market|food|bar|izakaya/i,
    biome: "city",
    kind: "food-stall",
    reason: "识别到城市烟火与风味小铺",
  },
  {
    pattern: /城市|都市|霓虹|夜景|高楼|摩天|曼哈顿|纽约|东京|涩谷|新宿|香港|上海|深圳|首尔|伦敦|芝加哥|新加坡|city|downtown|skyline|metro|nyc|tokyo|shanghai|hong kong|seoul|singapore/i,
    biome: "city",
    kind: "city-skyline",
    reason: "识别到都市与天际线主题",
  },
  {
    pattern: /火山|熔岩|火山口|阿苏|长白山|夏威夷火山|volcano|crater|lava|etna/i,
    biome: "mountain",
    kind: "volcano-crater",
    reason: "识别到壮丽火山地貌奇观",
  },
  {
    pattern: /雪山|冰川|滑雪|雪峰|高原|阿尔卑斯|瑞士|玉龙|梅里|贡嘎|登山|山顶|mountain|alps|snow|glacier|ski|peak|matterhorn|swiss|jungfrau/i,
    biome: "mountain",
    kind: "alpine-chalet",
    reason: "识别到雪峰高原与高山风光",
  },
  {
    pattern: /温泉|汤屋|泡汤|箱根|登别|热海|onsen|hot spring|spa/i,
    biome: "forest",
    kind: "hot-spring-onsen",
    reason: "识别到山林温泉与治愈汤屋",
  },
  {
    pattern: /风车|牧场|田园|花海|荷兰|普罗旺斯|薰衣草|草原|windmill|meadow|farm|tulip|lavender|holland|netherlands/i,
    biome: "forest",
    kind: "windmill-meadow",
    reason: "识别到田园风车与牧场花海",
  },
  {
    pattern: /露营|徒步|森林|湖|自然|国家公园|户外|野餐|山谷|阿勒泰|新疆|九寨沟|班夫|优胜美地|forest|camp|hike|nature|lake|park|outdoor|valley|banff|yosemite/i,
    biome: "forest",
    kind: "camp-outdoor",
    reason: "识别到自然风光与户外露营",
  },
  {
    pattern: /城堡|古堡|新天鹅堡|教堂|大教堂|修道院|圣米歇尔|欧洲|布拉格|维也纳|巴塞罗那|castle|cathedral|palace|chateau|prague|europe|neuschwanstein/i,
    biome: "heritage",
    kind: "castle-europe",
    reason: "识别到欧式古堡与历史名城",
  },
  {
    pattern: /樱花|鸟居|神社|富士山|京都|奈良|镰仓|日本|sakura|torii|shrine|fuji|kyoto|nara|japan/i,
    biome: "heritage",
    kind: "sakura-shrine",
    reason: "识别到和风花树与神社意象",
  },
  {
    pattern: /水乡|运河|威尼斯|阿姆斯特丹|乌镇|周庄|桥|venice|amsterdam|canal|bridge/i,
    biome: "heritage",
    kind: "bridge-canal",
    reason: "识别到水城运河与拱桥风貌",
  },
  {
    pattern: /古镇|古城|园林|苏州|北京|故宫|寺庙|古寺|老城|罗马|heritage|old town|temple|garden|suzhou|rome/i,
    biome: "heritage",
    kind: "pagoda-eave",
    reason: "识别到古建园林与历史人文",
  },
  {
    pattern: /灯塔|港口|码头|lighthouse|harbor|port/i,
    biome: "coast",
    kind: "lighthouse-bay",
    reason: "识别到海岸灯塔与海港风貌",
  },
  {
    pattern: /海|海边|海滩|沙滩|海岛|椰树|日落海|冲浪|三亚|圣托里尼|巴厘|普吉|马尔代夫|冲绳|夏威夷|济州|厦门|青岛|beach|sea|ocean|island|coast|santorini|bali|hawaii|okinawa|maldives/i,
    biome: "coast",
    kind: "coastal-villa",
    reason: "识别到海岛海岸与度假风光",
  },
  {
    pattern: /峡谷|丹霞|红岩|大峡谷|拱门|羚羊谷|犹他|亚利桑那|canyon|arch|red rock|utah|arizona|grand canyon|antelope/i,
    biome: "wonder",
    kind: "arch-canyon",
    reason: "识别到丹霞红岩与天然峡谷拱门",
  },
  {
    pattern: /极光|星空|银河|沙漠|金字塔|埃及|摩洛哥|冰岛|天文|奇观|aurora|star|milky way|desert|pyramid|egypt|iceland|sahara|wonder/i,
    biome: "wonder",
    kind: "pyramid-monument",
    reason: "识别到极光星空/荒漠奇观",
  },
];

/**
 * Generates an interactive 3D Clay Asset Plan + Logical Upgrade Preview
 * solely from the user's photo visual signals + short title/prompt!
 */
export function generateAssetFromPhotoAndTitle(
  title: string,
  locationInput: string,
  visual: PhotoVisualSignals | null,
  existingYearTrips: FootprintTrip[]
): GeneratedAssetPlan {
  const combined = `${title} ${locationInput}`.trim();

  let biome: BiomeType = "forest";
  let kind: ProceduralAssetKind = "camp-outdoor";
  let reason = "根据照片色彩与画面氛围自动匹配";

  // 1. Check semantic title/prompt keywords first
  const matched = KEYWORD_RULES.find((r) => r.pattern.test(combined));
  if (matched) {
    biome = matched.biome;
    kind = matched.kind;
    reason = matched.reason;
  } else if (visual) {
    // 2. Fall back seamlessly to visual image analysis!
    if (visual.snowBrightRatio > 0.28) {
      biome = "mountain";
      kind = "alpine-chalet";
      reason = "照片呈现明亮冰雪色调，匹配雪峰高地";
    } else if (visual.greeneryRatio > 0.22) {
      biome = "forest";
      kind = "camp-outdoor";
      reason = "照片以自然绿意为主，匹配户外林间河谷";
    } else if (visual.waterBlueRatio > 0.26) {
      biome = "coast";
      kind = "coastal-villa";
      reason = "照片充满碧海蓝天色调，匹配南岸海滨";
    } else if (visual.sandWarmRatio > 0.28) {
      biome = "wonder";
      kind = "pyramid-monument";
      reason = "照片呈现暖金沙石色调，匹配奇观崖台";
    } else if (visual.warmNightRatio > 0.32) {
      biome = "city";
      kind = "city-skyline";
      reason = "照片呈现都市霓虹/暮色灯光，匹配霓虹城区";
    }
  }

  const inferredLocation =
    locationInput.trim() ||
    (title.trim() ? title.trim().slice(0, 12) : BIOMES[biome].short);

  const regionStyle = detectRegionStyle(combined || inferredLocation, biome);
  const landmarkSprite = detectClayLandmark(combined, biome);
  const kindMeta = ASSET_KIND_MAP[kind];

  const customAsset: ProceduralAssetRecipe = {
    kind,
    label: title.trim() ? `${kindMeta.label} · ${title.trim().slice(0, 8)}` : kindMeta.label,
    primaryColor: visual?.primaryColor || "#f59e0b",
    secondaryColor: visual?.secondaryColor || "#38bdf8",
    accentColor: visual?.accentColor || "#fb7185",
    reason,
  };

  const { summary, detail } = describeLogicalUpgrade(
    biome,
    existingYearTrips,
    kindMeta.trait
  );

  return {
    biome,
    trait: kindMeta.trait,
    regionStyle,
    landmarkSprite,
    customAsset,
    inferredLocation,
    upgradeSummary: summary,
    upgradeDetail: detail,
  };
}

/** Human-readable, intuitive logical + diversity upgrade preview! */
export function describeLogicalUpgrade(
  biome: BiomeType,
  existingYearTrips: FootprintTrip[],
  trait?: TravelTrait
): { summary: string; detail: string } {
  const sameCount = existingYearTrips.filter((t) => t.biome === biome).length + 1;
  const nextLv = Math.min(3, sameCount);

  const logicalEffects: Record<BiomeType, [string, string, string]> = {
    city: [
      "点亮「霓虹城区」LV.1：你的专属城市地标落地！",
      "城市足迹 +1 → 升级 LV.2 + 双位同区陈列：保留旧地标并新长摩天楼！",
      "城市足迹满载 → LV.3 MAX：大都会高楼群成型，激活环岛小火车与街灯！",
    ],
    forest: [
      "点亮「林间河谷」LV.1：自然绿树与你的户外资产落地！",
      "自然风光 +1 → 升级 LV.2 + 双位同区陈列：扩建绿林、清湖与草坪野花！",
      "户外探索满载 → LV.3 MAX：森林生态全盛，解锁黑胶营火音乐角！",
    ],
    mountain: [
      "点亮「雪峰高地」LV.1：高耸雪峰在北侧高地拔地而起！",
      "高山足迹 +1 → 升级 LV.2：长出连绵副峰、高山木屋与无遮挡索道！",
      "登顶满载 → LV.3 MAX：触发日照金山光环，贯通崖壁火车山洞！",
    ],
    heritage: [
      "点亮「古社老城」LV.1：你的古风地标落地西侧草坪！",
      "人文古迹 +1 → 升级 LV.2 + 双位同区陈列：新旧古建同台，红叶秋树盛开！",
      "人文底蕴满载 → LV.3 MAX：飞檐楼阁暖灯全开，点亮古城小路灯！",
    ],
    coast: [
      "点亮「南岸港湾」LV.1：海滨木码头延伸入碧蓝海湾！",
      "海岛足迹 +1 → 升级 LV.2 + 双位同区陈列：海滨地标与摇曳椰林点亮南岸！",
      "航海满载 → LV.3 MAX：升起红白旋转灯塔，白帆游艇启航出海！",
    ],
    wonder: [
      "点亮「观星崖台」LV.1：西北高地架起奇观探索营地！",
      "奇观足迹 +1 → 升级 LV.2：奇观圣殿与天文台穹顶拔地而起！",
      "探索奇观满载 → LV.3 MAX：升起悬浮黄铜浑天仪星环！",
    ],
  };

  const effectText = logicalEffects[biome][nextLv - 1];
  const traitMeta = trait ? TRAIT_META[trait] : null;
  const axisLabel =
    traitMeta?.axis === "development" ? "人文烟火指数" : "自然秘境指数";
  const bonusNote = traitMeta
    ? `注入「${traitMeta.icon} ${traitMeta.label}」多样性标签，提升全岛${axisLabel}与星级评定`
    : "继续探索不同风格目的地，可提升全岛星级与跨区化学联动";

  return {
    summary: effectText,
    detail: bonusNote,
  };
}
