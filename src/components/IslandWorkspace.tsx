"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ARCHETYPE_META,
  ARCHETYPE_ORDER,
  BIOMES,
  BIOME_ORDER,
  BiomeType,
  COMBO_META,
  ComboId,
  FootprintTrip,
  getBiomeDisplayMeta,
  IslandArchetype,
  SECRET_ENDING_META,
  SecretEndingId,
  TRAIT_META,
} from "@/types/footprint";
import { computeAnnualIslandState, extractYear, getArchetypeForYear, TrainTier } from "@/lib/islandEngine";
import { growSound } from "@/lib/soundFx";
import GrowIsland3D, { SkyMode } from "./GrowIsland3D";
import TripPhotoPanel from "./TripPhotoPanel";
import PostcardModal from "./PostcardModal";
import { IS_PUBLIC_MODE, withBasePath } from "@/lib/appMode";
import type { AntigravityCoSculptDraft } from "@/types/aiStudio";

const ApplePhotosImporter =
  process.env.NEXT_PUBLIC_PUBLIC_MODE === "true"
    ? null
    : dynamic(() => import("./ApplePhotosImporter"), {
        ssr: false,
      });
import {
  Play,
  Clapperboard,
  ChevronRight,
  RotateCcw,
  Plus,
  Volume2,
  VolumeX,
  Music,
  Sparkles,
  Sun,
  Sunset,
  Compass,
  Camera,
  ChevronDown,
  Star,
  X,
  Trash2,
} from "lucide-react";

interface IslandWorkspaceProps {
  initialTrips: FootprintTrip[];
}

const ENDING_CYCLE: (SecretEndingId | null)[] = [
  "ufo-tourists",
  "time-capsule-rocket",
  "cloud-whale",
  "next-year-balloon",
  null,
];

