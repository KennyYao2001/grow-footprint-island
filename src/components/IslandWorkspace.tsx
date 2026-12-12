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
import { computeAnnualIslandState, extractYear } from "@/lib/islandEngine";
import { growSound } from "@/lib/soundFx";
import GrowIsland3D, { SkyMode } from "./GrowIsland3D";
import TripPhotoPanel from "./TripPhotoPanel";
import PostcardModal from "./PostcardModal";
import { IS_PUBLIC_MODE } from "@/lib/appMode";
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
  const [playbackTripIds, setPlaybackTripIds] = useState<string[] | null>(null);

  // Clean by default: photo card closed, combo theater off, secret ending off!
  const [selectedBiome, setSelectedBiome] = useState<BiomeType | null>(null);
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [activeCombo, setActiveCombo] = useState<ComboId | null>(null);
  const [activeEnding, setActiveEnding] = useState<SecretEndingId | null>(null);

  const [skyOverride, setSkyOverride] = useState<SkyMode>("day");
  const [archetypeOverride, setArchetypeOverride] = useState<IslandArchetype | null>(null);
  const [dnaOpen, setDnaOpen] = useState(false);
  const [dnaTab, setDnaTab] = useState<"dna" | "passport">("dna");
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
    const timer = window.setInterval(pollAntigravitySync, 2600);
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
        const idx = Number(e.key) - 1;
        const b = BIOME_ORDER[idx];
        if (b) handleDockBiomeClick(b);
      } else if (e.key === "r" || e.key === "R") {
        setResetCamTrigger((n) => n + 1);
        showWhisper("🧭 正在平滑复位 3D 视角", 2200);
      } else if (e.code === "Space") {
        e.preventDefault();
        handleAutoPlay();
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
    if (next) growSound.playPop();
  };

  const toggleBgm = () => {
    const nowPlaying = growSound.toggleBgm();
    setBgmOn(nowPlaying);
    setBgmActive(nowPlaying);
    if (nowPlaying) {
      if (!soundOn) setSoundOn(true);
      showWhisper("🎵 已开启 GROW 岛原味背景音乐（会随岛屿等级动态丰富编曲！）", 3600);
    } else {
      showWhisper("🔇 已暂停背景音乐", 2200);
    }
  };

  // Sync island level into dynamic GROW Island BGM arrangement
  useEffect(() => {
    growSound.setBgmLevel(island.totalLevel);
  }, [island.totalLevel]);

  // Smoothly auto-start GROW BGM on first user gesture (satisfies browser autoplay policy)
  // and politely pause when switching away from this browser tab.
  useEffect(() => {
    const handleFirstGesture = (e: Event) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("[data-audio-control='true']")) return;
      if (bgmOn && soundOn && !growSound.isBgmRunning()) {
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
  }, [bgmOn, soundOn]);

  useEffect(() => {
    return () => {
      growSound.stopBgm();
    };
  }, []);

  const handleSelectYear = (year: string) => {
    clearTimers();
    setPlaybackOrder(null);
    setPlaybackTripIds(null);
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
    showWhisper(`🏝️ 已切换至「${year} 岛 · ${archName}」，点击任意 3D 模型即可查看旅行原图`);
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

  // Chronological Per-Model Build Playback: Hero Onky builds each 3D model 1-by-1 in travel-date order!
  const handleAutoPlay = () => {
    clearTimers();
    setActiveCombo(null);
    setActiveEnding(null);
    setPhotoOpen(false);
    setPlaybackOrder(null);

    const fullIsland = computeAnnualIslandState(trips, island.year);
    const chronoTrips = fullIsland.tripsOnIsland;
    if (chronoTrips.length === 0) return;

    setPlaybackTripIds([]);
    setSelectedBiome(null);
    setSelectedTripId(null);
    showWhisper(`🎬 正按旅行时间线重播「${island.year} 岛」的 ${chronoTrips.length} 座 3D 足迹模型...`, 6000);

    chronoTrips.forEach((trip, stepIdx) => {
      const tid = window.setTimeout(() => {
        const nextIds = chronoTrips.slice(0, stepIdx + 1).map((t) => t.id);
        setPlaybackTripIds(nextIds);
        setSelectedBiome(trip.biome);
        setSelectedTripId(trip.id);

        growSound.playPop();
        const bm = getBiomeDisplayMeta(trip.biome, island.archetype);
        showWhisper(
          `📅 ${trip.date} · 第 ${stepIdx + 1}/${chronoTrips.length} 站：小人正在建造「${trip.title}」(${bm.icon} ${trip.location})`,
          3400
        );

        const levelTid = window.setTimeout(() => {
          const nextState = computeAnnualIslandState(trips, island.year, undefined, null, archetypeOverride, nextIds);
          if (nextState.biomes[trip.biome].level === 3) growSound.playMaxFanfare();
          else growSound.playLevelUp();
        }, 360);
        timersRef.current.push(levelTid);

        if (stepIdx === chronoTrips.length - 1) {
          const endTid = window.setTimeout(() => {
            setPlaybackTripIds(null);
            growSound.playMaxFanfare();
            showWhisper(`🎉 ${island.year} 岛全部 ${chronoTrips.length} 座时间线模型建造完成！点击任意模型查看原图`, 4500);
          }, 1250);
          timersRef.current.push(endTid);
        }
      }, 350 + stepIdx * 1550);
      timersRef.current.push(tid);
    });
  };

  const handleManualReset = () => {
    clearTimers();
    setActiveCombo(null);
    setActiveEnding(null);
    setPhotoOpen(false);
    growSound.playPop();
    setPlaybackOrder([]);
    setPlaybackTripIds(null);
    setSelectedBiome(null);
    setSelectedTripId(null);
    showWhisper(`✨ ${island.year} 岛已清空，点击「▶ 演示」可按时间线逐个重建模型~`, 4000);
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
    const hasTrips = island.biomes[biome].trips.length > 0;
    if (!hasTrips) {
      setSelectedBiome(biome);
      setPhotoOpen(true);
      return;
    }

    if (playbackOrder !== null && !playbackOrder.includes(biome)) {
      const nextOrder = [...playbackOrder, biome];
      setPlaybackOrder(nextOrder);
      setSelectedBiome(biome);
      setPhotoOpen(true);
      const nextState = computeAnnualIslandState(trips, island.year, nextOrder);
      growSound.playPop();
      showWhisper(BIOMES[biome].storyLines[0], 3200);

      nextOrder.slice(0, -1).forEach((prevB, idx) => {
        const lv = nextState.biomes[prevB].level;
        const tid = window.setTimeout(() => {
          if (lv === 3) growSound.playMaxFanfare();
          else growSound.playLevelUp();
        }, 260 + idx * 160);
        timersRef.current.push(tid);
      });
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
    <div className="relative w-screen h-screen overflow-hidden select-none bg-[#1e6ec4]">
      {/* 1. Full-Viewport 3D GROW Island Game Stage */}
      <div className="absolute inset-0">
        <GrowIsland3D
          island={island}
          selectedBiome={selectedBiome}
          selectedTripId={selectedTripId}
          cameraFocusTripId={photoOpen ? selectedTripId : null}
          activeCombo={activeCombo}
          activeEnding={activeEnding}
          skyOverride={skyOverride}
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

      {/* 2. Top-Left Classic EYEZMAZE Ink-Bordered Tactile Pills */}
      <div className="fixed top-4 left-4 z-20 flex flex-col items-start gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-1 shadow-[0_3px_0_#2b1f16]">
            <span className="pl-1.5 pr-0.5 text-sm" title="足迹成长岛">
              🏝️
            </span>
            {island.availableYears.map((ys) => {
              const isAct = ys.year === island.year;
              return (
                <button
                  key={ys.year}
                  onClick={() => handleSelectYear(ys.year)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition ${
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

          {/* Clickable Island DNA & 6-Terrain Switcher Pill */}
          <button
            onClick={() => {
              setDnaOpen((v) => !v);
              growSound.playPop();
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl border-2 border-[#2b1f16] text-xs font-bold shadow-[0_3px_0_#2b1f16] active:translate-y-[2px] active:shadow-none transition ${
              dnaOpen
                ? "bg-[#ffe44d] text-[#2b1f16]"
                : "bg-[#fffef7] hover:bg-[#fff9dc] text-[#2b1f16]"
            }`}
            title="查看岛屿多样性星级、风貌DNA & 切换 6 种 3D 地形"
          >
            <span className="text-amber-500 font-bold tracking-tight">
              {"★".repeat(island.diversity.starRating)}
            </span>
            <span className="hidden lg:inline">{archInfo.name}</span>
            <span className="text-[#c5b6a0]">·</span>
            <span className="font-mono font-extrabold text-[#d9531e]">
              LV.{island.totalLevel}/{island.maxLevel}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${dnaOpen ? "rotate-180" : ""}`} />
          </button>
        </div>

        {/* Classic EYEZMAZE Cream & Ink Island DNA + 8-World Switcher + Travel Passport Stamp Book */}
        {dnaOpen && (
          <div className="w-[344px] max-w-[calc(100vw-2rem)] rounded-3xl bg-[#fffef7] border-2 border-[#2b1f16] text-[#2b1f16] shadow-[0_6px_0_#2b1f16] p-4 space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-150">
            {/* Compact 2-Tab Header: Island DNA vs. Travel Passport Stamp Book */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 bg-[#f4eedd] p-1 rounded-2xl border border-[#dfd3bc]">
                <button
                  type="button"
                  onClick={() => {
                    setDnaTab("dna");
                    growSound.playPop();
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold transition ${
                    dnaTab === "dna"
                      ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                      : "text-[#6d5947] hover:text-[#2b1f16]"
                  }`}
                >
                  🏝️ 岛屿与世界
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDnaTab("passport");
                    growSound.playPop();
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold transition ${
                    dnaTab === "passport"
                      ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                      : "text-[#6d5947] hover:text-[#2b1f16]"
                  }`}
                >
                  🛂 护照印章 ({trips.length})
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

            {dnaTab === "passport" ? (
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
                        const trArch = computeAnnualIslandState(trips, trYear).archetype;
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
            {/* Era Rating & Diversity Score */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-base">{island.diversity.eraIcon}</span>
                  <span className="text-sm font-extrabold">{island.diversity.eraTitle}</span>
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]">
                    多样性 {island.diversity.diversityScore}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 mt-1 text-amber-500">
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
              </div>
            </div>

            {/* Development vs Scenery Balance */}
            <div className="space-y-2 bg-[#f8f3e6] rounded-2xl p-2.5 border border-[#dfd3bc]">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span>🏙️ 繁华建设（都市 · 古迹 · 美食）</span>
                  <span className="font-mono text-[#d9531e]">{island.diversity.developmentScore}%</span>
                </div>
                <div className="h-2 rounded-full bg-white border border-[#2b1f16]/30 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#ff9f1c] to-[#ef4444] transition-all duration-500"
                    style={{ width: `${island.diversity.developmentScore}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span>🌿 自然秘境（森林 · 海岸 · 雪岭）</span>
                  <span className="font-mono text-[#16a34a]">{island.diversity.sceneryScore}%</span>
                </div>
                <div className="h-2 rounded-full bg-white border border-[#2b1f16]/30 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#8cd61e] to-[#06b6d4] transition-all duration-500"
                    style={{ width: `${island.diversity.sceneryScore}%` }}
                  />
                </div>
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
      </div>

      {/* 3. Top-Right Classic EYEZMAZE Tactile Control Capsules */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-2 pointer-events-auto">
        {/* Sky Switcher */}
        <div className="flex items-center gap-0.5 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-1 shadow-[0_3px_0_#2b1f16]">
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

        {/* Utility Capsule */}
        <div className="flex items-center gap-0.5 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl p-1 shadow-[0_3px_0_#2b1f16] text-[#2b1f16]">
          <button
            onClick={handleToggleStoryTour}
            className={`p-1.5 rounded-xl transition ${
              storyTourIdx !== null
                ? "bg-[#9be632] text-[#2b1f16] border border-[#2b1f16]"
                : "text-[#0c68cf] hover:bg-[#e6f3ff]"
            }`}
            title={storyTourIdx !== null ? "结束旅行故事导览" : "旅行故事导览放映机（逐站自动推镜看原图）"}
          >
            <Clapperboard className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleAutoPlay}
            className="p-1.5 rounded-xl text-[#d97706] hover:bg-[#fff5cc] transition"
            title="演示当年成长动画"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
          </button>
          <button
            onClick={handleManualReset}
            className="p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
            title="清空重玩"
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
          <button
            data-audio-control="true"
            onClick={toggleBgm}
            className={`p-1.5 rounded-xl transition ${
              bgmOn && soundOn
                ? bgmActive
                  ? "bg-[#ffe44d] text-[#2b1f16] border border-[#2b1f16]"
                  : "text-[#d97706] hover:bg-[#fff5cc]"
                : "text-[#574232] hover:bg-[#f4eedd] opacity-55"
            }`}
            title={
              bgmOn && soundOn
                ? bgmActive
                  ? "暂停 GROW 岛背景音乐"
                  : "播放 GROW 岛背景音乐（点击岛屿任意处也会自动响起）"
                : "开启 GROW 岛背景音乐"
            }
          >
            <Music className="w-3.5 h-3.5" />
          </button>
          <button
            data-audio-control="true"
            onClick={toggleSound}
            className="p-1.5 rounded-xl text-[#574232] hover:bg-[#f4eedd] transition"
            title={soundOn ? "关闭全部声音" : "开启全部声音"}
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 opacity-55" />}
          </button>
        </div>

        {/* Import Photo Primary EYEZMAZE Button (Local Studio Edition only) */}
        {!IS_PUBLIC_MODE && (
          <button
            onClick={() => {
              setImporterBiome(undefined);
              setImporterOpen(true);
            }}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-2xl bg-[#9be632] hover:bg-[#8cd61e] text-[#2b1f16] border-2 border-[#2b1f16] text-xs font-extrabold shadow-[0_3px_0_#2b1f16] active:translate-y-[2px] active:shadow-none transition"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
            <span className="hidden sm:inline">导入照片</span>
          </button>
        )}
      </div>

      {/* 4. Responsive Frosted-Glass Photo Card (Desktop: top-right floating | Mobile: bottom-sheet drawer!) */}
      {photoOpen && selectedBiome && (
        <div className="fixed inset-x-3 bottom-[74px] md:inset-x-auto md:bottom-auto md:right-4 md:top-16 z-30 pointer-events-auto animate-in fade-in slide-in-from-bottom-4 md:slide-in-from-right-4 duration-200">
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

      {/* 4b. Top-Center Story Tour Control Pill OR Live Antigravity Co-Sculptor Pill OR Classic Whisper Pill */}
      {storyTourIdx !== null && island.tripsOnIsland[storyTourIdx] ? (
        <div className="fixed top-[62px] left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          <div className="flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] text-xs font-extrabold text-[#2b1f16] shadow-[0_3px_0_#2b1f16] whitespace-nowrap">
            <span className="inline-block w-2 h-2 rounded-full bg-[#22c55e] animate-pulse" />
            <span>
              🎬 故事导览 {storyTourIdx + 1}/{island.tripsOnIsland.length} ·{" "}
              {island.tripsOnIsland[storyTourIdx].title}
            </span>
            <button
              type="button"
              onClick={() => focusStoryTourStop(storyTourIdx + 1, island.tripsOnIsland)}
              className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-xl bg-[#ffe44d] hover:bg-[#ffd61a] border border-[#2b1f16] text-[11px] font-bold transition"
            >
              <span>{storyTourIdx + 1 >= island.tripsOnIsland.length ? "完成" : "下一站"}</span>
              <ChevronRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={stopStoryTour}
              className="p-0.5 rounded-lg hover:bg-[#f4eedd] text-[#574232]"
              title="结束导览"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : !IS_PUBLIC_MODE && liveDraft && !importerOpen ? (
        <div className="fixed top-[62px] left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          <div className="flex items-center gap-2 pl-3.5 pr-2 py-1.5 rounded-2xl bg-[#f5f0ff] border-2 border-[#2b1f16] text-xs font-extrabold text-[#2b1f16] shadow-[0_3px_0_#2b1f16]">
            <span className="inline-block w-2 h-2 rounded-full bg-violet-600 animate-pulse" />
            <button
              type="button"
              onClick={() => {
                setImporterBiome(liveDraft.blueprint.biome);
                setImporterOpen(true);
              }}
              className="hover:underline text-left"
            >
              ✨ Antigravity 刚更新 3D 雕塑「{liveDraft.blueprint.name}」v{liveDraft.version} · 点击 360° 预览 & 迭代 →
            </button>
            <button
              type="button"
              onClick={() => {
                fetch("/api/ai-asset/draft", { method: "DELETE" }).catch(() => {});
                setLiveDraft(null);
              }}
              className="p-0.5 rounded-lg hover:bg-violet-200 text-[#574232]"
              title="忽略本次草稿"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        storyText &&
        !photoOpen && (
          <div className="fixed top-[62px] left-1/2 -translate-x-1/2 z-20 pointer-events-none">
            <div className="px-4 py-1.5 rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] text-xs font-bold text-[#2b1f16] shadow-[0_3px_0_#2b1f16] max-w-md truncate">
              {storyText}
            </div>
          </div>
        )
      )}

      {/* 5. Bottom-Center Classic EYEZMAZE GROW Tactile Item Panel Dock */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-1 bg-[#fffef7] border-2 border-[#2b1f16] rounded-2xl px-2 py-1.5 shadow-[0_4px_0_#2b1f16] whitespace-nowrap">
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
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition shrink-0 active:translate-y-[1px] ${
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
                    className={`w-2 h-2 rounded-full border border-[#2b1f16] ${
                      lv === 3 ? "bg-[#ffe44d]" : "bg-[#8cd61e]"
                    }`}
                  />
                )}
              </button>
            );
          })}

          {/* On-Demand Combo Theater Stamps */}
          {island.combos.length > 0 && (
            <>
              <div className="w-[2px] h-5 bg-[#e3d7c1] mx-1 shrink-0" />
              {island.combos.map((cid) => {
                const cm = COMBO_META[cid];
                const isOn = activeCombo === cid;
                return (
                  <button
                    key={cid}
                    onClick={() => handleToggleCombo(cid)}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                      isOn
                        ? "bg-[#ff9f43] text-[#2b1f16] border border-[#2b1f16]"
                        : "text-[#574232] hover:bg-[#f4eedd]"
                    }`}
                    title={`点击触发/收起联动机关：${cm.name}`}
                  >
                    <span className="text-sm leading-none">{cm.icon}</span>
                    {isOn && <span className="hidden sm:inline">{cm.name}</span>}
                  </button>
                );
              })}
            </>
          )}

          {/* On-Demand Secret Ending Cycler */}
          <div className="w-[2px] h-5 bg-[#e3d7c1] mx-1 shrink-0" />
          <button
            onClick={handleCycleEnding}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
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
