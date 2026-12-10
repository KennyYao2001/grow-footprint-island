export type BiomeType =
  | "mountain"
  | "heritage"
  | "city"
  | "forest"
  | "coast"
  | "wonder";

export type RegionStyle =
  | "east-asia"
  | "europe"
  | "tropical"
  | "desert"
  | "nordic"
  | "metro";

export type ClayLandmarkId =
  | "none"
  | "eiffel-paris"
  | "santorini-greece"
  | "pyramid-egypt"
  | "pavilion-china"
  | "fuji-japan"
  | "liberty-nyc";

export type IslandArchetype =
  | "classic"
  | "twin-crescent"
  | "canyon-terrace"
  | "atoll-ring"
  | "floating-cloud"
  | "volcanic-hotspring";

export type TravelTrait =
  | "modern"
  | "nature"
  | "culture"
  | "ocean"
  | "alpine"
  | "culinary";

export const ARCHETYPE_ORDER: IslandArchetype[] = [
  "classic",
  "twin-crescent",
  "canyon-terrace",
  "atoll-ring",
  "floating-cloud",
  "volcanic-hotspring",
];

export type ComboId =
  | "ice-coconut-slide"
  | "lantern-jellyfish"
  | "rooftop-aurora-cinema"
  | "film-coaster"
  | "suitcase-airdrop";

export type SecretEndingId =
  | "ufo-tourists"
  | "time-capsule-rocket"
  | "cloud-whale"
  | "next-year-balloon";

export type ProceduralAssetKind =
  | "city-skyline"
  | "tower-spire"
  | "ferris-wheel"
  | "pagoda-eave"
  | "sakura-shrine"
  | "alpine-chalet"
  | "camp-outdoor"
  | "coastal-villa"
  | "lighthouse-bay"
  | "bridge-canal"
  | "pyramid-monument"
  | "food-stall"
  | "volcano-crater"
  | "castle-europe"
  | "windmill-meadow"
  | "arch-canyon"
  | "bookstore-cafe"
  | "hot-spring-onsen";

export interface ProceduralAssetRecipe {
  kind: ProceduralAssetKind;
  label: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  reason?: string;
}

export interface FootprintPhoto {
  id: string;
  url: string;
  exif?: string;
}

export interface FootprintTrip {
  id: string;
  title: string;
  location: string;
  date: string; // e.g. "2024.08" or "2025.11"
  lat?: number;
  lng?: number;
  biome: BiomeType;
  regionStyle?: RegionStyle;
  landmarkSprite?: ClayLandmarkId;
  /** Optional Photo-to-3D custom GLB asset URL (e.g. /models/custom/my-trip.glb) */
  customModelUrl?: string;
  /** Auto-generated parametric 3D clay asset recipe derived from photo & title */
  customAsset?: ProceduralAssetRecipe;
  /** Auto-extracted travel vibe trait for open-ended diversity progression */
  trait?: TravelTrait;
  note: string;
  photos: FootprintPhoto[];
  createdAt: number;
}

export interface BiomeMeta {
  id: BiomeType;
  icon: string;
  label: string;
  short: string;
  zone: string;
  stages: [string, string, string];
  storyLines: [string, string, string];
  fxCoord: [number, number];
  onkyStop: [number, number];
  accent: string;
}

