"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ARCHETYPE_META,
  ARCHETYPE_ORDER,
  BIOMES,
  BIOME_ORDER,
  BiomeType,
  COMBO_META,
  ComboId,
  FootprintTrip,
  IslandArchetype,
  SECRET_ENDING_META,
  SecretEndingId,
  TRAIT_META,
} from "@/types/footprint";
import { computeAnnualIslandState, extractYear } from "@/lib/islandEngine";
import { growSound } from "@/lib/soundFx";
import GrowIsland3D, { SkyMode } from "./GrowIsland3D";
import TripPhotoPanel from "./TripPhotoPanel";
import ApplePhotosImporter from "./ApplePhotosImporter";
import PostcardModal from "./PostcardModal";
import {
  Play,
  RotateCcw,
  Plus,
  Volume2,
  VolumeX,
  Sparkles,
  Sun,
  Sunset,
  Compass,
  Camera,
  ChevronDown,
  Star,
  X,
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
  const [trips, setTrips] = useState<FootprintTrip[]>(initialTrips);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [playbackOrder, setPlaybackOrder] = useState<BiomeType[] | null>(null);

  // Clean by default: photo card closed, combo theater off, secret ending off!
  const [selectedBiome, setSelectedBiome] = useState<BiomeType | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [activeCombo, setActiveCombo] = useState<ComboId | null>(null);
  const [activeEnding, setActiveEnding] = useState<SecretEndingId | null>(null);

  const [skyOverride, setSkyOverride] = useState<SkyMode>("day");
  const [archetypeOverride, setArchetypeOverride] = useState<IslandArchetype | null>(null);
  const [dnaOpen, setDnaOpen] = useState(false);
  const [resetCamTrigger, setResetCamTrigger] = useState(0);

  const [storyText, setStoryText] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [importerOpen, setImporterOpen] = useState(false);
  const [importerBiome, setImporterBiome] = useState<BiomeType | undefined>(
    undefined
  );
  const [postcardUrl, setPostcardUrl] = useState<string | null>(null);
  const captureSnapshotRef = useRef<(() => string | null) | null>(null);

  const timersRef = useRef<number[]>([]);
  const whisperTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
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
        archetypeOverride
      ),
    [trips, selectedYear, playbackOrder, activeEnding, archetypeOverride]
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
    growSound.enabled = next;
    if (next) growSound.playPop();
  };

  const handleSelectYear = (year: string) => {
    clearTimers();
    setPlaybackOrder(null);
    setActiveCombo(null);
    setActiveEnding(null);
    setArchetypeOverride(null);
    setPhotoOpen(false);
    setSelectedBiome(null);
    setSelectedYear(year);
    growSound.playLevelUp();

    const nextIsland = computeAnnualIslandState(trips, year);
    const archName = ARCHETYPE_META[nextIsland.archetype].name;
    showWhisper(`🏝️ 已切换至「${year} 岛 · ${archName}」，点击建筑即可查看旅行原图`);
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

  const handleAutoPlay = () => {
    clearTimers();
    setActiveCombo(null);
    setActiveEnding(null);
    setPhotoOpen(false);
    const fullIsland = computeAnnualIslandState(trips, island.year);
    const availableBiomes = BIOME_ORDER.filter(
      (b) => fullIsland.biomes[b].trips.length > 0
    );
    if (availableBiomes.length === 0) return;

    setPlaybackOrder([]);
    setSelectedBiome(null);
    showWhisper(`🌊 正在重播「${island.year} 年度成长岛」足迹进化史...`, 6000);

    availableBiomes.forEach((biome, stepIdx) => {
      const tid = window.setTimeout(() => {
        const nextOrder = availableBiomes.slice(0, stepIdx + 1);
        setPlaybackOrder(nextOrder);
        setSelectedBiome(biome);

        const nextState = computeAnnualIslandState(trips, island.year, nextOrder);
        growSound.playPop();
        showWhisper(BIOMES[biome].storyLines[0], 3000);

        nextOrder.slice(0, -1).forEach((prevB, pIdx) => {
          const lv = nextState.biomes[prevB].level;
          const subTid = window.setTimeout(() => {
            if (lv === 3) growSound.playMaxFanfare();
            else growSound.playLevelUp();
          }, 320 + pIdx * 160);
          timersRef.current.push(subTid);
        });

        if (stepIdx === availableBiomes.length - 1) {
          const endTid = window.setTimeout(() => {
            setPlaybackOrder(null);
            growSound.playMaxFanfare();
            showWhisper(`🎉 ${island.year} 年度成长岛演化完成！点击任意建筑查看原图`, 4500);
          }, 1150);
          timersRef.current.push(endTid);
        }
      }, 300 + stepIdx * 1450);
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
    setSelectedBiome(null);
    showWhisper(`✨ ${island.year} 岛已清空，点击下方地貌图标逐个点亮吧~`, 4000);
  };

  const handleSelectBiomeOnIsland = (biome: BiomeType) => {
    growSound.playShutter();
    setSelectedBiome(biome);
    setPhotoOpen(true);
    const lv = island.biomes[biome].level;
    if (lv > 0) {
      showWhisper(`📸 ${BIOMES[biome].short}：${BIOMES[biome].storyLines[lv - 1]}`, 3800);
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
    try {
      const res = await fetch(`/api/trips?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) return;
      const data = await res.json();
      setTrips(data.trips);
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
          activeCombo={activeCombo}
          activeEnding={activeEnding}
          skyOverride={skyOverride}
          hybridMode={true}
          resetTrigger={resetCamTrigger}
          captureSnapshotRef={captureSnapshotRef}
          onSelectBiome={handleSelectBiomeOnIsland}
          onInteractOnky={(msg) => showWhisper(msg, 3600)}
          onClickEmpty={() => {
            setPhotoOpen(false);
            setDnaOpen(false);
          }}
        />
      </div>

      {/* 2. Top-Left Floating Minimalist Pill: Year Switcher & Clickable Island DNA + 6-Terrain Switcher */}
      <div className="fixed top-4 left-4 z-20 flex flex-col items-start gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-900/45 backdrop-blur-xl border border-white/25 rounded-full p-1 shadow-lg">
            <span className="pl-2 pr-1 text-sm" title="足迹成长岛">
              🏝️
            </span>
            {island.availableYears.map((ys) => {
              const isAct = ys.year === island.year;
              return (
                <button
                  key={ys.year}
                  onClick={() => handleSelectYear(ys.year)}
                  className={`px-3 py-1 rounded-full text-xs font-mono font-semibold transition ${
                    isAct
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-white/80 hover:text-white hover:bg-white/10"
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
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-xl border text-xs shadow-md transition ${
              dnaOpen
                ? "bg-white text-slate-900 border-white font-semibold"
                : "bg-slate-900/45 hover:bg-slate-900/60 border-white/25 text-white/95"
            }`}
            title="查看岛屿多样性星级、风貌DNA & 切换 6 种 3D 地形"
          >
            <span className="text-amber-400 font-bold tracking-tight">
              {"★".repeat(island.diversity.starRating)}
            </span>
            <span className="hidden sm:inline">{archInfo.name}</span>
            <span className={dnaOpen ? "text-slate-300" : "text-white/35"}>·</span>
            <span className={`font-mono font-bold ${dnaOpen ? "text-amber-600" : "text-amber-300"}`}>
              LV.{island.totalLevel}/{island.maxLevel}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${dnaOpen ? "rotate-180" : ""}`} />
          </button>
        </div>

        {/* Frosted-Glass Island DNA & 6-Terrain Switcher Popover */}
        {dnaOpen && (
          <div className="w-[330px] max-w-[calc(100vw-2rem)] rounded-3xl bg-slate-900/75 backdrop-blur-2xl border border-white/25 text-white shadow-2xl p-4 space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-150">
            {/* Era Rating & Diversity Score */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-base">{island.diversity.eraIcon}</span>
                  <span className="text-sm font-bold">{island.diversity.eraTitle}</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/30">
                    多样性 {island.diversity.diversityScore}
                  </span>
                </div>
                <div className="flex items-center gap-0.5 mt-1 text-amber-400">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= island.diversity.starRating ? "fill-amber-400 text-amber-400" : "text-white/25"
                      }`}
                    />
                  ))}
                  <span className="text-[11px] text-white/70 ml-1.5">
                    {island.diversity.uniqueAssetKinds} 类专属地标
                  </span>
                </div>
              </div>
              <button
                onClick={() => setDnaOpen(false)}
                className="p-1 rounded-full hover:bg-white/15 text-white/70 hover:text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Development vs Scenery Balance (Animal Crossing inspired!) */}
            <div className="space-y-2 bg-white/10 rounded-2xl p-2.5 border border-white/10">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/85">🏙️ 繁华建设（都市 · 古迹 · 美食）</span>
                  <span className="font-mono text-amber-300">{island.diversity.developmentScore}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all duration-500"
                    style={{ width: `${island.diversity.developmentScore}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/85">🌿 自然秘境（森林 · 海岸 · 雪岭）</span>
                  <span className="font-mono text-emerald-300">{island.diversity.sceneryScore}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500"
                    style={{ width: `${island.diversity.sceneryScore}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Unlocked Travel Traits */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-white/70 font-medium">已点亮的旅行风貌标签</div>
              <div className="flex flex-wrap gap-1.5">
                {island.diversity.traitsUnlocked.length > 0 ? (
                  island.diversity.traitsUnlocked.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 border border-white/15 text-[11px] text-white"
                    >
                      <span>{TRAIT_META[t].icon}</span>
                      <span>{TRAIT_META[t].label}</span>
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-white/50">导入任意一张旅行照片即可激活首个风貌</span>
                )}
              </div>
            </div>

            {/* Next Milestone Guidance */}
            <div className="text-[11px] text-amber-200/95 bg-amber-400/15 border border-amber-300/25 rounded-xl px-2.5 py-2 leading-relaxed">
              💡 {island.diversity.nextMilestoneHint}
            </div>

            {/* 6-Terrain Live 3D Archetype Switcher */}
            <div className="space-y-2 pt-1 border-t border-white/15">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-white/85">
                  🗺️ 6 种 3D 岛屿地貌（一键预览切换）
                </span>
                {archetypeOverride && (
                  <button
                    onClick={() => handleSelectArchetype(null)}
                    className="text-[10px] text-sky-300 hover:text-sky-200 underline"
                  >
                    按年份自动
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {ARCHETYPE_ORDER.map((arch) => {
                  const meta = ARCHETYPE_META[arch];
                  const active = island.archetype === arch;
                  return (
                    <button
                      key={arch}
                      onClick={() => handleSelectArchetype(arch)}
                      className={`text-left px-2.5 py-2 rounded-xl border transition ${
                        active
                          ? "bg-white text-slate-900 border-white shadow-sm"
                          : "bg-white/10 hover:bg-white/20 border-white/15 text-white/90"
                      }`}
                    >
                      <div className="flex items-center gap-1 text-xs font-semibold truncate">
                        <span>{meta.icon}</span>
                        <span className="truncate">{meta.name.replace("奇境岛", "岛").replace("连桥岛", "岛")}</span>
                      </div>
                      <div
                        className={`text-[10px] truncate mt-0.5 ${
                          active ? "text-slate-500" : "text-white/60"
                        }`}
                      >
                        {meta.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Top-Right Floating Minimalist Controls */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-1.5 pointer-events-auto">
        {/* Sky Switcher */}
        <div className="flex items-center gap-0.5 bg-slate-900/45 backdrop-blur-xl border border-white/25 rounded-full p-1 shadow-lg">
          <button
            onClick={() => setSkyOverride("day")}
            className={`p-1.5 rounded-full transition ${
              skyOverride === "day"
                ? "bg-white text-slate-900"
                : "text-white/75 hover:text-white"
            }`}
            title="晴日"
          >
            <Sun className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSkyOverride("sunset")}
            className={`p-1.5 rounded-full transition ${
              skyOverride === "sunset"
                ? "bg-amber-300 text-slate-900"
                : "text-white/75 hover:text-white"
            }`}
            title="黄昏"
          >
            <Sunset className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setSkyOverride("aurora")}
            className={`p-1.5 rounded-full transition ${
              skyOverride === "aurora"
                ? "bg-emerald-400 text-slate-950"
                : "text-white/75 hover:text-white"
            }`}
            title="极光夜"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Utility Capsule */}
        <div className="flex items-center gap-0.5 bg-slate-900/45 backdrop-blur-xl border border-white/25 rounded-full p-1 shadow-lg text-white">
          <button
            onClick={handleAutoPlay}
            className="p-1.5 rounded-full text-amber-300 hover:bg-white/15 transition"
            title="演示当年成长动画"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
          </button>
          <button
            onClick={handleManualReset}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15 transition"
            title="清空重玩"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setResetCamTrigger((n) => n + 1)}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15 transition"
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
            className="p-1.5 rounded-full text-white/85 hover:text-amber-300 hover:bg-white/15 transition"
            title="拍一张年度成长岛明信片 PNG"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={toggleSound}
            className="p-1.5 rounded-full text-white/80 hover:text-white hover:bg-white/15 transition"
            title={soundOn ? "关闭音效" : "开启音效"}
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5 opacity-60" />}
          </button>
        </div>

        {/* Import Photo Primary Pill */}
        <button
          onClick={() => {
            setImporterBiome(undefined);
            setImporterOpen(true);
          }}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white/90 hover:bg-white text-slate-900 text-xs font-semibold shadow-lg backdrop-blur-xl transition"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">导入照片</span>
        </button>
      </div>

      {/* 4. Floating Translucent Frosted-Glass Photo Card (Appears ONLY on Click!) */}
      {photoOpen && selectedBiome && (
        <div className="fixed right-4 top-16 z-30 pointer-events-auto animate-in fade-in slide-in-from-right-4 duration-200">
          <TripPhotoPanel
            biome={selectedBiome}
            level={activeBiomeState?.level ?? 0}
            trips={activeBiomeState?.trips ?? []}
            onClose={() => setPhotoOpen(false)}
            onDeleteTrip={handleDeleteTrip}
            onOpenImporter={(b) => {
              setImporterBiome(b);
              setImporterOpen(true);
            }}
          />
        </div>
      )}

      {/* 4b. Top-Center Whisper Toast (Brief, Non-Obstructive, Auto-Hides when Photo Card is Open!) */}
      {storyText && !photoOpen && (
        <div className="fixed top-[60px] left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="px-4 py-1.5 rounded-full bg-white/85 backdrop-blur-xl border border-white/90 text-xs font-medium text-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.14)] max-w-md truncate">
            {storyText}
          </div>
        </div>
      )}

      {/* 5. Bottom-Center Compact Glass Dock */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none">
        {/* Single Slim Floating Glass Dock: 6 Biomes + On-Demand Combo Stamps + Secret Ending */}
        <div className="pointer-events-auto flex items-center gap-0.5 bg-slate-900/50 backdrop-blur-2xl border border-white/25 rounded-full px-2 py-1.5 shadow-2xl whitespace-nowrap">
          {/* 6 Biomes */}
          {BIOME_ORDER.map((b) => {
            const meta = BIOMES[b];
            const state = island.biomes[b];
            const isSel = photoOpen && selectedBiome === b;
            const lv = state.level;
            return (
              <button
                key={b}
                onClick={() => handleDockBiomeClick(b)}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs transition shrink-0 ${
                  isSel
                    ? "bg-white text-slate-900 font-semibold shadow-sm"
                    : lv > 0
                    ? "text-white/90 hover:bg-white/15"
                    : "text-white/45 hover:text-white/80 hover:bg-white/10"
                }`}
                title={`${meta.short} (${lv === 3 ? "MAX" : `LV.${lv}`}) — 点击看照片`}
              >
                <span className="text-sm leading-none">{meta.icon}</span>
                <span className="hidden md:inline">{meta.short.slice(0, 2)}</span>
                {lv > 0 && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      lv === 3 ? "bg-amber-400" : "bg-emerald-400"
                    }`}
                  />
                )}
              </button>
            );
          })}

          {/* On-Demand Combo Theater Stamps (1 Active at a Time, Default Off!) */}
          {island.combos.length > 0 && (
            <>
              <div className="w-px h-5 bg-white/20 mx-1 shrink-0" />
              {island.combos.map((cid) => {
                const cm = COMBO_META[cid];
                const isOn = activeCombo === cid;
                return (
                  <button
                    key={cid}
                    onClick={() => handleToggleCombo(cid)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs transition shrink-0 ${
                      isOn
                        ? "bg-amber-400 text-stone-900 font-semibold shadow-sm"
                        : "text-white/80 hover:text-white hover:bg-white/15"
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
          <div className="w-px h-5 bg-white/20 mx-1 shrink-0" />
          <button
            onClick={handleCycleEnding}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs transition shrink-0 ${
              activeEnding
                ? "bg-indigo-400 text-slate-950 font-semibold shadow-sm"
                : "text-white/80 hover:text-white hover:bg-white/15"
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

      {/* 6. Apple Photos Importer Modal */}
      <ApplePhotosImporter
        open={importerOpen}
        defaultBiome={importerBiome}
        activeYear={island.year}
        existingYearTrips={island.tripsOnIsland}
        onClose={() => setImporterOpen(false)}
        onTripCreated={handleTripCreated}
      />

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
