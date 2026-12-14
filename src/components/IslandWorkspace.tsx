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
import GrowIsland3D, { SkyMode, UpgradeVisualTarget } from "./GrowIsland3D";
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
  Wand2,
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
  // Authentic EYEZMAZE GROW Island Gameplay Flow:
  // "planting" = start on empty LV.0 island; player clicks bespoke Travel Visa Stamps in any order to plant & trigger chain upgrades!
  // "playing"  = optional auto-demonstration chronological build
  // "done"     = completed clutter-free 3D island (zero bottom biome status bar; full exploration, 🎬 story tour, 📷 postcard)
  const [introStage, setIntroStage] = useState<"planting" | "playing" | "done">(
    hasPublicTripsOnLoad ? "planting" : "done"
  );
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [upgradeBurst, setUpgradeBurst] = useState<{
    seq: number;
    targets: UpgradeVisualTarget[];
  } | null>(null);
  const [levelFlash, setLevelFlash] = useState(false);
  const [flashingBiomes, setFlashingBiomes] = useState<BiomeType[]>([]);
  const [completionCard, setCompletionCard] = useState<{
    totalLevel: number;
    maxLevel: number;
    starRating: number;
    personalityIcon: string;
    personalityTitle: string;
  } | null>(null);
  const [growthBanner, setGrowthBanner] = useState<{
    photoUrl: string | null;
    title: string;
    date: string;
    location: string;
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
    setLevelFlash(false);
    setFlashingBiomes([]);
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
        setCompletionCard(null);
        return;
      }
      if (importerOpen || postcardUrl) return;

      if (e.key === "r" || e.key === "R") {
        setResetCamTrigger((n) => n + 1);
        showWhisper("🧭 正在平滑复位 3D 视角", 2200);
      } else if (e.code === "Space") {
        e.preventDefault();
        if (introStage === "done") {
          handleAutoPlay(false);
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
    setCompletionCard(null);
    if (introStage !== "done" && nextIsland.tripsOnIsland.length > 0) {
      setIntroStage("planting");
      setPlaybackTripIds([]);
      showWhisper(`🏝️ 已切换至「${year} 岛 · ${archName}」，点选旅行签证印章开始种岛吧！`, 3800);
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
      showWhisper(`${ARCHETYPE_META[arch].icon} 已切换岛屿世界为「${ARCHETYPE_META[arch].name}」`, 3600);
    } else {
      showWhisper("🏝️ 已恢复按年份自动切换专属岛屿地貌", 3200);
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

  // Shared GROW Chain-Upgrade Detector (used by both interactive Visa-Stamp planting & auto-replay!)
  const collectStepUpgrades = (
    prevState: ReturnType<typeof computeAnnualIslandState>,
    nextState: ReturnType<typeof computeAnnualIslandState>,
    tripId: string
  ): { targets: UpgradeVisualTarget[]; upgradedBiomes: BiomeType[]; isMajor: boolean } => {
    const targets: UpgradeVisualTarget[] = [];
    const upgradedBiomes: BiomeType[] = [];
    let isMajor = false;

    if (nextState.familyCount > prevState.familyCount) {
      for (let m = prevState.familyCount; m < nextState.familyCount; m++) {
        if (m === 1 || m === 2 || m === 3) {
          targets.push({ kind: "family", memberIndex: m });
          isMajor = true;
        }
      }
    }
    if (nextState.diversity.trainTier !== prevState.diversity.trainTier) {
      targets.push({ kind: "rail" });
      isMajor = true;
    }
    if (nextState.diversity.hasWaterfallRainbow && !prevState.diversity.hasWaterfallRainbow) {
      targets.push({ kind: "rainbow" });
      isMajor = true;
    }
    if (nextState.diversity.hasPropellerPlane && !prevState.diversity.hasPropellerPlane) {
      targets.push({ kind: "biplane" });
      isMajor = true;
    }
    if (nextState.diversity.hasPaperPlanes && !prevState.diversity.hasPaperPlanes) {
      targets.push({ kind: "paperPlanes" });
      isMajor = true;
    }
    if (nextState.diversity.hasMiniUfo && !prevState.diversity.hasMiniUfo) {
      targets.push({ kind: "ufo" });
      isMajor = true;
    }

    BIOME_ORDER.forEach((b) => {
      const prevLv = prevState.biomes[b].level;
      const nextLv = nextState.biomes[b].level;
      if (nextLv > prevLv) {
        upgradedBiomes.push(b);
        if (nextLv === 2 || nextLv === 3) {
          targets.push({ kind: "biome", biome: b, level: nextLv });
          if (nextLv === 3) isMajor = true;
        }
      }
    });

    const recipeUp = nextState.diversity.recipes.some(
      (r) => r.unlocked && !prevState.diversity.recipes.some((pr) => pr.id === r.id && pr.unlocked)
    );
    if (recipeUp) {
      isMajor = true;
      if (targets.length === 0) {
        targets.push({ kind: "trip", tripId });
      }
    }

    return { targets, upgradedBiomes, isMajor };
  };

  // Interactive GROW Visa-Stamp Planting:
  // Player clicks any unplanted Visa Stamp -> plants its 3D landmark -> nourishes & levels up island systems!
  const handlePlantVisaStamp = (trip: FootprintTrip) => {
    const currentIds = playbackTripIds ?? [];
    if (currentIds.includes(trip.id)) return;

    didAutoStartBgmRef.current = true;
    if (soundOn && bgmOn && !growSound.isBgmRunning()) {
      growSound.startBgm();
      setBgmActive(growSound.isBgmRunning());
    }

    clearTimers();
    setCompletionCard(null);
    setPhotoOpen(false);
    setDnaOpen(false);

    const nextIds = [...currentIds, trip.id];
    const prevState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, currentIds);
    const nextState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, nextIds);
    const { targets, upgradedBiomes, isMajor } = collectStepUpgrades(prevState, nextState, trip.id);
    const hasChainUpgrade = targets.length > 0;
    const isFinalStamp = nextIds.length >= fullYearTrips.length;

    // Beat 1 (0ms): Plant landmark on island + show Polaroid photo card
    setPlaybackTripIds(nextIds);
    setSelectedBiome(trip.biome);
    setSelectedTripId(trip.id);
    growSound.playPop();

    const rawPhoto = trip.photos?.[0]?.url || null;
    setGrowthBanner({
      photoUrl: rawPhoto ? withBasePath(rawPhoto) : null,
      title: trip.title,
      date: trip.date,
      location: trip.location,
    });

    const hideBannerTid = window.setTimeout(() => {
      setGrowthBanner(null);
    }, isFinalStamp ? 2250 : 2500);
    timersRef.current.push(hideBannerTid);

    // Beat 2 (+780ms): Chain-reaction GROW upgrades + 3D "UP!" sprites + bottom upgrade bar flash!
    const beat2Tid = window.setTimeout(() => {
      if (upgradedBiomes.length > 0) {
        setFlashingBiomes(upgradedBiomes);
        const clrBiome = window.setTimeout(() => setFlashingBiomes([]), 1650);
        timersRef.current.push(clrBiome);
      }
      if (hasChainUpgrade) {
        setUpgradeBurst((prev) => ({ seq: (prev?.seq ?? 0) + 1, targets }));
        setLevelFlash(true);
        const clrLv = window.setTimeout(() => setLevelFlash(false), 1400);
        timersRef.current.push(clrLv);
        if (isMajor) {
          growSound.playMaxFanfare();
        } else {
          growSound.playLevelUp();
        }
      } else {
        growSound.playLevelUp();
      }
    }, 780);
    timersRef.current.push(beat2Tid);

    // Final Stamp Planted -> Unlock Completed Island & present GROW Island Final Level Rank!
    if (isFinalStamp) {
      const doneTid = window.setTimeout(() => {
        setGrowthBanner(null);
        setFlashingBiomes([]);
        setLevelFlash(false);
        setSelectedBiome(null);
        setSelectedTripId(null);
        setIntroStage("done");
        setJustUnlocked(true);
        const hlTid = window.setTimeout(() => setJustUnlocked(false), 6500);
        timersRef.current.push(hlTid);
        setUpgradeBurst((prev) => ({ seq: (prev?.seq ?? 0) + 1, targets: [] }));
        growSound.playMaxFanfare();
        setCompletionCard({
          totalLevel: nextState.totalLevel,
          maxLevel: nextState.maxLevel,
          starRating: nextState.diversity.starRating,
          personalityIcon: nextState.diversity.personalityIcon,
          personalityTitle: nextState.diversity.personalityTitle,
        });
      }, 2350);
      timersRef.current.push(doneTid);
    }
  };

  // Optional 4-Act Chronological Auto-Demonstration (finishes remaining stamps or replays full sequence)
  const handleAutoPlay = (continueFromCurrent = false) => {
    clearTimers();
    setCompletionCard(null);
    setActiveCombo(null);
    setActiveEnding(null);
    setTrainTierOverride(null);
    setPhotoOpen(false);
    setDnaOpen(false);
    setPlaybackOrder(null);

    didAutoStartBgmRef.current = true;
    if (soundOn && bgmOn && !growSound.isBgmRunning()) {
      growSound.startBgm();
      setBgmActive(growSound.isBgmRunning());
    }

    const fullIsland = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride);
    const chronoTrips = fullIsland.tripsOnIsland;
    if (chronoTrips.length === 0) {
      setIntroStage("done");
      setPlaybackTripIds(null);
      return;
    }

    const baseIds =
      continueFromCurrent && playbackTripIds && playbackTripIds.length < chronoTrips.length
        ? playbackTripIds
        : [];
    const remainingTrips = chronoTrips.filter((t) => !baseIds.includes(t.id));

    setIntroStage("playing");
    setPlaybackTripIds(baseIds);
    setSelectedBiome(null);
    setSelectedTripId(null);
    setStoryText(null);

    let cursorMs = 450;

    remainingTrips.forEach((trip, idx) => {
      const prevIds = [...baseIds, ...remainingTrips.slice(0, idx).map((t) => t.id)];
      const nextIds = [...baseIds, ...remainingTrips.slice(0, idx + 1).map((t) => t.id)];
      const prevState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, prevIds);
      const nextState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, nextIds);
      const { targets, upgradedBiomes, isMajor } = collectStepUpgrades(prevState, nextState, trip.id);
      const hasUpgrade = targets.length > 0;
      const stepStartMs = cursorMs;
      const stepDurationMs = hasUpgrade ? 3600 : 2650;
      cursorMs += stepDurationMs;

      const buildTid = window.setTimeout(() => {
        setPlaybackTripIds(nextIds);
        setSelectedBiome(trip.biome);
        setSelectedTripId(trip.id);
        growSound.playPop();

        const rawPhoto = trip.photos?.[0]?.url || null;
        setGrowthBanner({
          photoUrl: rawPhoto ? withBasePath(rawPhoto) : null,
          title: trip.title,
          date: trip.date,
          location: trip.location,
        });

        if (!hasUpgrade) {
          const gentleTid = window.setTimeout(() => {
            if (upgradedBiomes.length > 0) setFlashingBiomes(upgradedBiomes);
            growSound.playLevelUp();
          }, 680);
          timersRef.current.push(gentleTid);
        }
      }, stepStartMs);
      timersRef.current.push(buildTid);

      if (hasUpgrade) {
        const upgradeTid = window.setTimeout(() => {
          setUpgradeBurst((prev) => ({ seq: (prev?.seq ?? 0) + 1, targets }));
          setFlashingBiomes(upgradedBiomes);
          setLevelFlash(true);
          const clr = window.setTimeout(() => {
            setLevelFlash(false);
            setFlashingBiomes([]);
          }, 1500);
          timersRef.current.push(clr);
          if (isMajor) {
            growSound.playMaxFanfare();
          } else {
            growSound.playLevelUp();
          }
        }, stepStartMs + 1150);
        timersRef.current.push(upgradeTid);
      }
    });

    const finalIds = [...baseIds, ...remainingTrips.map((t) => t.id)];
    const finalState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, finalIds);

    const endTid = window.setTimeout(() => {
      setGrowthBanner(null);
      setLevelFlash(false);
      setFlashingBiomes([]);
      setSelectedBiome(null);
      setSelectedTripId(null);
      setPlaybackTripIds(finalIds);
      setIntroStage("done");
      setUpgradeBurst((prev) => ({ seq: (prev?.seq ?? 0) + 1, targets: [] }));
      setJustUnlocked(true);
      const hlTid = window.setTimeout(() => setJustUnlocked(false), 6500);
      timersRef.current.push(hlTid);
      growSound.playMaxFanfare();
      setCompletionCard({
        totalLevel: finalState.totalLevel,
        maxLevel: finalState.maxLevel,
        starRating: finalState.diversity.starRating,
        personalityIcon: finalState.diversity.personalityIcon,
        personalityTitle: finalState.diversity.personalityTitle,
      });
    }, cursorMs + 350);
    timersRef.current.push(endTid);
  };

  // Start / Restart Interactive GROW Visa-Stamp Planting Game (resets island cleanly to LV.0 empty island!)
  const handleManualReset = () => {
    clearTimers();
    setCompletionCard(null);
    setActiveCombo(null);
    setActiveEnding(null);
    setTrainTierOverride(null);
    setPhotoOpen(false);
    setDnaOpen(false);
    setPlaybackOrder(null);
    setSelectedBiome(null);
    setSelectedTripId(null);

    if (introStage === "planting") {
      // Clicking ↺ while already in planting mode either clears partial stamps back to 0, or if already 0 restores full island!
      if (playbackTripIds && playbackTripIds.length > 0) {
        setPlaybackTripIds([]);
        growSound.playPop();
        showWhisper(`🌱 已重置为空岛，换个签证种植顺序试试冲刺满级 MAX 吧！`, 3400);
      } else {
        setPlaybackTripIds(null);
        setIntroStage("done");
        growSound.playMaxFanfare();
        showWhisper(`🏝️ 已直接展开「${island.year} 岛」完整形态！`, 3200);
      }
      return;
    }

    growSound.playPop();
    setPlaybackTripIds([]);
    setIntroStage("planting");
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
    if (introStage !== "done") return;
    setCompletionCard(null);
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
    if (introStage !== "done") return;
    setCompletionCard(null);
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
          upgradeBurst={upgradeBurst}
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
                  levelFlash ? "bg-[#ffe44d] scale-105" : "bg-[#fffef7]"
                }`}
              >
                <span>{island.diversity.eraIcon}</span>
                <span className="hidden sm:inline">{island.diversity.eraTitle}</span>
                <span className="text-[#c5b6a0]">·</span>
                <span className="font-mono font-extrabold text-[#d9531e]">
                  LV.{island.totalLevel}/{island.maxLevel}
                </span>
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

            {/* Utility Capsule (During planting: clean audio + auto-finish/reset helpers; After completion: full 🎬/✨/▶/↺/🧭/📷 tools!) */}
            <div className="flex items-center gap-0.5 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-0.5 sm:p-1 shadow-[0_3px_0_#2b1f16] text-[#2b1f16] shrink-0">
              {introStage === "done" ? (
                <>
                  <button
                    onClick={() => {
                      setCompletionCard(null);
                      handleToggleStoryTour();
                    }}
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
                    onClick={handleCycleEnding}
                    className={`p-1.5 rounded-xl text-xs leading-none transition ${
                      activeEnding
                        ? "bg-[#a78bfa] text-[#2b1f16] border border-[#2b1f16]"
                        : "text-[#6d28d9] hover:bg-[#f3e8ff]"
                    }`}
                    title="切换/关闭年度隐藏彩蛋结局（UFO / 火箭 / 云鲸 / 热气球）"
                  >
                    {activeEnding ? (
                      SECRET_ENDING_META[activeEnding].icon
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    onClick={() => handleAutoPlay(false)}
                    className="p-1.5 rounded-xl text-[#d97706] hover:bg-[#fff5cc] transition"
                    title="自动演示成长动画"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    onClick={handleManualReset}
                    className="p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
                    title="清空重玩（重新选择签证印章种岛！）"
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
              ) : introStage === "planting" ? (
                <>
                  <button
                    onClick={() => handleAutoPlay(true)}
                    className="p-1.5 rounded-xl text-[#d97706] hover:bg-[#fff5cc] transition"
                    title="自动种完剩余签证印章"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  {(playbackTripIds?.length ?? 0) > 0 && (
                    <button
                      onClick={handleManualReset}
                      className="p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
                      title="重置为空岛重新选择顺序"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              ) : null}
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

        {/* Top-Center Minimalist Growth Photo Card OR Completion Level Card OR Story Tour Pill OR Whisper */}
        {!dnaOpen && (
          growthBanner ? (
            <div className="self-center pointer-events-none animate-in fade-in slide-in-from-top-1 duration-200">
              <div className="w-52 sm:w-64 rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] p-1.5 shadow-[0_4px_0_#2b1f16] overflow-hidden">
                {growthBanner.photoUrl && (
                  <img
                    src={growthBanner.photoUrl}
                    alt={growthBanner.title}
                    className="w-full h-24 sm:h-28 object-cover rounded-xl block"
                  />
                )}
                <div className="px-1.5 pt-1 pb-0.5 text-center">
                  <div className="text-[11px] sm:text-xs font-extrabold text-[#2b1f16] leading-snug line-clamp-2">
                    {growthBanner.title}
                  </div>
                  <div className="mt-0.5 text-[10px] font-semibold text-[#6d5947] leading-snug line-clamp-2">
                    {growthBanner.date} · {growthBanner.location}
                  </div>
                </div>
              </div>
            </div>
          ) : completionCard && !photoOpen ? (
            <div className="self-center pointer-events-auto animate-in fade-in zoom-in-95 duration-200 max-w-[calc(100vw-1.5rem)]">
              <div className="rounded-3xl bg-[#fffef7] border-2 border-[#2b1f16] px-4 py-3 shadow-[0_5px_0_#2b1f16] text-center space-y-2 max-w-sm">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#ffe44d] border border-[#2b1f16] text-xs font-mono font-black text-[#2b1f16]">
                  <span>
                    🏆 种岛完成 · LV.{completionCard.totalLevel}/{completionCard.maxLevel}
                  </span>
                  {completionCard.totalLevel >= completionCard.maxLevel && (
                    <span className="px-1.5 rounded-full bg-[#9be632] border border-[#2b1f16] text-[10px]">
                      MAX!
                    </span>
                  )}
                </div>
                <div className="text-sm font-extrabold text-[#2b1f16]">
                  {completionCard.personalityIcon} {completionCard.personalityTitle}
                  <span className="ml-1.5 text-amber-500">
                    {"★".repeat(completionCard.starRating)}
                  </span>
                </div>
                {completionCard.totalLevel < completionCard.maxLevel ? (
                  <div className="text-[11px] text-[#6d5947] leading-snug">
                    💡 秘诀：把单站秘境早一点种上岛，后续印章会持续滋养它们升满 LV.{completionCard.maxLevel} MAX！
                  </div>
                ) : (
                  <div className="text-[11px] text-[#2d5a08] font-bold leading-snug">
                    ✨ 恭喜达成全岛满级大满贯！点击任意 3D 地标即可欣赏旅行原图~
                  </div>
                )}
                <div className="flex items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setCompletionCard(null)}
                    className="px-3 py-1.5 rounded-xl bg-[#9be632] hover:bg-[#8cd61e] border-2 border-[#2b1f16] shadow-[0_2px_0_#2b1f16] text-xs font-extrabold text-[#2b1f16] transition"
                  >
                    🏝️ 自由探索小岛
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompletionCard(null);
                      handleToggleStoryTour();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#ffe44d] hover:bg-[#ffd61a] border-2 border-[#2b1f16] shadow-[0_2px_0_#2b1f16] text-xs font-extrabold text-[#2b1f16] transition"
                  >
                    🎬 故事导览
                  </button>
                  {completionCard.totalLevel < completionCard.maxLevel && (
                    <button
                      type="button"
                      onClick={handleManualReset}
                      className="px-2.5 py-1.5 rounded-xl bg-[#f4eedd] hover:bg-[#ebe1c9] border-2 border-[#2b1f16] text-xs font-bold text-[#2b1f16] transition"
                    >
                      ↺ 重玩
                    </button>
                  )}
                </div>
              </div>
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

      {/* 4. Responsive Crisp Photo Card (Desktop: top-right floating | Mobile: clean bottom-3 drawer since cluttered bottom biome dock is gone!) */}
      {photoOpen && selectedBiome && (
        <div className="fixed inset-x-2.5 bottom-3 sm:bottom-4 md:inset-x-auto md:bottom-auto md:right-4 md:top-16 z-30 pointer-events-auto animate-in fade-in duration-150">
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

      {/* 5. Authentic EYEZMAZE GROW Island Interactive Visa-Stamp Deck + Live Upgrade Level Status Bar
             (Active ONLY during gameplay; once planted -> 100% clutter-free Completed Island with ZERO bottom biome dock!) */}
      {introStage === "planting" && fullYearTrips.length > 0 && (() => {
        const plantedSet = new Set(playbackTripIds ?? []);
        const plantedCount = plantedSet.size;
        const mid = Math.ceil(fullYearTrips.length / 2);
        const leftStamps = fullYearTrips.slice(0, mid);
        const rightStamps = fullYearTrips.slice(mid);
        const mobileSortedStamps = [
          ...fullYearTrips.filter((t) => !plantedSet.has(t.id)),
          ...fullYearTrips.filter((t) => plantedSet.has(t.id)),
        ];

        const renderVisaStampCard = (tr: FootprintTrip, compact = false) => {
          const isPlanted = plantedSet.has(tr.id);
          const bm = getBiomeDisplayMeta(tr.biome, island.archetype);
          const thumb = tr.photos?.[0]?.url ? withBasePath(tr.photos[0].url) : null;
          const shortTitle = tr.title.includes("·")
            ? tr.title.split("·").pop()!.trim()
            : tr.title;
          return (
            <button
              key={tr.id}
              type="button"
              disabled={isPlanted}
              onClick={() => handlePlantVisaStamp(tr)}
              className={`group relative flex items-center gap-2 text-left rounded-2xl border-2 p-1.5 transition ${
                compact ? "w-[172px] shrink-0" : "w-full"
              } ${
                isPlanted
                  ? "bg-[#efe8d8]/80 border-[#9c8c78] opacity-60 cursor-default"
                  : "bg-[#fffef7] hover:bg-[#fff9dc] border-[#2b1f16] shadow-[0_3px_0_#2b1f16] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none cursor-pointer"
              }`}
              title={isPlanted ? `已种下：${tr.title}` : `点击盖章种上小岛：${tr.title} (${tr.date})`}
            >
              {thumb ? (
                <img
                  src={thumb}
                  alt={tr.title}
                  className={`${
                    compact ? "w-9 h-9" : "w-10 h-10"
                  } rounded-xl object-cover border border-[#2b1f16]/30 shrink-0`}
                />
              ) : (
                <div
                  className={`${
                    compact ? "w-9 h-9" : "w-10 h-10"
                  } rounded-xl bg-[#f4eedd] border border-[#2b1f16]/25 flex items-center justify-center text-base shrink-0`}
                >
                  {bm.icon}
                </div>
              )}
              <div className="min-w-0 flex-1 pr-0.5">
                <div className="flex items-center justify-between gap-1 text-[9px] font-mono font-extrabold text-[#7c6651]">
                  <span>🛂 {tr.date}</span>
                  {isPlanted ? (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#9be632] border border-[#2b1f16] text-[9px] font-black text-[#2b1f16] leading-tight">
                      ✓
                    </span>
                  ) : (
                    <span>{bm.icon}</span>
                  )}
                </div>
                <div className="text-[11px] font-extrabold text-[#2b1f16] truncate mt-0.5">
                  {shortTitle}
                </div>
                <div className="text-[9px] font-bold text-[#8a6d4d] truncate">
                  {isPlanted ? "✓ 已盖章种入" : `促进${bm.short.slice(0, 2)}成长`}
                </div>
              </div>
            </button>
          );
        };

        return (
          <>
            {/* Desktop Left & Right Flanking GROW Visa-Stamp Columns (leaves 100% of center island wide open!) */}
            <div className="hidden lg:flex fixed left-4 top-20 z-20 flex-col gap-2 w-[196px] pointer-events-auto">
              <div className="px-2.5 py-1 rounded-xl bg-[#ffe44d] border-2 border-[#2b1f16] shadow-[0_2px_0_#2b1f16] text-[11px] font-extrabold text-[#2b1f16] flex items-center justify-between">
                <span>🛂 签证印章册</span>
                <span className="font-mono">
                  {plantedCount}/{fullYearTrips.length}
                </span>
              </div>
              {leftStamps.map((tr) => renderVisaStampCard(tr, false))}
            </div>

            <div className="hidden lg:flex fixed right-4 top-20 z-20 flex-col gap-2 w-[196px] pointer-events-auto">
              <div className="px-2.5 py-1 rounded-xl bg-[#fffef7] border-2 border-[#2b1f16] shadow-[0_2px_0_#2b1f16] text-[11px] font-extrabold text-[#574232] text-center">
                🌱 任选顺序点击种岛
              </div>
              {rightStamps.map((tr) => renderVisaStampCard(tr, false))}
            </div>

            {/* Mobile/Tablet Edge-to-Edge Swipeable Visa-Stamp Deck (bleeds cleanly to 100vw, scrollbar hidden!) */}
            <div className="flex lg:hidden fixed bottom-[54px] inset-x-0 z-20 flex-col gap-1 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto py-1 px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {mobileSortedStamps.map((tr) => renderVisaStampCard(tr, true))}
              </div>
            </div>
          </>
        );
      })()}

      {/* Live GROW Upgrade Level Status Bar (Visible ONLY while planting/playing; vanishes on completed island!) */}
      {introStage !== "done" && (
        <div className="fixed bottom-2.5 sm:bottom-3.5 inset-x-2.5 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-20 flex justify-center pointer-events-none">
          {(playbackTripIds?.length ?? 0) === 0 ? (
            <div className="pointer-events-none px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-2xl bg-[#fffef7]/95 border-2 border-[#2b1f16] shadow-[0_3px_0_#2b1f16] text-[11px] sm:text-xs font-extrabold text-[#2b1f16] text-center">
              🛂 点选「旅行签证印章」种下足迹，触发岛屿连锁升级！（0/{fullYearTrips.length}）
            </div>
          ) : (
            <div className="pointer-events-none flex items-center gap-1 sm:gap-1.5 bg-[#fffef7]/95 border-2 border-[#2b1f16] rounded-2xl px-2.5 py-1.5 shadow-[0_4px_0_#2b1f16] max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {BIOME_ORDER.filter((b) => island.biomes[b].level > 0).map((b) => {
                const lv = island.biomes[b].level;
                const bm = getBiomeDisplayMeta(b, island.archetype);
                const isFlashing = flashingBiomes.includes(b);
                return (
                  <div
                    key={b}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border transition-all duration-200 shrink-0 ${
                      isFlashing
                        ? "bg-[#ffe44d] border-[#2b1f16] scale-105 shadow-[0_2px_0_#2b1f16]"
                        : lv === 3
                        ? "bg-[#fff9dc] border-[#2b1f16]/50"
                        : "bg-[#f8f3e6] border-[#d8cbb4]"
                    }`}
                  >
                    <span className="text-xs leading-none">{bm.icon}</span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((pip) => (
                        <span
                          key={pip}
                          className={`w-1.5 h-2.5 rounded-[2px] border border-[#2b1f16]/60 ${
                            pip <= lv
                              ? lv === 3
                                ? "bg-[#f59e0b]"
                                : "bg-[#84cc16]"
                              : "bg-white/80"
                          }`}
                        />
                      ))}
                    </div>
                    <span
                      className={`text-[10px] font-mono font-black ${
                        lv === 3 ? "text-[#d9531e]" : "text-[#2b1f16]"
                      }`}
                    >
                      {lv === 3 ? "MAX" : `L${lv}`}
                    </span>
                  </div>
                );
              })}

              <div className="w-[1.5px] h-4 bg-[#dfd3bc] mx-0.5 shrink-0" />
              <span className="text-[11px] font-mono font-extrabold text-[#d9531e] px-1 shrink-0">
                {playbackTripIds?.length ?? 0}/{fullYearTrips.length}
              </span>
            </div>
          )}
        </div>
      )}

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