export const BIOMES: Record<BiomeType, BiomeMeta> = {
  mountain: {
    id: "mountain",
    icon: "🏔️",
    label: "山岳 · 雪峰",
    short: "雪峰高地",
    zone: "北部高地",
    stages: ["滑坡胶片筒", "行李箱索道", "遮光罩雪顶 MAX"],
    storyLines: [
      "小黄人背大包爬坡打滑，一屁股撞出半截露出山体的老胶片筒！",
      "山腰架起倒扣硬壳行李箱索道，山风吹得明信片漫天盘旋~",
      "雪顶像单反遮光罩“咔嚓”旋转裂开，升起黄铜观景顶与日照金山！",
    ],
    fxCoord: [455, 162],
    onkyStop: [492, 240],
    accent: "#64748b",
  },
  heritage: {
    id: "heritage",
    icon: "⛩️",
    label: "古镇 · 人文",
    short: "古社老城",
    zone: "西部丘陵",
    stages: ["瓦桥胖锦鲤", "晒片竹竿檐", "折纸走马灯 MAX"],
    storyLines: [
      "小橘人踩翘青瓦把红灯笼弹上屋檐，桥下冒出黏土胖锦鲤围观！",
      "屋檐竹竿晾起随风晃动的半透明冲洗胶片，茶炉蒸汽托起小黄人~",
      "屋顶像立体折纸书翻开，升起旋转走马灯塔与飘浮孔明灯！",
    ],
    fxCoord: [228, 290],
    onkyStop: [288, 342],
    accent: "#dc2626",
  },
  city: {
    id: "city",
    icon: "🏙️",
    label: "都市 · 夜景",
    short: "霓虹城区",
    zone: "东部广场",
    stages: ["拿铁柏油路", "拍立得建楼", "变焦天台秀 MAX"],
    storyLines: [
      "小黄人端咖啡狂奔急刹，泼出的发光拿铁拉花自动凝固成柏油路！",
      "拍立得售货机吐出巨型白边相纸，落地“啪”地直立变成高楼！",
      "楼群像相机变焦环错落伸缩，顶楼弹出双反相机天台酒吧！",
    ],
    fxCoord: [640, 265],
    onkyStop: [565, 336],
    accent: "#2563eb",
  },
  forest: {
    id: "forest",
    icon: "🌲",
    label: "森林 · 湖泊",
    short: "林间河谷",
    zone: "中部河谷",
    stages: ["钓起防水机", "波点蘑菇营", "年轮唱片机 MAX"],
    storyLines: [
      "小黄人在翡翠湖甩竿，竟钓起一台长满青苔还会吐水泡的防水胶片机！",
      "黏土蘑菇充气撑成波点露营帐篷，萤火虫绕着折纸小船排成爱心~",
      "岸边古树横切旋开——树桩年轮竟然是一张旋转的黑胶唱片机！",
    ],
    fxCoord: [418, 305],
    onkyStop: [418, 346],
    accent: "#16a34a",
  },
  coast: {
    id: "coast",
    icon: "⛵",
    label: "海滨 · 港湾",
    short: "南岸港湾",
    zone: "南部海湾",
    stages: ["抢镜胖海鸥", "行李箱冲浪", "白帆放映院 MAX"],
    storyLines: [
      "小黄人趴沙滩举长焦等日落，被黏土海鸥一屁股压歪镜头！",
      "小橘人踩着贴满登机牌的行李箱冲浪，扎进浪花只剩两条小短腿！",
      "灯塔变身胶片放映机，把你的旅行原图直接投影在海上白帆银幕上！",
    ],
    fxCoord: [465, 392],
    onkyStop: [446, 395],
    accent: "#0284c7",
  },
  wonder: {
    id: "wonder",
    icon: "🌌",
    label: "奇观 · 极光",
    short: "观星崖台",
    zone: "西北高崖",
    stages: ["失灵指南针", "风筝钓极光", "浑天仪飞毯 MAX"],
    storyLines: [
      "大黄铜指南针疯转，小黄人半截陷进松雪里仍高举双手护着相机！",
      "小橘人放风筝勾住一缕飘过的极光丝带，整个人被拎离地面晃脚~",
      "三道黄铜星轨环展开，小人们躺在悬浮邮票飞毯上齐刷刷看流星！",
    ],
    fxCoord: [295, 198],
    onkyStop: [338, 255],
    accent: "#7c3aed",
  },
};

export const BIOME_ORDER: BiomeType[] = [
  "mountain",
  "heritage",
  "city",
  "forest",
  "coast",
  "wonder",
];

export interface ComboMeta {
  id: ComboId;
  icon: string;
  name: string;
  triggerDesc: string;
  story: string;
}

export const COMBO_META: Record<ComboId, ComboMeta> = {
  "ice-coconut-slide": {
    id: "ice-coconut-slide",
    icon: "🥥",
    name: "冰火椰壳滑水道",
    triggerDesc: "雪山 + 海滨",
    story: "❄️×🏖️ 雪山滚雪球冲出直通海滩的冰滑梯，小黄人坐椰壳俯冲进浮冰温泉！",
  },
  "lantern-jellyfish": {
    id: "lantern-jellyfish",
    icon: "🪼",
    name: "灯笼水母与折纸船",
    triggerDesc: "古镇 + 海滨",
    story: "⛩️×🏖️ 古镇红灯笼飘进海里长出触须变成发光水母，照片折纸船悠悠巡航！",
  },
  "rooftop-aurora-cinema": {
    id: "rooftop-aurora-cinema",
    icon: "🔭",
    name: "天台偷光露天巨幕",
    triggerDesc: "都市 + 奇观",
    story: "🏙️×🌌 摩天楼伸出黄铜望远镜吸来极光，天台巨幕循环放映你的原图！",
  },
  "film-coaster": {
    id: "film-coaster",
    icon: "🎞️",
    name: "35mm 胶卷过山车",
    triggerDesc: "任意 3 地貌 MAX",
    story: "📸 地下钻出嵌满你实拍照片的发光胶卷轨道，双反相机小车满载小人俯冲！",
  },
  "suitcase-airdrop": {
    id: "suitcase-airdrop",
    icon: "✈️",
    name: "跨国飞机空投箱",
    triggerDesc: "同年跨 ≥2 国",
    story: "✈️ 胖乎乎玩具螺旋桨飞机绕岛盘旋，空投贴满各国邮戳的降落伞行李箱！",
  },
};

