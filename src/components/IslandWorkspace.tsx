"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ARCHETYPE_META,
  BIOMES,
  BIOME_ORDER,
  BiomeType,
  ComboId,
  FootprintTrip,
  getBiomeDisplayMeta,
  IslandArchetype,
  SECRET_ENDING_META,
  SecretEndingId,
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
  ChevronLeft,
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
  LayoutGrid,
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
  const [galleryMode, setGalleryMode] = useState(false);
  const [galleryPhotoIndexByTrip, setGalleryPhotoIndexByTrip] = useState<Record<string, number>>({});
  const [galleryLightboxIdx, setGalleryLightboxIdx] = useState<number | null>(null);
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

  // Flattened chronological gallery photo list for Lightbox prev/next navigation in Gallery Mode
  const flatGalleryPhotos = useMemo(
    () =>
      fullYearTrips.flatMap((tr) =>
        (tr.photos || []).map((ph, pIdx) => ({
          trip: tr,
          photo: ph,
          photoIdx: pIdx,
          photoCount: tr.photos.length,
        }))
      ),
    [fullYearTrips]
  );

  // Keyboard shortcuts: ArrowLeft/Right in gallery lightbox, Space replay, R smooth camera reset, Esc close panels
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        if (galleryLightboxIdx !== null) {
          setGalleryLightboxIdx(null);
          return;
        }
        if (galleryMode) {
          setGalleryMode(false);
          return;
        }
        setPhotoOpen(false);
        setDnaOpen(false);
        setImporterOpen(false);
        setPostcardUrl(null);
        setCompletionCard(null);
        return;
      }
      if (galleryLightboxIdx !== null && flatGalleryPhotos.length > 0) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          setGalleryLightboxIdx(
            (galleryLightboxIdx - 1 + flatGalleryPhotos.length) % flatGalleryPhotos.length
          );
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          setGalleryLightboxIdx((galleryLightboxIdx + 1) % flatGalleryPhotos.length);
          return;
        }
      }
      if (importerOpen || postcardUrl || galleryMode) return;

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
    setGalleryLightboxIdx(null);
    setSelectedBiome(null);
    setSelectedTripId(null);
    setSelectedYear(year);
    growSound.playLevelUp();

    const nextIsland = computeAnnualIslandState(trips, year);
    const archName = ARCHETYPE_META[nextIsland.archetype].name;
    setCompletionCard(null);
    if (introStage !== "done" && nextIsland.tripsOnIsland.length > 0) {
      setGalleryMode(false);
      setIntroStage("planting");
      setPlaybackTripIds([]);
      showWhisper(`🏝️ 已切换至「${year} 岛 · ${archName}」，点选旅行签证印章开始种岛吧！`, 3800);
    } else {
      setIntroStage("done");
      setPlaybackTripIds(null);
      if (!galleryMode) {
        showWhisper(`🏝️ 已切换至「${year} 岛 · ${archName}」，点击任意 3D 模型即可查看旅行原图`);
      }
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
    setGalleryMode(false);
    setGalleryLightboxIdx(null);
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
    setGalleryMode(false);
    setGalleryLightboxIdx(null);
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

      {/* 2 & 3. Unified Responsive EYEZMAZE Top HUD (Hidden while in Translucent Minimalist Gallery Mode!) */}
      {!galleryMode && (
      <div className="fixed top-2.5 inset-x-2.5 sm:top-4 sm:inset-x-4 z-20 flex flex-col gap-1.5 sm:gap-2 pointer-events-none">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-1.5 md:gap-2">
          {/* Left Capsule Group: Year Switcher + Simple Level & Stamps Pill */}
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

            {/* Simple Clickable Island Level & Stamps Pill */}
            {introStage === "done" ? (
              <button
                onClick={() => {
                  setDnaOpen((v) => !v);
                  growSound.playPop();
                }}
                className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-2xl border-2 border-[#2b1f16] text-[11px] sm:text-xs font-bold shadow-[0_3px_0_#2b1f16] active:translate-y-[2px] active:shadow-none transition shrink-0 ${
                  dnaOpen
                    ? "bg-[#ffe44d] text-[#2b1f16]"
                    : "bg-[#fffef7] hover:bg-[#fff9dc] text-[#2b1f16]"
                }`}
                title="查看小岛等级与旅行印章"
              >
                <span className="font-mono font-extrabold text-[#d9531e]">
                  LV.{island.totalLevel}/{island.maxLevel}
                </span>
                {island.totalLevel >= island.maxLevel && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#9be632] border border-[#2b1f16] text-[9px] font-mono font-black text-[#2b1f16] leading-tight">
                    MAX
                  </span>
                )}
                <span className="text-[#c5b6a0]">·</span>
                <span className="inline-flex items-center gap-0.5 text-[#574232]">
                  <span>🛂</span>
                  <span className="font-mono font-extrabold">{fullYearTrips.length}</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${dnaOpen ? "rotate-180" : ""}`} />
              </button>
            ) : (
              <div
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-2xl border-2 border-[#2b1f16] text-[11px] sm:text-xs font-bold text-[#2b1f16] shadow-[0_3px_0_#2b1f16] shrink-0 transition-transform duration-200 ${
                  levelFlash ? "bg-[#ffe44d] scale-105" : "bg-[#fffef7]"
                }`}
              >
                <span className="font-mono font-extrabold text-[#d9531e]">
                  LV.{island.totalLevel}/{island.maxLevel}
                </span>
              </div>
            )}
          </div>

          {/* Right Capsule Group: Gallery Mode Toggle (in exploration) + Sky Switcher + Utility Controls + Local Studio Import */}
          <div className="flex items-center justify-between md:justify-end gap-1 sm:gap-2 pointer-events-auto">
            {/* Dedicated Minimalist Gallery Mode Toggle Button in Exploration Page */}
            {introStage === "done" && (
              <button
                type="button"
                onClick={() => {
                  stopStoryTour();
                  setCompletionCard(null);
                  setDnaOpen(false);
                  setPhotoOpen(false);
                  setGalleryMode(true);
                  growSound.playPop();
                }}
                className="inline-flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-1.5 rounded-2xl bg-[#fffef7] hover:bg-[#fff9dc] text-[#2b1f16] border-2 border-[#2b1f16] text-[11px] sm:text-xs font-extrabold shadow-[0_3px_0_#2b1f16] active:translate-y-[2px] active:shadow-none transition shrink-0"
                title="切换为淡淡半透明的简洁画廊模式"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#574232]" />
                <span>画廊</span>
              </button>
            )}

            {/* Sky Switcher */}
            <div className="flex items-center gap-0.5 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-0.5 sm:p-1 shadow-[0_3px_0_#2b1f16] shrink-0">
              <button
                onClick={() => setSkyOverride("day")}
                className={`p-1 sm:p-1.5 rounded-xl transition ${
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
                className={`p-1 sm:p-1.5 rounded-xl transition ${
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
                className={`p-1 sm:p-1.5 rounded-xl transition ${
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
                    className={`p-1 sm:p-1.5 rounded-xl transition ${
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
                    className={`p-1 sm:p-1.5 rounded-xl text-xs leading-none transition ${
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
                    className="p-1 sm:p-1.5 rounded-xl text-[#d97706] hover:bg-[#fff5cc] transition"
                    title="自动演示成长动画"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    onClick={handleManualReset}
                    className="p-1 sm:p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
                    title="清空重玩（重新选择签证印章种岛！）"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setResetCamTrigger((n) => n + 1)}
                    className="p-1 sm:p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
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
                    className="p-1 sm:p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
                    title="拍一张年度成长岛明信片 PNG"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : introStage === "planting" ? (
                <>
                  <button
                    onClick={() => handleAutoPlay(true)}
                    className="p-1 sm:p-1.5 rounded-xl text-[#d97706] hover:bg-[#fff5cc] transition"
                    title="自动种完剩余签证印章"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  {(playbackTripIds?.length ?? 0) > 0 && (
                    <button
                      onClick={handleManualReset}
                      className="p-1 sm:p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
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
                className={`p-1 sm:p-1.5 rounded-xl transition ${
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
                className={`p-1 sm:p-1.5 rounded-xl transition ${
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

        {/* Clean & Simple Island Level + Travel Stamps Panel (Replaced complex 3-tab DNA / Recipes / Terrain Codex!) */}
        {dnaOpen && (
          <div className="pointer-events-auto w-full sm:w-[348px] max-h-[calc(100dvh-9.5rem)] md:max-h-[calc(100vh-5.5rem)] overflow-y-auto rounded-3xl bg-[#fffef7] border-2 border-[#2b1f16] text-[#2b1f16] shadow-[0_6px_0_#2b1f16] p-3.5 space-y-3 animate-in fade-in slide-in-from-top-2 duration-150">
            {/* 1. Simple Level Summary Header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-extrabold text-[#2b1f16]">
                  🏝️ {island.year} 岛等级
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#ffe44d] border border-[#2b1f16] text-[11px] font-mono font-black text-[#2b1f16]">
                  LV.{island.totalLevel}/{island.maxLevel}
                </span>
                {island.totalLevel >= island.maxLevel && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#9be632] border border-[#2b1f16] text-[10px] font-mono font-black text-[#2b1f16]">
                    MAX
                  </span>
                )}
              </div>
              <button
                onClick={() => setDnaOpen(false)}
                className="p-1 rounded-xl hover:bg-[#f2ebd9] text-[#574232] transition"
                title="关闭面板"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Compact 6-Zone Level Overview */}
            <div className="grid grid-cols-3 gap-1.5 bg-[#f8f3e6] rounded-2xl p-2 border border-[#dfd3bc]">
              {BIOME_ORDER.map((b) => {
                const lv = island.biomes[b].level;
                const bm = getBiomeDisplayMeta(b, island.archetype);
                return (
                  <div
                    key={b}
                    className={`flex items-center justify-between px-2 py-1 rounded-xl border text-[10px] font-bold ${
                      lv === 3
                        ? "bg-[#fff9dc] border-[#2b1f16]/45 text-[#2b1f16]"
                        : lv > 0
                        ? "bg-white border-[#d8cbb4] text-[#2b1f16]"
                        : "bg-white/60 border-dashed border-[#d8cbb4] text-[#9c8c78]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 truncate">
                      <span>{bm.icon}</span>
                      <span className="truncate">{bm.short.slice(0, 2)}</span>
                    </span>
                    <span
                      className={`font-mono font-black ml-1 ${
                        lv === 3 ? "text-[#d9531e]" : lv > 0 ? "text-[#2d5a08]" : "text-[#9c8c78]"
                      }`}
                    >
                      {lv === 3 ? "MAX" : `L${lv}`}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* 2. Simple Travel Stamps List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-xs font-extrabold text-[#2b1f16]">
                  🛂 旅行印章 ({fullYearTrips.length})
                </span>
                <span className="text-[10px] text-[#7c6a58]">点击定位 3D 地标</span>
              </div>

              {fullYearTrips.length === 0 ? (
                <div className="py-5 text-center text-xs text-[#7c6a58]">
                  还没有旅行印章
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-[290px] overflow-y-auto pr-0.5 py-0.5">
                  {fullYearTrips.map((tr) => {
                    const bm = getBiomeDisplayMeta(tr.biome, island.archetype);
                    const isSelected = selectedTripId === tr.id && photoOpen;
                    const shortTitle = tr.title.includes("·")
                      ? tr.title.split("·").pop()!.trim()
                      : tr.title;
                    return (
                      <div key={tr.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            stopStoryTour();
                            setSelectedBiome(tr.biome);
                            setSelectedTripId(tr.id);
                            setPhotoOpen(true);
                            setDnaOpen(false);
                            growSound.playShutter();
                          }}
                          className={`w-full text-left rounded-2xl border-2 border-dashed p-2 transition hover:bg-[#fff9dc] ${
                            isSelected
                              ? "bg-[#fff9dc] border-[#2b1f16] shadow-[0_2px_0_#2b1f16]"
                              : "bg-[#faf6ec] border-[#cbbba0]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-bold text-[#7c6651]">
                            <span>{tr.date}</span>
                            <span>{bm.icon}</span>
                          </div>
                          <div className="text-xs font-extrabold text-[#2b1f16] truncate mt-0.5">
                            {shortTitle}
                          </div>
                          <div className="text-[10px] text-[#7c6a58] truncate mt-0.5">
                            {tr.location}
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
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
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
                      setGalleryMode(true);
                      growSound.playPop();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#fffef7] hover:bg-[#fff9dc] border-2 border-[#2b1f16] shadow-[0_2px_0_#2b1f16] text-xs font-extrabold text-[#2b1f16] transition"
                  >
                    🖼️ 简洁画廊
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
      )}

      {/* 3b. Light, Translucent, Minimalist Gallery Mode (淡淡的半透明简洁画廊模式) */}
      {galleryMode && introStage === "done" && (
        <div className="fixed inset-0 z-30 flex flex-col bg-white/20 backdrop-blur-[4px] animate-in fade-in duration-200 pointer-events-auto">
          {/* Minimalist Translucent Header */}
          <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 pt-3.5 sm:pt-5 pb-2.5 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/65 backdrop-blur-md border border-white/80 shadow-[0_4px_18px_rgba(15,23,42,0.06)]">
                <span className="text-xs sm:text-sm font-medium tracking-wide text-slate-800">
                  {island.year} · 足迹画廊
                </span>
                <span className="text-slate-400 text-xs">·</span>
                <span className="text-[11px] font-mono text-slate-600">
                  {fullYearTrips.length} 站
                </span>
              </div>
              {island.availableYears.length > 1 && (
                <div className="hidden sm:flex items-center gap-1 px-1.5 py-1 rounded-full bg-white/55 backdrop-blur-md border border-white/75">
                  {island.availableYears.map((ys) => (
                    <button
                      key={ys.year}
                      type="button"
                      onClick={() => handleSelectYear(ys.year)}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono transition ${
                        ys.year === island.year
                          ? "bg-slate-900/80 text-white font-medium"
                          : "text-slate-700 hover:bg-white/60"
                      }`}
                    >
                      {ys.year}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setGalleryLightboxIdx(null);
                setGalleryMode(false);
                growSound.playPop();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/70 hover:bg-white/90 backdrop-blur-md border border-white/85 text-xs font-medium text-slate-800 shadow-[0_4px_18px_rgba(15,23,42,0.08)] transition shrink-0"
              title="返回 3D 小岛探索 (Esc)"
            >
              <span>🏝️</span>
              <span>返回小岛</span>
            </button>
          </div>

          {/* Minimalist Translucent Photo Cards Grid */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-8 pt-1.5">
            <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
              {fullYearTrips.map((tr) => {
                const pCount = tr.photos?.length || 0;
                const activePIdx = Math.min(
                  galleryPhotoIndexByTrip[tr.id] ?? 0,
                  Math.max(0, pCount - 1)
                );
                const ph = tr.photos?.[activePIdx];
                const flatIdx = flatGalleryPhotos.findIndex(
                  (item) => item.trip.id === tr.id && item.photoIdx === activePIdx
                );
                return (
                  <div
                    key={tr.id}
                    className="group rounded-2xl bg-white/60 hover:bg-white/75 backdrop-blur-md border border-white/80 shadow-[0_8px_28px_rgba(15,23,42,0.07)] p-2.5 flex flex-col gap-2 transition duration-200"
                  >
                    {ph && (
                      <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-900/10">
                        <img
                          src={withBasePath(ph.url)}
                          alt={tr.title}
                          decoding="async"
                          className="w-full h-full object-cover cursor-zoom-in transition duration-300 group-hover:scale-[1.015]"
                          onClick={() => {
                            if (flatIdx >= 0) setGalleryLightboxIdx(flatIdx);
                          }}
                        />

                        {/* Subtle @啃泥 Watermark */}
                        <div
                          className="pointer-events-none select-none absolute bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2 py-[1.5px] rounded-full bg-black/35 border border-white/20 text-white/90"
                          style={{
                            fontFamily:
                              '"PingFang SC", "SF Pro Display", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif',
                          }}
                        >
                          <span className="w-1.5 h-[0.75px] bg-white/50 rounded-full" />
                          <span className="inline-flex items-baseline text-[10px] font-normal tracking-[0.18em] pl-[0.18em] whitespace-nowrap">
                            <span className="text-[9px] font-light opacity-85 tracking-normal mr-[1px]">@</span>
                            <span>啃泥</span>
                          </span>
                          <span className="w-1.5 h-[0.75px] bg-white/50 rounded-full" />
                        </div>

                        {pCount > 1 && (
                          <div className="absolute bottom-2 right-2 flex items-center gap-0.5 bg-black/40 backdrop-blur-xs px-1.5 py-0.5 rounded-full border border-white/20">
                            {tr.photos.map((pItem, idx) => (
                              <button
                                key={pItem.id}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setGalleryPhotoIndexByTrip((prev) => ({
                                    ...prev,
                                    [tr.id]: idx,
                                  }));
                                }}
                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono transition ${
                                  idx === activePIdx
                                    ? "bg-white/30 text-white font-medium"
                                    : "text-white/70 hover:text-white"
                                }`}
                              >
                                0{idx + 1}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="px-1 pb-0.5 flex flex-col gap-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-[13px] font-medium text-slate-800 truncate">
                          {tr.title}
                        </h3>
                        <span className="text-[11px] font-mono text-slate-500 shrink-0">
                          {tr.date}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600/90">
                        <span className="truncate">{tr.location}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setGalleryLightboxIdx(null);
                            setGalleryMode(false);
                            setSelectedBiome(tr.biome);
                            setSelectedTripId(tr.id);
                            setPhotoOpen(true);
                            growSound.playShutter();
                          }}
                          className="text-slate-600 hover:text-slate-900 font-medium shrink-0 transition"
                          title="飞往小岛对应 3D 地标"
                        >
                          3D 定位 ↗
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Minimalist Translucent Fullscreen Lightbox */}
          {galleryLightboxIdx !== null && flatGalleryPhotos[galleryLightboxIdx] && (() => {
            const cur = flatGalleryPhotos[galleryLightboxIdx];
            return (
              <div
                className="fixed inset-0 z-50 bg-slate-950/68 backdrop-blur-md flex flex-col items-center justify-center p-4"
                onClick={() => setGalleryLightboxIdx(null)}
              >
                <button
                  type="button"
                  onClick={() => setGalleryLightboxIdx(null)}
                  className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
                  title="关闭大图 (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>

                {flatGalleryPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGalleryLightboxIdx(
                          (galleryLightboxIdx - 1 + flatGalleryPhotos.length) %
                            flatGalleryPhotos.length
                        );
                      }}
                      className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
                      title="上一张"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGalleryLightboxIdx(
                          (galleryLightboxIdx + 1) % flatGalleryPhotos.length
                        );
                      }}
                      className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
                      title="下一张"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                <div
                  className="relative inline-flex flex-col items-center max-w-full max-h-[86vh]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="relative inline-flex items-center justify-center max-w-full max-h-[78vh]">
                    <img
                      src={withBasePath(cur.photo.url)}
                      alt={cur.trip.title}
                      className="max-w-full max-h-[78vh] object-contain rounded-xl shadow-2xl"
                    />
                    <div
                      className="pointer-events-none select-none absolute bottom-3.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-black/42 border border-white/25 text-white/95"
                      style={{
                        fontFamily:
                          '"PingFang SC", "SF Pro Display", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif',
                      }}
                    >
                      <span className="w-2.5 h-[1px] bg-white/60 rounded-full" />
                      <span className="inline-flex items-baseline text-xs font-normal tracking-[0.22em] pl-[0.22em] whitespace-nowrap">
                        <span className="text-[11px] font-light opacity-85 tracking-normal mr-[2px]">@</span>
                        <span>啃泥</span>
                      </span>
                      <span className="w-2.5 h-[1px] bg-white/60 rounded-full" />
                    </div>
                  </div>
                  <div className="mt-3 px-4 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white/90 text-xs flex items-center gap-2 max-w-[90vw]">
                    <span className="font-medium truncate">{cur.trip.title}</span>
                    <span className="opacity-50">·</span>
                    <span className="opacity-80 truncate">{cur.trip.location}</span>
                    <span className="opacity-50">·</span>
                    <span className="font-mono opacity-80 shrink-0">{cur.trip.date}</span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 4. Responsive Crisp Photo Card (Desktop: top-right floating | Mobile: clean bottom-3 drawer since cluttered bottom biome dock is gone!) */}
      {!galleryMode && photoOpen && selectedBiome && (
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
