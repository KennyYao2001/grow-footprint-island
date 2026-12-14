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
  | "volcanic-hotspring"
  | "winter-glacier"
  | "desert-oasis";

export type WorldSurroundingMode =
  | "ocean"
  | "lake"
  | "canyon"
  | "tropical"
  | "caldera"
  | "polar"
  | "sky"
  | "desert";

export type MountainShapeKind =
  | "volcano-crater"
  | "twin-alpine"
  | "red-butte"
  | "tropical-piton"
  | "sky-crystal"
  | "caldera-lava"
  | "glacier-spire"
  | "sandstone-spire";

export type DockKind =
  | "harbor-pier"
  | "sky-airship"
  | "ice-pier"
  | "caravan-post";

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
  "floating-cloud",
  "canyon-terrace",
  "atoll-ring",
  "volcanic-hotspring",
  "winter-glacier",
  "desert-oasis",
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

export type AiSculptureShape =
  | "box"
  | "sphere"
  | "cylinder"
  | "cone"
  | "torus"
  | "capsule"
  | "rock"
  | "arch"
  | "pyramid"
  | "dome"
  | "ring";

export interface AiSculpturePart {
  id: string;
  shape: AiSculptureShape;
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  /** Primitive dimensions: box=[w,h,d], sphere=[r], cylinder=[rt,rb,h,seg?], cone=[r,h,seg?], torus=[r,tube], capsule=[r,len], rock=[r], arch=[r,tube,arc?], pyramid=[r,h], dome=[r,hScale?], ring=[inR,outR] */
  args: number[];
  color: string;
  emissive?: string;
  role?: "base" | "main" | "accent" | "roof" | "foliage" | "snow" | "light" | "flag" | "cloud" | "water";
}

export interface ProceduralAssetRecipe {
  kind: ProceduralAssetKind;
  label: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  reason?: string;
  /** True AI-generated & chat-iterated composable 3D sculpture parts! */
  aiParts?: AiSculpturePart[];
  /** AI-generated prompt / iteration history summary */
  aiSummary?: string;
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
  /** Optional timestamp when user pinned this stop to guarantee a prime island showcase slot */
  pinnedAt?: number;
  /** Permanent physical slot ID on the island (locks position so future trips NEVER shuffle existing models!) */
  slotId?: string;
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
    icon: "⛰️",
    label: "山川 · 地貌",
    short: "山川地貌",
    zone: "山岳高地",
    stages: ["滑坡胶片筒", "行李箱索道", "遮光罩雪顶 MAX"],
    storyLines: [
      "小黄人背大包爬坡打滑，一屁股撞出半截露出山体的老胶片筒！",
      "山腰架起倒扣硬壳行李箱索道，山风吹得明信片漫天盘旋~",
      "山顶像单反遮光罩“咔嚓”旋转裂开，升起黄铜观景顶与日照金山！",
    ],
    fxCoord: [455, 162],
    onkyStop: [492, 240],
    accent: "#64748b",
  },
  heritage: {
    id: "heritage",
    icon: "🏛️",
    label: "古迹 · 人文",
    short: "古迹人文",
    zone: "人文台地",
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
    icon: "🌆",
    label: "都市 · 烟火",
    short: "都市烟火",
    zone: "城邦广场",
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
    icon: "🌿",
    label: "生态 · 田园",
    short: "生态田园",
    zone: "中央河谷",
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
    label: "滨水 · 港湾",
    short: "滨水港湾",
    zone: "港湾岸线",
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
    icon: "✨",
    label: "奇观 · 梦境",
    short: "奇观梦境",
    zone: "奇观高崖",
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

export const BIOME_ARCHETYPE_ALIASES: Partial<
  Record<IslandArchetype, Partial<Record<BiomeType, { icon: string; label: string; short: string }>>>
> = {
  "twin-crescent": {
    coast: { icon: "🛶", label: "湖心 · 栈桥", short: "湖心栈桥" },
  },
  "canyon-terrace": {
    coast: { icon: "🛶", label: "峡谷 · 渡口", short: "峡谷渡口" },
  },
  "floating-cloud": {
    coast: { icon: "🎈", label: "云端 · 空港", short: "云端空港" },
    mountain: { icon: "💎", label: "浮空 · 晶峰", short: "浮空晶峰" },
  },
  "desert-oasis": {
    coast: { icon: "🐪", label: "沙海 · 驿站", short: "沙海驿站" },
    forest: { icon: "🌴", label: "翡翠 · 绿洲", short: "翡翠绿洲" },
  },
  "winter-glacier": {
    coast: { icon: "🧊", label: "破冰 · 港湾", short: "破冰港湾" },
    mountain: { icon: "🏔️", label: "极地 · 冰峰", short: "极地冰峰" },
  },
  "volcanic-hotspring": {
    mountain: { icon: "🌋", label: "火山 · 汤岳", short: "火山汤岳" },
    coast: { icon: "⛩️", label: "汤湖 · 渡口", short: "汤湖渡口" },
  },
};

export function getBiomeDisplayMeta(
  biome: BiomeType,
  archetype?: IslandArchetype
): { icon: string; label: string; short: string } {
  const alias = archetype ? BIOME_ARCHETYPE_ALIASES[archetype]?.[biome] : undefined;
  if (alias) return alias;
  const base = BIOMES[biome];
  return { icon: base.icon, label: base.label, short: base.short };
}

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
  surroundings: WorldSurroundingMode;
  mountainShape: MountainShapeKind;
  dockKind: DockKind;
}