export interface SecretEndingMeta {
  id: SecretEndingId;
  icon: string;
  title: string;
  dnaLabel: string;
  story: string;
}

export const SECRET_ENDING_META: Record<SecretEndingId, SecretEndingMeta> = {
  "ufo-tourists": {
    id: "ufo-tourists",
    icon: "🛸",
    title: "外星观光团来打卡",
    dnaLabel: "追光奇遇年",
    story: "🛸 复古银色飞碟悬停岛顶打下翡翠光柱，绿皮外星小人举相机给你全岛拍游客照！",
  },
  "time-capsule-rocket": {
    id: "time-capsule-rocket",
    icon: "🚀",
    title: "年度时光胶囊发射",
    dnaLabel: "高产特种兵年",
    story: "🚀 岛心暗门升起年度红白火箭，吸入全年照片记忆，化作绕岛公转的纪念卫星！",
  },
  "cloud-whale": {
    id: "cloud-whale",
    icon: "🐋",
    title: "云端白鲸与肥皂泡",
    dnaLabel: "慢治愈自然年",
    story: "🐋 珍珠白鲸优雅跃过岛屿上空，洒下折射回忆色彩的彩虹肥皂泡！",
  },
  "next-year-balloon": {
    id: "next-year-balloon",
    icon: "🎈",
    title: "寄往下一年的热气球",
    dnaLabel: "年度大满贯",
    story: "🎈 全岛放飞用你今年照片拼成的巨型热气球，载着漂流瓶飞往下一年新岛！",
  },
};

export interface ArchetypeMeta {
  id: IslandArchetype;
  icon: string;
  name: string;
  tagline: string;
  grassColor: number;
  cliffColor: number;
  oceanColor: number;
}

export const ARCHETYPE_META: Record<IslandArchetype, ArchetypeMeta> = {
  classic: {
    id: "classic",
    icon: "🏝️",
    name: "经典双层阶梯岛",
    tagline: "北高南低 · 悬崖凸台 · 原版泡泡海浪",
    grassColor: 0x95db2e,
    cliffColor: 0xa66d46,
    oceanColor: 0x2270d1,
  },
  "twin-crescent": {
    id: "twin-crescent",
    icon: "🌉",
    name: "月牙双子连桥岛",
    tagline: "东西双陆 · 内海湾拱桥 · 热带松石浅礁",
    grassColor: 0x8ad64b,
    cliffColor: 0xc28a56,
    oceanColor: 0x1b8ac7,
  },
  "canyon-terrace": {
    id: "canyon-terrace",
    icon: "🏜️",
    name: "三层峡谷梯田岛",
    tagline: "三阶错落 · 赭红岩壁 · 金秋微风台地",
    grassColor: 0xb2d43b,
    cliffColor: 0xb8663d,
    oceanColor: 0x2467ba,
  },
  "atoll-ring": {
    id: "atoll-ring",
    icon: "🪸",
    name: "环礁浮岛群",
    tagline: "中央主礁 · 卫星群岛 · 极地碧海环抱",
    grassColor: 0x6dd188,
    cliffColor: 0x87766c,
    oceanColor: 0x1c65b8,
  },
  "floating-cloud": {
    id: "floating-cloud",
    icon: "☁️",
    name: "云端浮空奇境岛",
    tagline: "浮空晶岩底锥 · 绕岛小浮石 · 蓬松云环托举",
    grassColor: 0x7ee081,
    cliffColor: 0xb8a088,
    oceanColor: 0x269af2,
  },
  "volcanic-hotspring": {
    id: "volcanic-hotspring",
    icon: "🌋",
    name: "抹茶火山温泉岛",
    tagline: "玄武岩六角崖壁 · 抹茶梯田 · 冒热气翡翠温泉",
    grassColor: 0x76b843,
    cliffColor: 0x575361,
    oceanColor: 0x187bb5,
  },
};

export interface TravelTraitMeta {
  id: TravelTrait;
  icon: string;
  label: string;
  axis: "development" | "scenery";
  color: string;
}

export const TRAIT_META: Record<TravelTrait, TravelTraitMeta> = {
  modern: { id: "modern", icon: "🌆", label: "摩登都市", axis: "development", color: "#3b82f6" },
  culinary: { id: "culinary", icon: "🍜", label: "街巷烟火", axis: "development", color: "#f97316" },
  culture: { id: "culture", icon: "🏛️", label: "人文古韵", axis: "development", color: "#ef4444" },
  nature: { id: "nature", icon: "🌿", label: "自然户外", axis: "scenery", color: "#22c55e" },
  ocean: { id: "ocean", icon: "🌊", label: "蔚蓝海风", axis: "scenery", color: "#06b6d4" },
  alpine: { id: "alpine", icon: "❄️", label: "极境奇观", axis: "scenery", color: "#8b5cf6" },
};
