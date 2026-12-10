import { BiomeType, ClayLandmarkId, RegionStyle } from "@/types/footprint";

export interface RegionStyleMeta {
  id: RegionStyle;
  label: string;
  icon: string;
  description: string;
  groundTint: number;
}

export const REGION_STYLES: Record<RegionStyle, RegionStyleMeta> = {
  "east-asia": {
    id: "east-asia",
    label: "东亚风貌",
    icon: "⛩️",
    description: "红枫树、朱红鸟居、都市高楼（日本/中国/韩国）",
    groundTint: 0x77c955,
  },
  europe: {
    id: "europe",
    label: "欧陆风貌",
    icon: "🏰",
    description: "石拱城堡、尖顶塔楼、欧式别墅与雪峰（欧洲各国）",
    groundTint: 0x82cf5f,
  },
  tropical: {
    id: "tropical",
    label: "热带海岛",
    icon: "🌴",
    description: "椰林沙滩、木栈码头、白帆游艇（海岛/东南亚/地中海）",
    groundTint: 0xf0d696,
  },
  desert: {
    id: "desert",
    label: "沙漠奇观",
    icon: "🏜️",
    description: "金色沙丘、仙人掌、金字塔与绿洲（埃及/敦煌/中东/美西）",
    groundTint: 0xe6bf73,
  },
  nordic: {
    id: "nordic",
    label: "极地冰川",
    icon: "❄️",
    description: "冷杉针叶林、露营篝火、天文台与极光（北欧/冰岛/北美高纬）",
    groundTint: 0x7cc7a2,
  },
  metro: {
    id: "metro",
    label: "现代都市",
    icon: "🏙️",
    description: "摩天大楼群、街区商铺与高速列车（全球大都市）",
    groundTint: 0x84c96b,
  },
};

export const REGION_STYLE_ORDER: RegionStyle[] = [
  "east-asia",
  "europe",
  "tropical",
  "desert",
  "nordic",
  "metro",
];

/**
 * Route A: Unified Glossy Clay-Toy 2.5D Miniature Landmark Sprites (Transparent WebP).
 * Seamlessly mounted onto the 3D GROW Island so ANY iconic country landmark looks
 * museum-grade and infinitely extensible!
 */
export interface ClayLandmarkMeta {
  id: Exclude<ClayLandmarkId, "none">;
  label: string;
  country: string;
  url: string;
  scale3d: number; // height in Three.js world units
}

export const CLAY_LANDMARKS: Record<Exclude<ClayLandmarkId, "none">, ClayLandmarkMeta> = {
  "fuji-japan": {
    id: "fuji-japan",
    label: "富士山与樱花鸟居",
    country: "日本",
    url: "/landmarks/fuji-japan.webp",
    scale3d: 1.55,
  },
  "pavilion-china": {
    id: "pavilion-china",
    label: "中式红檐灯笼古亭",
    country: "中国 / 东亚",
    url: "/landmarks/pavilion-china.webp",
    scale3d: 1.48,
  },
  "eiffel-paris": {
    id: "eiffel-paris",
    label: "巴黎埃菲尔铁塔",
    country: "法国 / 欧洲",
    url: "/landmarks/eiffel-paris.webp",
    scale3d: 1.85,
  },
  "santorini-greece": {
    id: "santorini-greece",
    label: "圣托里尼蓝白教堂",
    country: "希腊 / 地中海",
    url: "/landmarks/santorini-greece.webp",
    scale3d: 1.52,
  },
  "pyramid-egypt": {
    id: "pyramid-egypt",
    label: "金字塔与狮身人面像",
    country: "埃及 / 沙漠",
    url: "/landmarks/pyramid-egypt.webp",
    scale3d: 1.52,
  },
  "liberty-nyc": {
    id: "liberty-nyc",
    label: "纽约自由女神像",
    country: "美国 / 都市",
    url: "/landmarks/liberty-nyc.webp",
    scale3d: 1.65,
  },
};

export const CLAY_LANDMARK_ORDER: Exclude<ClayLandmarkId, "none">[] = [
  "fuji-japan",
  "pavilion-china",
  "eiffel-paris",
  "santorini-greece",
  "pyramid-egypt",
  "liberty-nyc",
];