export default function IslandWorkspace({ initialTrips }: IslandWorkspaceProps) {
  const [trips, setTrips] = useState<FootprintTrip[]>(() =>
    IS_PUBLIC_MODE
      ? initialTrips.filter((t) => !/^demo\b/i.test(extractYear(t)))
      : initialTrips
  );
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [playbackOrder, setPlaybackOrder] = useState<BiomeType[] | null>(null);
  const hasPublicTripsOnLoad =
    IS_PUBLIC_MODE &&
    initialTrips.some((t) => !/^demo\b/i.test(extractYear(t)));
  // Progressive 3-Act Opening (Public Showcase only):
  // "idle" = clean LV.0 deserted island + centered CTA button
  // "playing" = unhurried chronological 1-by-1 growth playback (no skip button, original 1750ms pace)
  // "done" = full exploration mode (unlocks 🎬 story tour, utility buttons, and bottom 6-biome dock)
  const [introStage, setIntroStage] = useState<"idle" | "playing" | "done">(
    hasPublicTripsOnLoad ? "idle" : "done"
  );
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [upgradeBurstSeq, setUpgradeBurstSeq] = useState(0);
  const [levelJumpDelta, setLevelJumpDelta] = useState<number | null>(null);
  const [growthBanner, setGrowthBanner] = useState<{
    step: number;
    total: number;
    date: string;
    biomeIcon: string;
    biomeLabel: string;
    title: string;
    location: string;
    levelDelta: number;
    upgrades: { icon: string; title: string; detail: string; major?: boolean }[];
    showUpgrades: boolean;
  } | null>(null);
  const [playbackTripIds, setPlaybackTripIds] = useState<string[] | null>(
    hasPublicTripsOnLoad ? [] : null
  );

  // Clean by default: photo card closed, combo theater off, secret ending off!
  const [selectedBiome, setSelectedBiome] = useState<BiomeType | null>(null);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [activeCombo, setActiveCombo] = useState<ComboId | null>(null);
  const [activeEnding, setActiveEnding] = useState<SecretEndingId | null>(null);

  const [skyOverride, setSkyOverride] = useState<SkyMode>("day");
  const [archetypeOverride, setArchetypeOverride] = useState<IslandArchetype | null>(null);
  const [trainTierOverride, setTrainTierOverride] = useState<TrainTier | null>(null);
  const [dnaOpen, setDnaOpen] = useState(false);
  const [dnaTab, setDnaTab] = useState<"dna" | "recipes" | "passport">("dna");
  const [confirmStampDeleteId, setConfirmStampDeleteId] = useState<string | null>(null);
  const [resetCamTrigger, setResetCamTrigger] = useState(0);

  const [storyText, setStoryText] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [bgmOn, setBgmOn] = useState(true);
  const [bgmActive, setBgmActive] = useState(false);
  const [storyTourIdx, setStoryTourIdx] = useState<number | null>(null);
  const storyTourTimerRef = useRef<number | null>(null);
  const [importerOpen, setImporterOpen] = useState(false);
  const [importerBiome, setImporterBiome] = useState<BiomeType | undefined>(
    undefined
  );
  const [liveDraft, setLiveDraft] = useState<AntigravityCoSculptDraft | null>(null);
  const [postcardUrl, setPostcardUrl] = useState<string | null>(null);
  const captureSnapshotRef = useRef<(() => string | null) | null>(null);
  const tripsSigRef = useRef<string>(JSON.stringify(initialTrips));

  useEffect(() => {
    tripsSigRef.current = JSON.stringify(trips);
  }, [trips]);

  // Route C Live Co-Sculptor Sync: auto-detect Antigravity's 3D draft updates & direct trips.json edits in real time!
  // Completely disabled in Public Showcase Mode (zero background API polling).
  useEffect(() => {
    if (IS_PUBLIC_MODE) return;
    let cancelled = false;
    const pollAntigravitySync = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const draftRes = await fetch("/api/ai-asset/draft", { cache: "no-store" });
        if (draftRes.ok && !cancelled) {
          const d = await draftRes.json();
          const nextDraft = (d.draft as AntigravityCoSculptDraft | null) || null;
          setLiveDraft((prev) => {
            if (!nextDraft) return prev ? null : prev;
            if (prev && prev.updatedAt === nextDraft.updatedAt && prev.version === nextDraft.version) {
              return prev;
            }
            return nextDraft;
          });
        }
      } catch {
        // Ignore transient poll errors
      }
      if (!importerOpen) {
        try {
          const tripsRes = await fetch("/api/trips", { cache: "no-store" });
          if (tripsRes.ok && !cancelled) {
            const td = await tripsRes.json();
            if (Array.isArray(td.trips)) {
              const nextSig = JSON.stringify(td.trips);
              if (nextSig !== tripsSigRef.current) {
                tripsSigRef.current = nextSig;
                setTrips(td.trips);
                showWhisper("✨ 已实时同步 Antigravity 对成长岛的最新更新！", 4000);
              }
            }
          }
        } catch {
          // Ignore transient poll errors
        }
      }
    };

    pollAntigravitySync();
    const timer = window.setInterval(pollAntigravitySync, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [importerOpen]);

  const timersRef = useRef<number[]>([]);
  const whisperTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (storyTourTimerRef.current) {
      window.clearTimeout(storyTourTimerRef.current);
      storyTourTimerRef.current = null;
    }
    setStoryTourIdx(null);
    setGrowthBanner(null);
    setLevelJumpDelta(null);
  };

  const showWhisper = (msg: string, durationMs = 4500) => {
    setStoryText(msg);
    if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
    whisperTimerRef.current = window.setTimeout(() => {
      setStoryText(null);
    }, durationMs);
  };

  const island = useMemo(
    () =>
      computeAnnualIslandState(
        trips,
        selectedYear,
        playbackOrder ?? undefined,
        activeEnding,
        archetypeOverride,
        playbackTripIds
      ),
    [trips, selectedYear, playbackOrder, activeEnding, archetypeOverride, playbackTripIds]
  );

  // Full-island trip count & photo list for the active year (even while on LV.0 deserted intro!)
  const fullYearTrips = useMemo(
    () =>
      computeAnnualIslandState(trips, selectedYear, undefined, null, archetypeOverride)
        .tripsOnIsland,
    [trips, selectedYear, archetypeOverride]
  );

  // Idle Background Photo Preloader: silently warm browser image cache for the active island's photos
  // 1.1s after mount (even during the LV.0 deserted intro!) so clicking any 3D model opens its crisp HD photo instantaneously!
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urls = fullYearTrips
      .flatMap((t) => (t.photos || []).map((p) => p.url))
      .filter((u) => Boolean(u) && !u.startsWith("data:"));
    if (urls.length === 0) return;

    let cancelled = false;
    const tid = window.setTimeout(() => {
      urls.forEach((rawUrl, i) => {
        window.setTimeout(() => {
          if (cancelled) return;
          const img = new window.Image();
          img.decoding = "async";
          img.src = withBasePath(rawUrl);
        }, i * 140);
      });
    }, 1100);
    return () => {
      cancelled = true;
      window.clearTimeout(tid);
    };
  }, [island.year, fullYearTrips]);

  // Keyboard shortcuts: 1-6 select biomes, Space replay, R smooth camera reset, Esc close panels
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        setPhotoOpen(false);
        setDnaOpen(false);
        setImporterOpen(false);
        setPostcardUrl(null);
        return;
      }
      if (importerOpen || postcardUrl) return;

      if (e.key >= "1" && e.key <= "6") {
        if (introStage !== "done") return;
        const idx = Number(e.key) - 1;
        const b = BIOME_ORDER[idx];
        if (b) handleDockBiomeClick(b);
      } else if (e.key === "r" || e.key === "R") {
        setResetCamTrigger((n) => n + 1);
        showWhisper("🧭 正在平滑复位 3D 视角", 2200);
      } else if (e.code === "Space") {
        e.preventDefault();
        if (introStage === "idle") {
          handleStartIntro();
        } else if (introStage === "done") {
          handleAutoPlay();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    growSound.setMasterEnabled(next);
    setBgmActive(growSound.isBgmRunning());
    if (next) {
      growSound.playPop();
      showWhisper(
        growSound.isBgmRunning()
          ? "🔊 已恢复声音与背景音乐"
          : "🔊 已恢复互动音效",
        2400
      );
    } else {
      showWhisper("🔇 已静音全部背景音乐与音效", 2400);
    }
  };

  const toggleBgm = () => {
    const nowPlaying = growSound.toggleBgm();
    setBgmOn(nowPlaying);
    setBgmActive(nowPlaying);
    if (nowPlaying) {
      if (!soundOn) setSoundOn(true);
      showWhisper("🎵 已开启 GROW 岛原味背景音乐（会随岛屿等级动态丰富编曲！）", 3400);
    } else {
      showWhisper("🎵 已关闭背景音乐（互动音效保持开启）", 2600);
    }
  };

  // Sync island level into dynamic GROW Island BGM arrangement
  useEffect(() => {
    growSound.setBgmLevel(island.totalLevel);
  }, [island.totalLevel]);

  // Auto-start GROW BGM strictly ONCE on the first non-audio user gesture (if user hasn't manually muted/stopped it)
  // and politely pause/resume when switching browser tabs.
  const didAutoStartBgmRef = useRef(false);
  useEffect(() => {
    const handleFirstGesture = (e: Event) => {
      if (didAutoStartBgmRef.current) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("[data-audio-control='true']")) {
        didAutoStartBgmRef.current = true;
        return;
      }
      didAutoStartBgmRef.current = true;
      if (growSound.enabled && growSound.isBgmWanted() && !growSound.isBgmRunning()) {
        growSound.startBgm();
        setBgmActive(growSound.isBgmRunning());
      }
    };
    const handleVisibility = () => {
      growSound.setTabHidden(document.visibilityState === "hidden");
      setBgmActive(growSound.isBgmRunning());
    };
    window.addEventListener("pointerdown", handleFirstGesture, { passive: true });
    window.addEventListener("keydown", handleFirstGesture, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  useEffect(() => {
    return () => {
      growSound.stopBgm();
    };
  }, []);

  const handleSelectYear = (year: string) => {
    clearTimers();
    setPlaybackOrder(null);
    setActiveCombo(null);
    setActiveEnding(null);
    setArchetypeOverride(null);
    setPhotoOpen(false);
    setSelectedBiome(null);
    setSelectedTripId(null);
    setSelectedYear(year);
    growSound.playLevelUp();

    const nextIsland = computeAnnualIslandState(trips, year);
    const archName = ARCHETYPE_META[nextIsland.archetype].name;
    if (introStage !== "done" && nextIsland.tripsOnIsland.length > 0) {
      setIntroStage("idle");
      setPlaybackTripIds([]);
      showWhisper(`🏝️ 已切换至「${year} 岛 · ${archName}」，点击下方按钮开启足迹成长之旅~`, 3800);
    } else {
      setIntroStage("done");
      setPlaybackTripIds(null);
      showWhisper(`🏝️ 已切换至「${year} 岛 · ${archName}」，点击任意 3D 模型即可查看旅行原图`);
    }
  };

  const handleSelectArchetype = (arch: IslandArchetype | null) => {
    setArchetypeOverride(arch);
    growSound.playPop();
    if (arch) {
      showWhisper(`🌋 已切换岛屿地貌为「${ARCHETYPE_META[arch].name}」— ${ARCHETYPE_META[arch].tagline}`, 4200);
    } else {
      showWhisper("🏝️ 已恢复按年份自动切换年度专属地貌", 3200);
    }
  };

  const handleToggleCombo = (cid: ComboId) => {
    if (activeCombo === cid) {
      setActiveCombo(null);
      growSound.playPop();
      showWhisper(`✨ 已收起「${COMBO_META[cid].name}」，小岛恢复清爽模式`, 2600);
    } else {
      setActiveCombo(cid);
      growSound.playLevelUp();
      showWhisper(`${COMBO_META[cid].icon} ${COMBO_META[cid].story}`, 5200);
    }
  };

  const handleCycleEnding = () => {
    const idx = ENDING_CYCLE.indexOf(activeEnding);
    const next = ENDING_CYCLE[(idx + 1) % ENDING_CYCLE.length];
    setActiveEnding(next);
    if (next) {
      growSound.playMaxFanfare();
      showWhisper(`${SECRET_ENDING_META[next].icon} ${SECRET_ENDING_META[next].story}`, 5500);
    } else {
      growSound.playPop();
      showWhisper("✨ 已关闭彩蛋结局，小岛恢复宁静状态", 2500);
    }
  };

  // 4-Act Chronological Evolution Replay:
  // Breathable 2-Beat EYEZMAZE theater cadence:
  //   Beat 1 (0ms): Build 3D landmark with golden spotlight beacon + build banner
  //   Beat 2 (+1350ms): Dedicated golden Upgrade Callout + 3D Onky celebration jump & confetti!
  const handleAutoPlay = (isFirstIntro = false) => {
    clearTimers();
    setActiveCombo(null);
    setActiveEnding(null);
    setTrainTierOverride(null);
    setPhotoOpen(false);
    setDnaOpen(false);
    setPlaybackOrder(null);

    const fullIsland = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride);
    const chronoTrips = fullIsland.tripsOnIsland;
    if (chronoTrips.length === 0) {
      setIntroStage("done");
      setPlaybackTripIds(null);
      return;
    }

    if (isFirstIntro || introStage !== "done") {
      setIntroStage("playing");
    }

    setPlaybackTripIds([]);
    setSelectedBiome(null);
    setSelectedTripId(null);
    setStoryText(null);

    const ERA_UPGRADE_COPY: Record<number, { icon: string; title: string; detail: string }> = {
      2: { icon: "🏕️", title: "时代进化 · 旅人营地", detail: "粉色伙伴登岛 · 野花草坪 + 温暖路灯" },
      3: { icon: "🚂", title: "时代进化 · 环岛小镇", detail: "橘色小宝登岛 · 小镇迈入繁华" },
      4: { icon: "👑", title: "时代进化 · 奇旅王国", detail: "天蓝小宝登岛 · 一家四口齐聚！" },
    };

    const RAIL_UPGRADE_COPY: Record<string, { icon: string; title: string; detail: string }> = {
      trolley: { icon: "🚙", title: "轨道通车", detail: "环岛小蓝车发车！" },
      steam: { icon: "🚂", title: "火车升级", detail: "经典蒸汽小火车鸣笛上线！" },
      express: { icon: "🚄", title: "终极进化", detail: "未来霓虹快车全速通车！" },
    };

    const BIOME_UPGRADE_COPY: Record<BiomeType, Partial<Record<2 | 3, string>>> = {
      mountain: { 2: "高地小木屋 + 行李箱缆车", 3: "山顶观景台 MAX" },
      heritage: { 2: "人文古韵升级", 3: "人文古迹 MAX" },
      city: { 2: "都市烟火升级", 3: "升起晴空小蓝楼 MAX" },
      forest: { 2: "长出蘑菇帐篷 + 翡翠池塘", 3: "解锁旋转黑胶树桩 MAX" },
      coast: { 2: "滨水港湾升级", 3: "点亮海角红白灯塔 MAX" },
      wonder: { 2: "奇观梦境升级", 3: "升起星象浑天仪 MAX" },
    };

    const collectStepUpgrades = (
      prevState: ReturnType<typeof computeAnnualIslandState>,
      nextState: ReturnType<typeof computeAnnualIslandState>
    ) => {
      const list: { icon: string; title: string; detail: string; major?: boolean }[] = [];

      if (nextState.diversity.eraStage > prevState.diversity.eraStage) {
        const era = ERA_UPGRADE_COPY[nextState.diversity.eraStage];
        if (era) list.push({ ...era, major: true });
      }
      if (nextState.diversity.trainTier !== prevState.diversity.trainTier) {
        const rail = RAIL_UPGRADE_COPY[nextState.diversity.trainTier];
        if (rail) list.push({ ...rail, major: true });
      }
      if (nextState.diversity.hasWaterfallRainbow && !prevState.diversity.hasWaterfallRainbow) {
        list.push({ icon: "🌈", title: "天空奇观", detail: "山谷升起七彩瀑布彩虹！", major: true });
      }
      if (nextState.diversity.hasPropellerPlane && !prevState.diversity.hasPropellerPlane) {
        list.push({ icon: "🛩️", title: "环球巡航", detail: "复古螺旋桨飞机拉烟起飞！", major: true });
      }
      if (nextState.diversity.hasPaperPlanes && !prevState.diversity.hasPaperPlanes) {
        list.push({ icon: "✈️", title: "人文浪漫", detail: "折纸飞机群环绕小岛！", major: true });
      }
      if (nextState.diversity.hasMiniUfo && !prevState.diversity.hasMiniUfo) {
        list.push({ icon: "🛸", title: "终极彩蛋", detail: "经典迷你 UFO 降临天际！", major: true });
      }
      if (nextState.diversity.hasFestiveBunting && !prevState.diversity.hasFestiveBunting) {
        list.push({ icon: "🎏", title: "庆典盛景", detail: "全岛挂起彩色庆典小旗！", major: true });
      }

      BIOME_ORDER.forEach((b) => {
        const prevLv = prevState.biomes[b].level;
        const nextLv = nextState.biomes[b].level;
        if (nextLv > prevLv && (nextLv === 2 || nextLv === 3)) {
          const bm = getBiomeDisplayMeta(b, nextState.archetype);
          const desc = BIOME_UPGRADE_COPY[b][nextLv as 2 | 3];
          if (desc) {
            list.push({
              icon: bm.icon,
              title: `${bm.short} ${nextLv === 3 ? "MAX" : "LV.2"}`,
              detail: desc,
              major: nextLv === 3,
            });
          }
        }
      });

      const newRecipe = nextState.diversity.recipes.find(
        (r) => r.unlocked && !prevState.diversity.recipes.some((pr) => pr.id === r.id && pr.unlocked)
      );
      if (newRecipe && list.length < 3) {
        list.push({
          icon: newRecipe.icon,
          title: `解锁配方 · ${newRecipe.name}`,
          detail: newRecipe.rewardLabel,
          major: true,
        });
      }

      return list.slice(0, 3);
    };

    let cursorMs = 550;

    chronoTrips.forEach((trip, stepIdx) => {
      const prevIds = chronoTrips.slice(0, stepIdx).map((t) => t.id);
      const nextIds = chronoTrips.slice(0, stepIdx + 1).map((t) => t.id);
      const prevState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, prevIds);
      const nextState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, nextIds);
      const levelDelta = Math.max(0, nextState.totalLevel - prevState.totalLevel);
      const upgrades = collectStepUpgrades(prevState, nextState);
      const stepStartMs = cursorMs;
      const stepDurationMs = upgrades.length >= 2 ? 4800 : upgrades.length === 1 ? 4150 : 2950;
      cursorMs += stepDurationMs;

      // BEAT 1: Build the landmark clearly with 3D spotlight beacon & crisp build banner
      const buildTid = window.setTimeout(() => {
        setPlaybackTripIds(nextIds);
        setSelectedBiome(trip.biome);
        setSelectedTripId(trip.id);
        growSound.playPop();

        const bm = getBiomeDisplayMeta(trip.biome, island.archetype);
        setGrowthBanner({
          step: stepIdx + 1,
          total: chronoTrips.length,
          date: trip.date,
          biomeIcon: bm.icon,
          biomeLabel: bm.short,
          title: trip.title,
          location: trip.location,
          levelDelta,
          upgrades,
          showUpgrades: false,
        });

        if (upgrades.length === 0 && levelDelta > 0) {
          const gentleTid = window.setTimeout(() => {
            growSound.playLevelUp();
            setLevelJumpDelta(levelDelta);
            const clr = window.setTimeout(() => setLevelJumpDelta(null), 1300);
            timersRef.current.push(clr);
          }, 720);
          timersRef.current.push(gentleTid);
        }
      }, stepStartMs);
      timersRef.current.push(buildTid);

      // BEAT 2 (+1350ms): Dedicated golden Upgrade Callout + 3D Onky cheer jump & confetti!
      if (upgrades.length > 0) {
        const upgradeTid = window.setTimeout(() => {
          setGrowthBanner((prev) => (prev ? { ...prev, showUpgrades: true } : prev));
          setUpgradeBurstSeq((n) => n + 1);
          if (levelDelta > 0) {
            setLevelJumpDelta(levelDelta);
            const clr = window.setTimeout(() => setLevelJumpDelta(null), 1700);
            timersRef.current.push(clr);
          }
          if (upgrades.some((u) => u.major)) {
            growSound.playMaxFanfare();
          } else {
            growSound.playLevelUp();
          }
        }, stepStartMs + 1350);
        timersRef.current.push(upgradeTid);
      }
    });

    // Finale: smoothly transition into Act 3 Full Exploration Mode
    const endTid = window.setTimeout(() => {
      setGrowthBanner(null);
      setLevelJumpDelta(null);
      setPlaybackTripIds(null);
      setIntroStage("done");
      setUpgradeBurstSeq((n) => n + 1);
      if (isFirstIntro) {
        setJustUnlocked(true);
        const hlTid = window.setTimeout(() => setJustUnlocked(false), 6500);
        timersRef.current.push(hlTid);
      }
      growSound.playMaxFanfare();
      showWhisper(
        isFirstIntro
          ? `🎉 ${island.year}「${fullIsland.diversity.personalityIcon} ${fullIsland.diversity.personalityTitle}」成长完成！点任意 3D 地标看原图，或点右上角 🎬 开启故事导览~`
          : `🎉 ${island.year}「${fullIsland.diversity.personalityIcon} ${fullIsland.diversity.personalityTitle}」演化完成！LV.${fullIsland.totalLevel}/${fullIsland.maxLevel}`,
        6500
      );
    }, cursorMs + 350);
    timersRef.current.push(endTid);
  };

  // Act 1 -> Act 2: Single prominent CTA button unlocks browser Web Audio BGM & begins chronological growth playback!
  const handleStartIntro = () => {
    didAutoStartBgmRef.current = true;
    if (soundOn && bgmOn && !growSound.isBgmRunning()) {
      growSound.startBgm();
      setBgmActive(growSound.isBgmRunning());
    }
    handleAutoPlay(true);
  };

  const handleManualReset = () => {
    clearTimers();
    setActiveCombo(null);
    setActiveEnding(null);
    setTrainTierOverride(null);
    setPhotoOpen(false);
    setPlaybackOrder(null);
    setSelectedBiome(null);
    setSelectedTripId(null);

    // If island is already cleared (or partway through manual rebuild), clicking ↺ again restores the FULL island!
    if (playbackTripIds !== null) {
      setPlaybackTripIds(null);
      growSound.playMaxFanfare();
      showWhisper(`🏝️ 已一键恢复「${island.year} 岛」全部足迹模型！`, 3400);
      return;
    }

    growSound.playPop();
    // Clear ALL placed 3D landmarks & upgrades cleanly back to the pure LV.0 deserted island!
    setPlaybackTripIds([]);
    showWhisper(
      `✨ ${island.year} 岛已清空为初始荒岛！点击「▶」自动重播，点底部 6 大地貌逐个重建，或再点「↺」恢复全岛~`,
      5000
    );
  };

  // URL Hash Deep-Link (#2026/<tripId>): open directly to a shared landmark on initial load!
  const didInitHashRef = useRef(false);
  useEffect(() => {
    if (didInitHashRef.current || typeof window === "undefined") return;
    didInitHashRef.current = true;
    const raw = window.location.hash.replace(/^#/, "").trim();
    if (!raw) return;
    const [rawYear, rawTripId] = raw.split("/").map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
    if (rawTripId) {
      const found = trips.find((t) => t.id === rawTripId);
      if (found) {
        const y = extractYear(found);
        setIntroStage("done");
        setPlaybackTripIds(null);
        setSelectedYear(y);
        setSelectedBiome(found.biome);
        setSelectedTripId(found.id);
        setPhotoOpen(true);
        showWhisper(`🔗 已直达分享地标「${found.title}」(${found.location})`, 4200);
        return;
      }
    }
    if (rawYear && trips.some((t) => extractYear(t) === rawYear)) {
      setSelectedYear(rawYear);
    }
  }, [trips]);

  // Keep URL hash cleanly synced with currently opened landmark for effortless 1-click sharing
  useEffect(() => {
    if (typeof window === "undefined" || !didInitHashRef.current) return;
    if (photoOpen && selectedTripId) {
      const nextHash = `#${encodeURIComponent(island.year)}/${encodeURIComponent(selectedTripId)}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, "", nextHash);
      }
    } else if (!photoOpen && window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, [photoOpen, selectedTripId, island.year]);

  // Guided Story Tour Mode: chronologically glides camera from landmark to landmark with photos & BGM!
  const stopStoryTour = () => {
    if (storyTourTimerRef.current) {
      window.clearTimeout(storyTourTimerRef.current);
      storyTourTimerRef.current = null;
    }
    setStoryTourIdx(null);
  };

  const focusStoryTourStop = (idx: number, tourList: FootprintTrip[]) => {
    if (storyTourTimerRef.current) {
      window.clearTimeout(storyTourTimerRef.current);
      storyTourTimerRef.current = null;
    }
    if (idx >= tourList.length) {
      setStoryTourIdx(null);
      setPhotoOpen(false);
      setSelectedTripId(null);
      growSound.playMaxFanfare();
      showWhisper(`🎬 「${island.year} 岛」年度故事导览播放完毕！你可以自由旋转探索~`, 4500);
      return;
    }
    const stop = tourList[idx];
    setStoryTourIdx(idx);
    setSelectedBiome(stop.biome);
    setSelectedTripId(stop.id);
    setPhotoOpen(true);
    growSound.playLevelUp();

    storyTourTimerRef.current = window.setTimeout(() => {
      focusStoryTourStop(idx + 1, tourList);
    }, 5200);
  };

  const handleToggleStoryTour = () => {
    if (storyTourIdx !== null) {
      stopStoryTour();
      growSound.playPop();
      showWhisper("🎬 已结束故事导览，恢复自由探索视角", 2600);
      return;
    }
    clearTimers();
    setActiveCombo(null);
    setActiveEnding(null);
    setPlaybackOrder(null);
    setPlaybackTripIds(null);
    const tourList = computeAnnualIslandState(trips, island.year).tripsOnIsland;
    if (tourList.length === 0) {
      showWhisper("🏝️ 当前岛屿还没有足迹照片可以导览哦~", 3000);
      return;
    }
    if (bgmOn && soundOn && !growSound.isBgmRunning()) {
      growSound.startBgm();
      setBgmActive(growSound.isBgmRunning());
    }
    focusStoryTourStop(0, tourList);
  };

  const handleSelectTripOnIsland = (tripId: string, biome: BiomeType) => {
    if (introStage === "playing") return;
    stopStoryTour();
    growSound.playShutter();
    setSelectedBiome(biome);
    setSelectedTripId(tripId);
    setPhotoOpen(true);
    const found = island.tripsOnIsland.find((t) => t.id === tripId);
    if (found) {
      const bm = getBiomeDisplayMeta(biome, island.archetype);
      showWhisper(`📸 ${bm.icon} ${found.title}（${found.date} · ${found.location}）`, 3800);
    }
  };

  const handlePinTrip = async (tripId: string) => {
    if (IS_PUBLIC_MODE) return;
    try {
      const res = await fetch("/api/trips", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: tripId, pin: true }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.trips)) {
        setTrips(data.trips);
        setSelectedTripId(tripId);
        growSound.playLevelUp();
        const found = data.trips.find((t: FootprintTrip) => t.id === tripId);
        showWhisper(`📌 已将「${found?.title || "该雕件"}」置顶到小岛主展位！`, 3400);
      }
    } catch {
      // Ignore transient errors
    }
  };

  const handleSelectBiomeOnIsland = (biome: BiomeType) => {
    stopStoryTour();
    growSound.playShutter();
    setSelectedBiome(biome);
    const bTrips = island.biomes[biome].trips;
    const latestTrip = bTrips.length > 0 ? bTrips[bTrips.length - 1] : null;
    setSelectedTripId(latestTrip ? latestTrip.id : null);
    setPhotoOpen(true);
    const lv = island.biomes[biome].level;
    if (lv > 0) {
      const bm = getBiomeDisplayMeta(biome, island.archetype);
      showWhisper(`📸 ${bm.short}：${BIOMES[biome].storyLines[lv - 1]}`, 3800);
    }
  };

  const handleDockBiomeClick = (biome: BiomeType) => {
    // In Manual Rebuild / Cleared mode (`playbackTripIds !== null`), clicking a biome builds all of that biome's trips!
    if (playbackTripIds !== null) {
      const fullState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride);
      const biomeTrips = fullState.biomes[biome].trips;
      if (biomeTrips.length === 0) {
        setSelectedBiome(biome);
        setPhotoOpen(true);
        return;
      }
      const existingSet = new Set(playbackTripIds);
      const unbuilt = biomeTrips.filter((t) => !existingSet.has(t.id));
      if (unbuilt.length > 0) {
        const nextIds = [...playbackTripIds, ...unbuilt.map((t) => t.id)];
        const allBuilt = nextIds.length >= fullState.tripsOnIsland.length;
        setPlaybackTripIds(allBuilt ? null : nextIds);
        setSelectedBiome(biome);
        setSelectedTripId(unbuilt[unbuilt.length - 1].id);
        setPhotoOpen(false);
        const bm = getBiomeDisplayMeta(biome, island.archetype);
        if (allBuilt) {
          growSound.playMaxFanfare();
          showWhisper(`🎉 全部地貌已重建完成！点击任意 3D 模型查看旅行原图~`, 4000);
        } else {
          growSound.playLevelUp();
          showWhisper(`🌱 已建造「${bm.icon} ${bm.short}」的 ${unbuilt.length} 座 3D 地标！继续点其他地貌或「↺」恢复全岛`, 3600);
        }
        return;
      }
    }

    const hasTrips = island.biomes[biome].trips.length > 0;
    if (!hasTrips) {
      setSelectedBiome(biome);
      setPhotoOpen(true);
      return;
    }

    if (photoOpen && selectedBiome === biome) {
      setPhotoOpen(false);
      return;
    }
    handleSelectBiomeOnIsland(biome);
  };

  const handleTripCreated = (trip: FootprintTrip, allTrips: FootprintTrip[]) => {
    clearTimers();
    setPlaybackOrder(null);
    setTrips(allTrips);
    const y = extractYear(trip);
    setSelectedYear(y);
    setSelectedBiome(trip.biome);
    setPhotoOpen(true);
    growSound.playMaxFanfare();
    const assetName = trip.customAsset?.label || BIOMES[trip.biome].short;
    showWhisper(
      `🌱 已将专属 3D 资产「${assetName}」种入 ${y} 岛 · ${BIOMES[trip.biome].short}，并触发区域升级！`,
      5500
    );
  };

  const handleUpdateTrip = async (id: string, updates: Partial<FootprintTrip>) => {
    if (IS_PUBLIC_MODE) return;
    const res = await fetch("/api/trips", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, updates }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "保存失败");
    }
    const data = await res.json();
    const nextTrips = (data.trips || []) as FootprintTrip[];
    const savedTrip = data.trip as FootprintTrip | undefined;
    tripsSigRef.current = JSON.stringify(nextTrips);
    setTrips(nextTrips);
    if (savedTrip) {
      const nextYear = extractYear(savedTrip);
      if (nextYear !== selectedYear) setSelectedYear(nextYear);
      setSelectedBiome(savedTrip.biome);
      setSelectedTripId(savedTrip.id);
    }
    growSound.playLevelUp();
    showWhisper(`✏️ 已保存「${savedTrip?.title || updates.title || "该足迹"}」的修改！`, 3400);
  };

  const handleDeleteTrip = async (id: string) => {
    if (IS_PUBLIC_MODE) return;
    const doomed = trips.find((t) => t.id === id);
    try {
      const res = await fetch(`/api/trips?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      const data = await res.json();
      const nextTrips = (data.trips || []) as FootprintTrip[];
      setTrips(nextTrips);
      setConfirmStampDeleteId(null);
      if (selectedTripId === id) {
        const remainingInBiome = doomed
          ? nextTrips.filter(
              (t) => extractYear(t) === extractYear(doomed) && t.biome === doomed.biome
            )
          : [];
        if (remainingInBiome.length > 0) {
          setSelectedTripId(remainingInBiome[remainingInBiome.length - 1].id);
        } else {
          setSelectedTripId(null);
          setPhotoOpen(false);
        }
      }
      growSound.playPop();
      showWhisper(
        `🗑️ 已删除「${doomed?.title || "该足迹"}」并同步移除岛上对应 3D 模型`,
        3600
      );
    } catch (err) {
      console.error("Failed to delete trip:", err);
    }
  };

  const activeBiomeState = selectedBiome ? island.biomes[selectedBiome] : null;
  const archInfo = ARCHETYPE_META[island.archetype];

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden select-none bg-[#1e6ec4]">
      {/* 1. Full-Viewport 3D GROW Island Game Stage */}
      <div className="absolute inset-0">
        <GrowIsland3D
          island={island}
          selectedBiome={selectedBiome}
          selectedTripId={selectedTripId}
          cameraFocusTripId={photoOpen ? selectedTripId : null}
          upgradeBurstSeq={upgradeBurstSeq}
          activeCombo={activeCombo}
          activeEnding={activeEnding}
          skyOverride={skyOverride}
          trainTierOverride={trainTierOverride}
          hybridMode={true}
          resetTrigger={resetCamTrigger}
          captureSnapshotRef={captureSnapshotRef}
          onSelectBiome={handleSelectBiomeOnIsland}
          onSelectTrip={handleSelectTripOnIsland}
          onInteractOnky={(msg) => showWhisper(msg, 3600)}
          onClickEmpty={() => {
            stopStoryTour();
            setPhotoOpen(false);
            setDnaOpen(false);
          }}
        />
      </div>

      {/* 2 & 3. Unified Responsive EYEZMAZE Top HUD (Mobile: clean 2-row non-overlapping header | Desktop: left/right single row!) */}
      <div className="fixed top-2.5 inset-x-2.5 sm:top-4 sm:inset-x-4 z-20 flex flex-col gap-1.5 sm:gap-2 pointer-events-none">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-1.5 md:gap-2">
          {/* Left Capsule Group: Year Switcher + Island DNA / Level Pill */}
          <div className="flex items-center justify-between md:justify-start gap-1.5 sm:gap-2 pointer-events-auto min-w-0">
            <div className="flex items-center gap-0.5 sm:gap-1 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-0.5 sm:p-1 shadow-[0_3px_0_#2b1f16] overflow-x-auto max-w-[54vw] sm:max-w-none">
              <span className="pl-1.5 pr-0.5 text-sm shrink-0" title="足迹成长岛">
                🏝️
              </span>
              {island.availableYears.map((ys) => {
                const isAct = ys.year === island.year;
                return (
                  <button
                    key={ys.year}
                    onClick={() => handleSelectYear(ys.year)}
                    className={`px-2 sm:px-2.5 py-1 rounded-xl text-[11px] sm:text-xs font-mono font-bold transition shrink-0 ${
                      isAct
                        ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                        : "text-[#574232] hover:bg-[#f4eedd]"
                    }`}
                    title={`${ys.year} · ${ARCHETYPE_META[ys.archetype].name} (${ys.tripCount}站)`}
                  >
                    {ys.year}
                  </button>
                );
              })}
            </div>

            {/* Clickable Island DNA & 8-Terrain Switcher Pill (live read-only level counter during intro) */}
            {introStage === "done" ? (
              <button
                onClick={() => {
                  setDnaOpen((v) => !v);
                  growSound.playPop();
                }}
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-2xl border-2 border-[#2b1f16] text-[11px] sm:text-xs font-bold shadow-[0_3px_0_#2b1f16] active:translate-y-[2px] active:shadow-none transition shrink-0 ${
                  dnaOpen
                    ? "bg-[#ffe44d] text-[#2b1f16]"
                    : "bg-[#fffef7] hover:bg-[#fff9dc] text-[#2b1f16]"
                }`}
                title="查看岛屿多样性星级、风貌DNA & 切换 8 种 3D 地形"
              >
                <span className="sm:hidden text-amber-500 font-extrabold">
                  ★{island.diversity.starRating}
                </span>
                <span className="hidden sm:inline text-amber-500 font-bold tracking-tight">
                  {"★".repeat(island.diversity.starRating)}
                </span>
                <span className="hidden lg:inline">{archInfo.name}</span>
                <span className="text-[#c5b6a0]">·</span>
                <span className="font-mono font-extrabold text-[#d9531e]">
                  LV.{island.totalLevel}/{island.maxLevel}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${dnaOpen ? "rotate-180" : ""}`} />
              </button>
            ) : (
              <div
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-2xl border-2 border-[#2b1f16] text-[11px] sm:text-xs font-bold text-[#2b1f16] shadow-[0_3px_0_#2b1f16] shrink-0 transition-transform duration-200 ${
                  levelJumpDelta
                    ? "bg-[#ffe44d] scale-105"
                    : "bg-[#fffef7]"
                }`}
              >
                <span>{island.diversity.eraIcon}</span>
                <span className="hidden sm:inline">{island.diversity.eraTitle}</span>
                <span className="text-[#c5b6a0]">·</span>
                <span className="font-mono font-extrabold text-[#d9531e]">
                  LV.{island.totalLevel}/{island.maxLevel}
                </span>
                {levelJumpDelta && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#9be632] border border-[#2b1f16] text-[10px] font-mono font-black text-[#2b1f16] animate-bounce">
                    +{levelJumpDelta}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right Capsule Group: Sky Switcher + Utility Controls + Local Studio Import */}
          <div className="flex items-center justify-between md:justify-end gap-1.5 sm:gap-2 pointer-events-auto">
            {/* Sky Switcher */}
            <div className="flex items-center gap-0.5 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-0.5 sm:p-1 shadow-[0_3px_0_#2b1f16] shrink-0">
              <button
                onClick={() => setSkyOverride("day")}
                className={`p-1.5 rounded-xl transition ${
                  skyOverride === "day"
                    ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                    : "text-[#6d5947] hover:bg-[#f4eedd]"
                }`}
                title="晴日"
              >
                <Sun className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setSkyOverride("sunset")}
                className={`p-1.5 rounded-xl transition ${
                  skyOverride === "sunset"
                    ? "bg-[#ff9f43] text-[#2b1f16] border border-[#2b1f16]"
                    : "text-[#6d5947] hover:bg-[#f4eedd]"
                }`}
                title="黄昏"
              >
                <Sunset className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setSkyOverride("aurora")}
                className={`p-1.5 rounded-xl transition ${
                  skyOverride === "aurora"
                    ? "bg-[#34d399] text-[#2b1f16] border border-[#2b1f16]"
                    : "text-[#6d5947] hover:bg-[#f4eedd]"
                }`}
                title="极光夜"
              >
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Utility Capsule (Progressive Disclosure: during intro only show audio controls; unlock 🎬/▶/↺/🧭/📷 after growth completes!) */}
            <div className="flex items-center gap-0.5 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-0.5 sm:p-1 shadow-[0_3px_0_#2b1f16] text-[#2b1f16] shrink-0">
              {introStage === "done" && (
                <>
                  <button
                    onClick={handleToggleStoryTour}
                    className={`p-1.5 rounded-xl transition ${
                      storyTourIdx !== null
                        ? "bg-[#9be632] text-[#2b1f16] border border-[#2b1f16]"
                        : justUnlocked
                        ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16] animate-pulse"
                        : "text-[#0c68cf] hover:bg-[#e6f3ff]"
                    }`}
                    title={storyTourIdx !== null ? "结束旅行故事导览" : "旅行故事导览放映机（逐站自动推镜看原图）"}
                  >
                    <Clapperboard className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleAutoPlay(false)}
                    className="p-1.5 rounded-xl text-[#d97706] hover:bg-[#fff5cc] transition"
                    title="演示当年成长动画"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    onClick={handleManualReset}
                    className={`p-1.5 rounded-xl transition ${
                      playbackTripIds !== null
                        ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                        : "text-[#574232] hover:bg-[#f4eedd]"
                    }`}
                    title={playbackTripIds !== null ? "恢复全岛模型" : "清空重玩（变回初始荒岛）"}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setResetCamTrigger((n) => n + 1)}
                    className="p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
                    title="重置 3D 视角"
                  >
                    <Compass className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      const snap = captureSnapshotRef.current?.();
                      if (snap) {
                        growSound.playShutter();
                        setPostcardUrl(snap);
                      }
                    }}
                    className="p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
                    title="拍一张年度成长岛明信片 PNG"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                data-audio-control="true"
                onClick={toggleBgm}
                className={`p-1.5 rounded-xl transition ${
                  bgmActive && soundOn
                    ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                    : "text-[#574232] hover:bg-[#f4eedd] opacity-60"
                }`}
                title={
                  bgmActive && soundOn
                    ? "关闭背景音乐"
                    : "播放 GROW 岛背景音乐"
                }
              >
                <Music className="w-3.5 h-3.5" />
              </button>
              <button
                data-audio-control="true"
                onClick={toggleSound}
                className={`p-1.5 rounded-xl transition ${
                  soundOn
                    ? "text-[#2b1f16] hover:bg-[#f4eedd]"
                    : "bg-rose-100 text-rose-700 border border-rose-300"
                }`}
                title={soundOn ? "静音全部声音（音乐 + 音效）" : "已静音 · 点击恢复声音"}
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>

            {/* Import Photo Primary EYEZMAZE Button (Local Studio Edition only) */}
            {!IS_PUBLIC_MODE && (
              <button
                onClick={() => {
                  setImporterBiome(undefined);
                  setImporterOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl bg-[#9be632] hover:bg-[#8cd61e] text-[#2b1f16] border-2 border-[#2b1f16] text-xs font-extrabold shadow-[0_3px_0_#2b1f16] active:translate-y-[2px] active:shadow-none transition shrink-0"
                title="导入旅行照片"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                <span className="hidden sm:inline">导入照片</span>
              </button>
            )}
          </div>
        </div>

        {/* Classic EYEZMAZE Cream & Ink Island DNA + Secret Recipes Codex + Travel Passport Stamp Book */}
        {dnaOpen && (
          <div className="pointer-events-auto w-full sm:w-[372px] max-h-[calc(100dvh-10.5rem)] md:max-h-[calc(100vh-5.5rem)] overflow-y-auto rounded-3xl bg-[#fffef7] border-2 border-[#2b1f16] text-[#2b1f16] shadow-[0_6px_0_#2b1f16] p-3.5 sm:p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-150">
            {/* Compact 3-Tab Header: Island DNA vs. Secret Recipes vs. Travel Passport Stamp Book */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="inline-flex items-center gap-0.5 bg-[#f4eedd] p-1 rounded-2xl border border-[#dfd3bc]">
                <button
                  type="button"
                  onClick={() => {
                    setDnaTab("dna");
                    growSound.playPop();
                  }}
                  className={`px-2 py-1 rounded-xl text-[11px] font-extrabold transition ${
                    dnaTab === "dna"
                      ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                      : "text-[#6d5947] hover:text-[#2b1f16]"
                  }`}
                >
                  🏝️ 岛屿DNA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDnaTab("recipes");
                    growSound.playPop();
                  }}
                  className={`px-2 py-1 rounded-xl text-[11px] font-extrabold transition ${
                    dnaTab === "recipes"
                      ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                      : "text-[#6d5947] hover:text-[#2b1f16]"
                  }`}
                >
                  🧩 配方 ({island.diversity.recipes.filter((r) => r.unlocked).length}/{island.diversity.recipes.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDnaTab("passport");
                    growSound.playPop();
                  }}
                  className={`px-2 py-1 rounded-xl text-[11px] font-extrabold transition ${
                    dnaTab === "passport"
                      ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                      : "text-[#6d5947] hover:text-[#2b1f16]"
                  }`}
                >
                  🛂 印章 ({trips.length})
                </button>
              </div>
              <button
                onClick={() => setDnaOpen(false)}
                className="p-1 rounded-xl hover:bg-[#f2ebd9] text-[#574232] transition"
                title="关闭面板"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {dnaTab === "recipes" ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between bg-[#f8f3e6] rounded-2xl px-3 py-2 border border-dashed border-[#c7b392]">
                  <div>
                    <div className="text-xs font-extrabold text-[#2b1f16]">
                      🧩 EYEZMAZE 隐藏配方图鉴
                    </div>
                    <div className="text-[10px] text-[#6d5947] mt-0.5">
                      点亮不同组合解锁专属称谓、烟火与岛屿 3D 装饰
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#ffe44d] border border-[#2b1f16] text-[10px] font-mono font-extrabold shrink-0">
                    {island.diversity.recipes.filter((r) => r.unlocked).length}/{island.diversity.recipes.length}
                  </span>
                </div>

                <div className="space-y-1.5 max-h-[350px] overflow-y-auto pr-0.5">
                  {island.diversity.recipes.map((recipe) => (
                    <div
                      key={recipe.id}
                      className={`rounded-2xl p-2.5 border-2 transition ${
                        recipe.unlocked
                          ? "bg-gradient-to-r from-[#fff9dc] to-[#fffef7] border-[#2b1f16] shadow-[0_2px_0_#2b1f16]"
                          : "bg-[#f8f5ec] border-dashed border-[#cfc2ab] text-[#6d5947]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm shrink-0">
                            {recipe.unlocked ? recipe.icon : "🔒"}
                          </span>
                          <span
                            className={`text-xs font-extrabold truncate ${
                              recipe.unlocked ? "text-[#2b1f16]" : "text-[#7a6855]"
                            }`}
                          >
                            {recipe.unlocked ? recipe.name : "??? 神秘配方"}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-extrabold shrink-0 border ${
                            recipe.unlocked
                              ? "bg-[#9be632] text-[#1c3405] border-[#2b1f16]"
                              : "bg-white text-[#7a6855] border-[#d3c5ad]"
                          }`}
                        >
                          {recipe.unlocked ? "✅ 已解锁" : recipe.progressText}
                        </span>
                      </div>
                      <div className="text-[10px] mt-1 leading-relaxed">
                        {recipe.unlocked ? (
                          <span className="text-[#8a4b08] font-semibold">
                            🎁 {recipe.rewardLabel}
                          </span>
                        ) : (
                          <span className="text-[#7c6a58]">💡 线索：{recipe.hint}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : dnaTab === "passport" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between bg-[#f8f3e6] rounded-2xl px-3 py-2 border border-dashed border-[#c7b392]">
                  <div>
                    <div className="text-xs font-extrabold text-[#2b1f16]">
                      ✈️ 个人旅行护照印章册
                    </div>
                    <div className="text-[10px] font-mono text-[#6d5947] mt-0.5">
                      点击任意邮戳 · 直接飞镜定位对应 3D 地标
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#ffe44d] border border-[#2b1f16] text-[10px] font-mono font-extrabold">
                    {trips.length} 枚
                  </span>
                </div>

                {trips.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#7c6a58]">
                    还没有收集到旅行印章，导入首张旅行照片即可盖章！
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-[340px] overflow-y-auto pr-0.5 py-0.5">
                    {[...trips]
                      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
                      .map((tr, idx) => {
                        const trYear = extractYear(tr);
                        const trArch = getArchetypeForYear(trYear);
                        const bm = getBiomeDisplayMeta(tr.biome, trArch);
                        const isSelected = selectedTripId === tr.id && photoOpen;
                        const tilt = idx % 2 === 0 ? "-rotate-1" : "rotate-1";
                        const stampTone =
                          tr.biome === "mountain"
                            ? "border-[#2563eb]/60 bg-[#eff6ff] text-[#1e3a8a]"
                            : tr.biome === "heritage"
                            ? "border-[#b45309]/60 bg-[#fffbeb] text-[#78350f]"
                            : tr.biome === "city"
                            ? "border-[#db2777]/60 bg-[#fdf2f8] text-[#831843]"
                            : tr.biome === "forest"
                            ? "border-[#15803d]/60 bg-[#f0fdf4] text-[#14532d]"
                            : tr.biome === "coast"
                            ? "border-[#0284c7]/60 bg-[#f0f9ff] text-[#0c4a6e]"
                            : "border-[#7c3aed]/60 bg-[#f5f3ff] text-[#4c1d95]";
                        return (
                          <div key={tr.id} className="relative group">
                            <button
                              type="button"
                              onClick={() => {
                                stopStoryTour();
                                setSelectedYear(trYear);
                                setSelectedBiome(tr.biome);
                                setSelectedTripId(tr.id);
                                setPhotoOpen(true);
                                setDnaOpen(false);
                                growSound.playShutter();
                                showWhisper(`🛂 已从护照印章飞往「${tr.title}」(${tr.location})`, 3600);
                              }}
                              className={`w-full text-left rounded-2xl border-2 border-dashed p-2.5 transition hover:scale-[1.03] active:scale-[0.98] ${tilt} ${stampTone} ${
                                isSelected ? "ring-2 ring-[#2b1f16] shadow-[0_2px_0_#2b1f16]" : ""
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-extrabold opacity-80">
                                <span>{trYear}</span>
                                <span>{bm.icon}</span>
                              </div>
                              <div className="text-xs font-extrabold truncate mt-1">
                                {tr.title}
                              </div>
                              <div className="text-[10px] truncate opacity-75 mt-0.5">
                                {tr.location}
                              </div>
                              <div className="text-[9px] font-mono uppercase tracking-wider opacity-65 mt-1 pt-1 border-t border-current/20">
                                STAMP · {tr.date}
                              </div>
                            </button>
                            {!IS_PUBLIC_MODE && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (confirmStampDeleteId === tr.id) {
                                    handleDeleteTrip(tr.id);
                                  } else {
                                    setConfirmStampDeleteId(tr.id);
                                    window.setTimeout(() => {
                                      setConfirmStampDeleteId((prev) =>
                                        prev === tr.id ? null : prev
                                      );
                                    }, 3500);
                                  }
                                }}
                                className={`absolute -top-1.5 -right-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold border shadow-xs transition ${
                                  confirmStampDeleteId === tr.id
                                    ? "bg-rose-600 text-white border-rose-800 opacity-100"
                                    : "bg-white/95 text-rose-600 border-rose-200 opacity-85 hover:opacity-100 hover:bg-rose-50"
                                }`}
                                title={
                                  confirmStampDeleteId === tr.id
                                    ? "再点一次确认删除"
                                    : `删除「${tr.title}」`
                                }
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                                {confirmStampDeleteId === tr.id && <span>确认?</span>}
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            ) : (
              <>
            {/* Dynamic Annual Personality Title & Diversity Star Rating */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-base shrink-0">{island.diversity.personalityIcon}</span>
                  <span className="text-sm font-extrabold truncate">
                    {island.diversity.personalityTitle}
                  </span>
                </div>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16] shrink-0">
                  多样性 {island.diversity.diversityScore}
                </span>
              </div>
              <div className="text-[11px] text-[#6d5947] leading-snug">
                {island.diversity.personalityTagline}
              </div>
              <div className="flex items-center justify-between pt-0.5">
                <div className="flex items-center gap-0.5 text-amber-500">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= island.diversity.starRating ? "fill-amber-400 text-[#2b1f16]" : "text-stone-300"
                      }`}
                    />
                  ))}
                  <span className="text-[11px] text-[#6d5947] font-medium ml-1.5">
                    {island.diversity.uniqueAssetKinds} 类专属地标
                  </span>
                </div>
                <span className="text-[10px] font-mono font-bold text-[#8a5a18] bg-[#fff5cc] px-2 py-0.5 rounded-full border border-[#e6be4c]">
                  👨‍👩‍👧‍👦 岛民 {island.familyCount}/4
                </span>
              </div>
            </div>

            {/* 4-Act Island Era Evolution Strip */}
            <div className="grid grid-cols-4 gap-1 bg-[#f8f3e6] rounded-2xl p-1.5 border border-[#dfd3bc]">
              {(
                [
                  { stage: 1, icon: "🌱", label: "荒岛" },
                  { stage: 2, icon: "🏕️", label: "营地" },
                  { stage: 3, icon: "🚂", label: "小镇" },
                  { stage: 4, icon: "👑", label: "王国" },
                ] as const
              ).map((item) => {
                const reached = island.diversity.eraStage >= item.stage;
                const current = island.diversity.eraStage === item.stage;
                return (
                  <div
                    key={item.stage}
                    className={`flex flex-col items-center justify-center py-1 rounded-xl text-[10px] font-extrabold transition ${
                      current
                        ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16] shadow-[0_1.5px_0_#2b1f16]"
                        : reached
                        ? "bg-[#e7f7c8] text-[#2d4d0a] border border-[#a8d85c]"
                        : "text-[#9c8c78]"
                    }`}
                  >
                    <span className="text-xs leading-none">{item.icon}</span>
                    <span className="mt-0.5">{item.label}</span>
                  </div>
                );
              })}
            </div>

            {/* 4-Dimension Travel DNA Bars */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 bg-[#f8f3e6] rounded-2xl p-2.5 border border-[#dfd3bc]">
              {(
                [
                  {
                    key: "wilderness",
                    label: "🏔️ 山野自然",
                    val: island.diversity.dnaAxes.wilderness,
                    text: "text-[#15803d]",
                    bar: "from-[#84cc16] to-[#16a34a]",
                  },
                  {
                    key: "story",
                    label: "🎓 人文故事",
                    val: island.diversity.dnaAxes.story,
                    text: "text-[#b45309]",
                    bar: "from-[#fbbf24] to-[#d97706]",
                  },
                  {
                    key: "urban",
                    label: "🌆 都市烟火",
                    val: island.diversity.dnaAxes.urban,
                    text: "text-[#e11d48]",
                    bar: "from-[#fb7185] to-[#e11d48]",
                  },
                  {
                    key: "voyage",
                    label: "✨ 海风奇遇",
                    val: island.diversity.dnaAxes.voyage,
                    text: "text-[#0284c7]",
                    bar: "from-[#38bdf8] to-[#6366f1]",
                  },
                ] as const
              ).map((axis) => (
                <div key={axis.key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span>{axis.label}</span>
                    <span className={`font-mono ${axis.text}`}>{axis.val}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white border border-[#2b1f16]/25 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${axis.bar} transition-all duration-500`}
                      style={{ width: `${axis.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* 3D Scene Evolutions & 3-Stage Rail Transport Selector */}
            <div className="space-y-2 bg-[#f8f3e6] rounded-2xl p-2.5 border border-[#dfd3bc]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#2b1f16]">
                  🚂 环岛交通形态（随时代 & 都市 DNA 进化）
                </span>
                {trainTierOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      setTrainTierOverride(null);
                      growSound.playPop();
                      showWhisper("✨ 已恢复按时代与都市 DNA 自动进化环岛交通", 2800);
                    }}
                    className="text-[10px] font-bold text-[#0c68cf] hover:underline shrink-0"
                  >
                    自动
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "trolley", icon: "🚙", label: "小蓝车" },
                    { id: "steam", icon: "🚂", label: "蒸汽火车" },
                    { id: "express", icon: "🚄", label: "未来快车" },
                  ] as const
                ).map((t) => {
                  const activeRail = trainTierOverride ?? island.diversity.trainTier;
                  const isActive = activeRail === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTrainTierOverride(t.id);
                        growSound.playWhistle();
                        showWhisper(`🚂 已切换环岛交通为「${t.icon} ${t.label}」！`, 2800);
                      }}
                      className={`flex items-center justify-center gap-1 py-1 rounded-xl text-[10px] font-extrabold border transition ${
                        isActive
                          ? "bg-[#ffe44d] text-[#2b1f16] border-[#2b1f16] shadow-[0_1.5px_0_#2b1f16]"
                          : "bg-white text-[#6d5947] border-[#d8cbb4] hover:bg-[#fff9dc]"
                      }`}
                    >
                      <span>{t.icon}</span>
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1 pt-0.5">
                {[
                  { on: island.diversity.hasWaterfallRainbow, icon: "🌈", label: "高地彩虹" },
                  { on: island.diversity.hasFestiveBunting, icon: "🎏", label: "庆典彩旗" },
                  { on: island.diversity.hasPaperPlanes, icon: "✈️", label: "纸飞机/许愿灯" },
                  { on: island.diversity.hasPropellerPlane, icon: "🛩️", label: "螺旋桨飞机" },
                  { on: island.diversity.hasMiniUfo, icon: "🛸", label: "终极小UFO" },
                ].map((evo) => (
                  <span
                    key={evo.label}
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      evo.on
                        ? "bg-[#e7f7c8] text-[#224107] border-[#93c944]"
                        : "bg-white/70 text-[#9c8c78] border-dashed border-[#cfc2ab]"
                    }`}
                  >
                    <span>{evo.on ? evo.icon : "🔒"}</span>
                    <span>{evo.label}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Unlocked Travel Traits */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#6d5947] font-bold">已点亮的旅行风貌标签</div>
              <div className="flex flex-wrap gap-1.5">
                {island.diversity.traitsUnlocked.length > 0 ? (
                  island.diversity.traitsUnlocked.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f4eedd] border border-[#2b1f16]/40 text-[11px] font-semibold text-[#2b1f16]"
                    >
                      <span>{TRAIT_META[t].icon}</span>
                      <span>{TRAIT_META[t].label}</span>
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-[#8c7865]">导入任意一张旅行照片即可激活首个风貌</span>
                )}
              </div>
            </div>

            {/* Next Milestone Guidance */}
            <div className="text-[11px] font-medium text-[#6b440a] bg-[#fff5cc] border border-[#e6be4c] rounded-xl px-2.5 py-2 leading-relaxed">
              💡 {island.diversity.nextMilestoneHint}
            </div>

            {/* 8-World Live 3D Archetype Switcher */}
            <div className="space-y-2 pt-1 border-t border-[#e5dac5]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#2b1f16]">
                  🗺️ 8 种 3D 岛屿世界（地形/山脉/码头/环境全不同）
                </span>
                {archetypeOverride && (
                  <button
                    onClick={() => handleSelectArchetype(null)}
                    className="text-[10px] font-bold text-[#0c68cf] hover:underline"
                  >
                    按年份自动
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-[224px] overflow-y-auto pr-0.5">
                {ARCHETYPE_ORDER.map((arch) => {
                  const meta = ARCHETYPE_META[arch];
                  const active = island.archetype === arch;
                  return (
                    <button
                      key={arch}
                      onClick={() => handleSelectArchetype(arch)}
                      className={`text-left px-2.5 py-2 rounded-xl border-2 transition ${
                        active
                          ? "bg-[#9be632] text-[#2b1f16] border-[#2b1f16] shadow-[0_2px_0_#2b1f16]"
                          : "bg-white hover:bg-[#f8f3e6] border-[#d8cbb4] text-[#2b1f16]"
                      }`}
                    >
                      <div className="flex items-center gap-1 text-xs font-bold truncate">
                        <span>{meta.icon}</span>
                        <span className="truncate">{meta.name}</span>
                      </div>
                      <div
                        className={`text-[10px] truncate mt-0.5 ${
                          active ? "text-[#2b4d08]" : "text-[#7c6a58]"
                        }`}
                      >
                        {meta.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
              </>
            )}
          </div>
        )}

        {/* Top-Center 2-Beat Growth Theater Card OR Story Tour Pill OR Live Draft OR Classic Whisper */}
        {!dnaOpen && (
          growthBanner ? (
            <div className="self-center pointer-events-none flex flex-col items-center gap-1.5 max-w-[calc(100vw-1.5rem)] sm:max-w-md">
              {/* Beat 1: Crisp Non-Truncated Landmark Build Card */}
              <div className="w-full px-3.5 py-2 rounded-2xl bg-[#fffef7]/95 border-2 border-[#2b1f16] text-[#2b1f16] shadow-[0_4px_0_#2b1f16] animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold text-[#6d5947]">
                  <span>
                    第 {growthBanner.step}/{growthBanner.total} 站 · {growthBanner.date} · {growthBanner.biomeIcon}{" "}
                    {growthBanner.biomeLabel}
                  </span>
                  {growthBanner.levelDelta > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#ffe44d] border border-[#2b1f16] text-[10px] font-mono font-extrabold text-[#2b1f16] shrink-0">
                      +{growthBanner.levelDelta} LV
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs sm:text-sm font-extrabold leading-snug">
                  🏗️ 建造「{growthBanner.title}」
                  <span className="ml-1 text-[11px] font-semibold text-[#6d5947]">
                    ({growthBanner.location})
                  </span>
                </div>
              </div>

              {/* Beat 2 (+1350ms): Dedicated EYEZMAZE Golden Upgrade Callout Strip! */}
              {growthBanner.showUpgrades && growthBanner.upgrades.length > 0 && (
                <div className="w-full px-3.5 py-2 rounded-2xl bg-[#ffe44d] border-2 border-[#2b1f16] text-[#2b1f16] shadow-[0_4px_0_#2b1f16] space-y-1 animate-in fade-in zoom-in-95 duration-200">
                  {growthBanner.upgrades.map((u, idx) => (
                    <div
                      key={`${u.title}-${idx}`}
                      className="flex items-start gap-1.5 text-[11px] sm:text-xs leading-snug"
                    >
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-lg bg-[#9be632] border border-[#2b1f16] text-[10px] font-black shrink-0">
                        UP!
                      </span>
                      <div className="min-w-0">
                        <span className="font-extrabold">
                          {u.icon} {u.title}
                        </span>
                        <span className="mx-1 text-[#6d5947]">·</span>
                        <span className="font-semibold text-[#3d2e22]">{u.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : storyTourIdx !== null && island.tripsOnIsland[storyTourIdx] ? (
            <div className="self-center pointer-events-auto max-w-full">
              <div className="flex items-center gap-1.5 sm:gap-2 pl-3 pr-1.5 py-1 sm:py-1.5 rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] text-[11px] sm:text-xs font-extrabold text-[#2b1f16] shadow-[0_3px_0_#2b1f16] max-w-full">
                <span className="inline-block w-2 h-2 rounded-full bg-[#22c55e] animate-pulse shrink-0" />
                <span className="truncate">
                  🎬 {storyTourIdx + 1}/{island.tripsOnIsland.length} ·{" "}
                  {island.tripsOnIsland[storyTourIdx].title}
                </span>
                <button
                  type="button"
                  onClick={() => focusStoryTourStop(storyTourIdx + 1, island.tripsOnIsland)}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-xl bg-[#ffe44d] hover:bg-[#ffd61a] border border-[#2b1f16] text-[10px] sm:text-[11px] font-bold transition shrink-0"
                >
                  <span>{storyTourIdx + 1 >= island.tripsOnIsland.length ? "完成" : "下一站"}</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={stopStoryTour}
                  className="p-0.5 rounded-lg hover:bg-[#f4eedd] text-[#574232] shrink-0"
                  title="结束导览"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : !IS_PUBLIC_MODE && liveDraft && !importerOpen ? (
            <div className="self-center pointer-events-auto max-w-full">
              <div className="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-2xl bg-[#f5f0ff] border-2 border-[#2b1f16] text-[11px] sm:text-xs font-extrabold text-[#2b1f16] shadow-[0_3px_0_#2b1f16] max-w-full">
                <span className="inline-block w-2 h-2 rounded-full bg-violet-600 animate-pulse shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    setImporterBiome(liveDraft.blueprint.biome);
                    setImporterOpen(true);
                  }}
                  className="hover:underline text-left truncate"
                >
                  ✨ Antigravity 更新 3D 雕塑「{liveDraft.blueprint.name}」v{liveDraft.version} · 点击预览 →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fetch("/api/ai-asset/draft", { method: "DELETE" }).catch(() => {});
                    setLiveDraft(null);
                  }}
                  className="p-0.5 rounded-lg hover:bg-violet-200 text-[#574232] shrink-0"
                  title="忽略本次草稿"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            storyText &&
            !photoOpen && (
              <div className="self-center pointer-events-none max-w-full">
                <div className="px-3 sm:px-4 py-1 sm:py-1.5 rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] text-[11px] sm:text-xs font-bold text-[#2b1f16] shadow-[0_3px_0_#2b1f16] max-w-[calc(100vw-1.5rem)] sm:max-w-md truncate">
                  {storyText}
                </div>
              </div>
            )
          )
        )}
      </div>

      {/* 4. Responsive Crisp Photo Card (Desktop: top-right floating | Mobile: bottom-sheet drawer!) */}
      {photoOpen && selectedBiome && (
        <div className="fixed inset-x-2.5 bottom-[64px] sm:bottom-[72px] md:inset-x-auto md:bottom-auto md:right-4 md:top-16 z-30 pointer-events-auto animate-in fade-in duration-150">
          <TripPhotoPanel
            biome={selectedBiome}
            year={island.year}
            archetype={island.archetype}
            level={activeBiomeState?.level ?? 0}
            trips={activeBiomeState?.trips ?? []}
            focusedTripId={selectedTripId}
            slotAllocation={island.slotAllocation}
            onSelectTripId={(tid) => {
              stopStoryTour();
              setSelectedTripId(tid);
            }}
            onPinTrip={IS_PUBLIC_MODE ? undefined : handlePinTrip}
            onCopyShareLink={(_tid, title) =>
              showWhisper(`🔗 已复制「${title}」直达链接，发给朋友点开直接飞到这座地标！`, 3400)
            }
            onClose={() => {
              stopStoryTour();
              setPhotoOpen(false);
            }}
            onUpdateTrip={IS_PUBLIC_MODE ? undefined : handleUpdateTrip}
            onDeleteTrip={IS_PUBLIC_MODE ? undefined : handleDeleteTrip}
            onOpenImporter={
              IS_PUBLIC_MODE
                ? undefined
                : (b) => {
                    setImporterBiome(b);
                    setImporterOpen(true);
                  }
            }
          />
        </div>
      )}

      {/* 5. Bottom-Center Progressive 3-Act Bar:
             Act 1 ("idle"): Single prominent EYEZMAZE CTA button on deserted island
             Act 2 ("playing"): Clean live evolution counter pill (no skip button, uninterrupted show)
             Act 3 ("done"): Full 6-Biome + ✨ Secret Ending tactile dock */}
      <div className="fixed bottom-3 sm:bottom-4 inset-x-2 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20 flex justify-center pointer-events-none">
        {introStage === "idle" ? (
          <button
            type="button"
            onClick={handleStartIntro}
            className="pointer-events-auto group inline-flex items-center gap-2 sm:gap-2.5 px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-2xl bg-[#ffe44d] hover:bg-[#ffd61a] text-[#2b1f16] border-2 border-[#2b1f16] shadow-[0_5px_0_#2b1f16] active:translate-y-[3px] active:shadow-[0_2px_0_#2b1f16] transition font-extrabold text-[13px] sm:text-base whitespace-nowrap"
          >
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#2b1f16] text-[#ffe44d] group-hover:scale-110 transition-transform shrink-0">
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            </span>
            <span>开启 {island.year} 足迹成长之旅</span>
            <span className="px-2 py-0.5 rounded-full bg-[#fffef7] border border-[#2b1f16] text-[11px] sm:text-xs font-mono font-bold text-[#d9531e] shrink-0">
              共 {fullYearTrips.length} 站
            </span>
          </button>
        ) : introStage === "playing" ? (
          <div className="pointer-events-none inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#fffef7]/95 border-2 border-[#2b1f16] text-xs font-extrabold text-[#2b1f16] shadow-[0_4px_0_#2b1f16] whitespace-nowrap">
            <span className="inline-block w-2 h-2 rounded-full bg-[#8cd61e] animate-pulse" />
            <span>
              {island.diversity.eraIcon} {island.diversity.eraTitle}
            </span>
            <span className="text-[#c5b6a0]">·</span>
            <span className="font-mono text-[#d9531e]">
              {playbackTripIds?.length ?? 0}/{fullYearTrips.length} 站建造中...
            </span>
          </div>
        ) : (
          <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl px-1.5 py-1 sm:px-2 sm:py-1.5 shadow-[0_4px_0_#2b1f16] whitespace-nowrap max-w-full overflow-x-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* 6 Biomes (Global Travel Archetypes + Island-Themed World Aliases!) */}
            {BIOME_ORDER.map((b) => {
              const meta = getBiomeDisplayMeta(b, island.archetype);
              const state = island.biomes[b];
              const isSel = photoOpen && selectedBiome === b;
              const lv = state.level;
              return (
                <button
                  key={b}
                  onClick={() => handleDockBiomeClick(b)}
                  className={`relative inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-bold transition shrink-0 active:translate-y-[1px] ${
                    isSel
                      ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                      : lv > 0
                      ? "text-[#2b1f16] hover:bg-[#f4eedd]"
                      : "text-[#9c8c7a] hover:text-[#2b1f16] hover:bg-[#f4eedd]"
                  }`}
                  title={`${meta.label} (${lv === 3 ? "MAX" : `LV.${lv}`}) — 点击看照片`}
                >
                  <span className="text-sm leading-none">{meta.icon}</span>
                  <span className="hidden md:inline">{meta.short}</span>
                  {lv > 0 && (
                    <span
                      className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full border border-[#2b1f16] ${
                        lv === 3 ? "bg-[#ffe44d]" : "bg-[#8cd61e]"
                      }`}
                    />
                  )}
                </button>
              );
            })}

            {/* On-Demand Secret Ending Cycler */}
            <div className="w-[2px] h-5 bg-[#e3d7c1] mx-0.5 sm:mx-1 shrink-0" />
            <button
              onClick={handleCycleEnding}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                activeEnding
                  ? "bg-[#a78bfa] text-[#2b1f16] border border-[#2b1f16]"
                  : "text-[#574232] hover:bg-[#f4eedd]"
              }`}
              title="点击切换/关闭年度彩蛋结局（UFO / 火箭 / 云鲸 / 热气球）"
            >
              <span>{activeEnding ? SECRET_ENDING_META[activeEnding].icon : "✨"}</span>
              <span className="hidden sm:inline">
                {activeEnding ? SECRET_ENDING_META[activeEnding].title.slice(0, 4) : "彩蛋"}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* 6. Apple Photos Importer Modal (Local Studio Edition only — completely tree-shaken out of Public Showcase builds) */}
      {!IS_PUBLIC_MODE && ApplePhotosImporter && importerOpen && (
        <ApplePhotosImporter
          open={importerOpen}
          defaultBiome={importerBiome}
          activeYear={island.year}
          existingYearTrips={island.tripsOnIsland}
          initialDraft={liveDraft}
          onDraftConsumed={() => setLiveDraft(null)}
          onClose={() => setImporterOpen(false)}
          onTripCreated={handleTripCreated}
        />
      )}

      {/* 7. Annual Island Postcard Snapshot Modal */}
      <PostcardModal
        open={Boolean(postcardUrl)}
        snapshotDataUrl={postcardUrl}
        island={island}
        onClose={() => setPostcardUrl(null)}
      />
    </div>
  );
}