export const ARCHETYPE_META: Record<IslandArchetype, ArchetypeMeta> = {
  classic: {
    id: "classic",
    icon: "🏝️",
    name: "原版阶梯火山岛",
    tagline: "东北火山天池 · C字高台悬崖 · 泡泡浪花与小鲸鱼",
    grassColor: 0x95db1c,
    cliffColor: 0xb57842,
    oceanColor: 0x0d68cc,
    surroundings: "ocean",
    mountainShape: "volcano-crater",
    dockKind: "harbor-pier",
  },
  "twin-crescent": {
    id: "twin-crescent",
    icon: "🏞️",
    name: "月牙双子湖心岛",
    tagline: "翡翠静谧湖心 · 远山湖岸睡莲 · 跨湾木栈铁路桥",
    grassColor: 0x8ed624,
    cliffColor: 0xb8814d,
    oceanColor: 0x1aa69a,
    surroundings: "lake",
    mountainShape: "twin-alpine",
    dockKind: "harbor-pier",
  },
  "floating-cloud": {
    id: "floating-cloud",
    icon: "☁️",
    name: "云端天空浮空岛",
    tagline: "无海纯天空云海 · 浮空晶峰 · 东侧飞艇天桥与悬崖瀑布",
    grassColor: 0x94dc1e,
    cliffColor: 0xb77a44,
    oceanColor: 0x38bdf8,
    surroundings: "sky",
    mountainShape: "sky-crystal",
    dockKind: "sky-airship",
  },
  "canyon-terrace": {
    id: "canyon-terrace",
    icon: "🏜️",
    name: "红岩峡谷河湾岛",
    tagline: "远方红岩峡谷壁 · 碧蓝河湾 · 西部平顶台山与矿洞隧道",
    grassColor: 0xb6d63c,
    cliffColor: 0xc2693e,
    oceanColor: 0x1a94b8,
    surroundings: "canyon",
    mountainShape: "red-butte",
    dockKind: "harbor-pier",
  },
  "atoll-ring": {
    id: "atoll-ring",
    icon: "🪸",
    name: "珊瑚泻湖环礁岛",
    tagline: "东侧双峰翡翠山 · 马蹄珊瑚浅滩 · 西南栈桥与热带群礁",
    grassColor: 0x7edc2e,
    cliffColor: 0xc2925e,
    oceanColor: 0x1094c8,
    surroundings: "tropical",
    mountainShape: "tropical-piton",
    dockKind: "harbor-pier",
  },
  "volcanic-hotspring": {
    id: "volcanic-hotspring",
    icon: "♨️",
    name: "火山秘境汤湖岛",
    tagline: "乳碧地热天池湖 · 火山口环山剪影 · 氤氲水雾与湖上鸟居",
    grassColor: 0x74b840,
    cliffColor: 0x575262,
    oceanColor: 0x22999e,
    surroundings: "caldera",
    mountainShape: "caldera-lava",
    dockKind: "harbor-pier",
  },
  "winter-glacier": {
    id: "winter-glacier",
    icon: "🧊",
    name: "极地冰川雪原岛",
    tagline: "东北晶蓝冰山 · 发光冰洞隧道 · 西侧破冰码头与浮冰企鹅",
    grassColor: 0xe6f4fb,
    cliffColor: 0x7ac3e8,
    oceanColor: 0x1258ad,
    surroundings: "polar",
    mountainShape: "glacier-spire",
    dockKind: "ice-pier",
  },
  "desert-oasis": {
    id: "desert-oasis",
    icon: "🐪",
    name: "黄金沙丘绿洲岛",
    tagline: "无海纯金色沙海 · 西北砂岩尖塔 · 翡翠绿洲与沙舟驿站",
    grassColor: 0xf0c96e,
    cliffColor: 0xc87f42,
    oceanColor: 0xe8b85a,
    surroundings: "desert",
    mountainShape: "sandstone-spire",
    dockKind: "caravan-post",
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
  alpine: { id: "alpine", icon: "✨", label: "奇境探索", axis: "scenery", color: "#8b5cf6" },
};

export const TRAIT_ORDER: TravelTrait[] = [
  "modern",
  "nature",
  "culture",
  "ocean",
  "alpine",
  "culinary",
];