/** Automatically suggests the best Route A clay collectible landmark from place name */
export function detectClayLandmark(
  location: string,
  biome: BiomeType
): ClayLandmarkId {
  const t = (location || "").toLowerCase();
  if (/巴黎|paris|法国|france/.test(t)) return "eiffel-paris";
  if (/希腊|greece|圣托里尼|santorini|尼斯|nice|地中海|海湾/.test(t)) return "santorini-greece";
  if (/埃及|egypt|开罗|撒哈拉|敦煌|沙漠|desert/.test(t)) return "pyramid-egypt";
  if (/纽约|new york|美国|usa|曼哈顿/.test(t)) return "liberty-nyc";
  if (/日本|japan|富士|fuji|京都|kyoto|东京|tokyo|大阪/.test(t)) {
    return biome === "heritage" ? "fuji-japan" : biome === "city" ? "none" : "fuji-japan";
  }
  if (/中国|china|北京|苏州|杭州|丽江|成都|西安|古镇/.test(t)) return "pavilion-china";

  // Default Route A accents on select biomes so Route A + B shine together naturally
  if (biome === "heritage") return "pavilion-china";
  if (biome === "coast") return "santorini-greece";
  return "none";
}

/**
 * Automatically maps any country/city name to the best-fitting 3D region asset pack.
 */
export function detectRegionStyle(
  location: string,
  biome: BiomeType
): RegionStyle {
  const text = (location || "").toLowerCase();

  if (/埃及|egypt|撒哈拉|sahara|敦煌|新疆|摩洛哥|morocco|迪拜|dubai|沙漠|desert|亚利桑那|arizona|犹他|utah|秘鲁|peru/.test(text)) {
    return "desert";
  }
  if (/日本|japan|东京|tokyo|京都|kyoto|大阪|osaka|中国|china|北京|上海|苏州|杭州|成都|丽江|韩国|korea|首尔|seoul|台北|香港/.test(text)) {
    return biome === "city" ? "metro" : "east-asia";
  }
  if (/冰岛|iceland|雷克雅未克|挪威|norway|芬兰|finland|瑞典|sweden|加拿大|canada|班夫|banff|阿拉斯加|alaska|北海道|极光/.test(text)) {
    return "nordic";
  }
  if (/冲绳|okinawa|三亚|夏威夷|hawaii|马尔代夫|maldives|巴厘|bali|普吉|泰国|thailand|圣托里尼|santorini|海岛|加州|california/.test(text)) {
    return "tropical";
  }
  if (/瑞士|switzerland|采尔马特|法国|france|巴黎|paris|尼斯|nice|意大利|italy|罗马|威尼斯|英国|uk|伦敦|德国|germany|西班牙|spain|荷兰|奥地利/.test(text)) {
    return "europe";
  }
  if (/纽约|new york|曼哈顿|新加坡|singapore|伦敦|london|芝加哥|chicago|悉尼|sydney/.test(text)) {
    return "metro";
  }

  switch (biome) {
    case "heritage":
      return "east-asia";
    case "city":
      return "metro";
    case "coast":
      return "tropical";
    case "wonder":
      return "nordic";
    case "mountain":
      return "europe";
    default:
      return "nordic";
  }
}

/**
 * Route B: Local CC0 Kenney.nl 3D GLB model manifest (all stored under /models/).
 */
export const CC0_MODELS = {
  treePine: "/models/nature/tree-pine.glb",
  treeAutumn: "/models/nature/tree-autumn.glb",
  treeOak: "/models/nature/tree-oak.glb",
  cactus: "/models/nature/cactus.glb",
  tent: "/models/nature/tent.glb",
  campfire: "/models/nature/campfire.glb",
  bridgeWood: "/models/nature/bridge-wood.glb",

  skyscraperA: "/models/city-commercial/skyscraper-a.glb",
  skyscraperB: "/models/city-commercial/skyscraper-b.glb",
  cityShop: "/models/city-commercial/city-shop.glb",

  townHouse: "/models/city-suburban/town-house.glb",
  townVilla: "/models/city-suburban/town-villa.glb",

  castleTower: "/models/castle/castle-tower.glb",
  castleGate: "/models/castle/castle-gate.glb",

  palm: "/models/pirate/palm.glb",
  chest: "/models/pirate/chest.glb",
  dock: "/models/pirate/dock.glb",

  boatSail: "/models/watercraft/boat-sail.glb",

  trainLoco: "/models/train/train-loco.glb",
  trainCar: "/models/train/train-car.glb",
} as const;
