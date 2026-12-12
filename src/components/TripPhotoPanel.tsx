"use client";

import React, { useEffect, useState } from "react";
import {
  BIOMES,
  BiomeType,
  FootprintTrip,
  getBiomeDisplayMeta,
  IslandArchetype,
} from "@/types/footprint";
import type { IslandSlotAllocation } from "@/lib/islandSlots";
import { withBasePath } from "@/lib/appMode";
import { Maximize2, MapPin, Trash2, X, Camera, Plus, Pin, Share2, Check } from "lucide-react";

interface TripPhotoPanelProps {
  biome: BiomeType;
  year?: string;
  archetype?: IslandArchetype;
  level: 0 | 1 | 2 | 3;
  trips: FootprintTrip[];
  focusedTripId?: string | null;
  slotAllocation?: IslandSlotAllocation;
  onSelectTripId?: (id: string) => void;
  onPinTrip?: (id: string) => void;
  onCopyShareLink?: (tripId: string, title: string) => void;
  onClose: () => void;
  onDeleteTrip?: (id: string) => void;
  onOpenImporter?: (defaultBiome?: BiomeType) => void;
}

export default function TripPhotoPanel({
  biome,
  year,
  archetype,
  level,
  trips,
  focusedTripId,
  slotAllocation,
  onSelectTripId,
  onPinTrip,
  onCopyShareLink,
  onClose,
  onDeleteTrip,
  onOpenImporter,
}: TripPhotoPanelProps) {
  const [tripIdx, setTripIdx] = useState(0);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setConfirmDeleteId(null);
  }, [biome, focusedTripId, tripIdx]);

  useEffect(() => {
    if (focusedTripId) {
      const foundIdx = trips.findIndex((t) => t.id === focusedTripId);
      if (foundIdx >= 0) {
        setTripIdx(foundIdx);
        setPhotoIdx(0);
        return;
      }
    }
    setTripIdx(Math.max(0, trips.length - 1));
    setPhotoIdx(0);
  }, [biome, focusedTripId, trips]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightboxUrl) setLightboxUrl(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxUrl, onClose]);

  const meta = BIOMES[biome];
  const displayMeta = getBiomeDisplayMeta(biome, archetype);

  if (trips.length === 0) {
    return (
      <div className="w-full md:w-[330px] rounded-3xl border border-white/60 bg-white/82 backdrop-blur-2xl shadow-[0_24px_64px_rgba(15,23,42,0.24)] p-4 md:p-5 text-center space-y-3">
        <div className="mx-auto w-10 h-1 rounded-full bg-slate-900/20 md:hidden" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">
            {displayMeta.icon} {displayMeta.short}
          </span>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-900/10 hover:bg-slate-900/20 text-slate-700 transition"
            title="关闭"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="py-4 space-y-2">
          <div className="text-3xl">{meta.icon}</div>
          <p className="text-sm font-semibold text-slate-800">
            这一块地貌还没点亮
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            {onOpenImporter
              ? `导入 1–2 张纯净原图即可点亮「${displayMeta.short}」并触发小岛成长。`
              : `「${displayMeta.short}」今年暂未留下足迹，试试切换其他年份或岛屿地貌吧。`}
          </p>
          {onOpenImporter && (
            <button
              onClick={() => onOpenImporter(biome)}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>导入足迹照片</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const currentTrip = trips[Math.min(tripIdx, trips.length - 1)];
  const currentPhoto =
    currentTrip.photos[Math.min(photoIdx, currentTrip.photos.length - 1)];
  const placedInfo = slotAllocation?.byTripId[currentTrip.id];
  const isOverflow = !placedInfo;
  const isPrimaryHero = placedInfo?.slot.priority === 0 && !placedInfo.borrowed;

  return (
    <>
      <div className="w-full md:w-[352px] max-h-[54vh] md:max-h-[calc(100vh-8.5rem)] overflow-y-auto rounded-3xl border border-white/70 bg-white/82 md:bg-white/75 backdrop-blur-2xl shadow-[0_24px_64px_rgba(15,23,42,0.25)] p-3.5 md:p-4 flex flex-col gap-2.5 md:gap-3 text-slate-900">
        {/* Mobile Bottom-Sheet Pill Handle */}
        <div className="mx-auto w-10 h-1 rounded-full bg-slate-900/20 md:hidden shrink-0" />
        {/* Top Row: Badge + Close */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-400/90 text-stone-900 font-bold shadow-xs">
                {level === 3 ? "★ MAX" : `LV.${level}`}
              </span>
              <span className="text-xs text-slate-700 font-medium truncate">
                {displayMeta.icon} {displayMeta.short}
              </span>
              {slotAllocation && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isOverflow
                      ? "bg-slate-200 text-slate-700"
                      : placedInfo.borrowed
                      ? "bg-sky-100 text-sky-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {isOverflow
                    ? "📦 纪念馆珍藏"
                    : placedInfo.borrowed
                    ? "🏝️ 跨区借位展示"
                    : "🏝️ 已登岛展示"}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900 mt-1.5 leading-snug">
              {currentTrip.title}
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 mt-0.5 font-mono">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{currentTrip.location}</span>
              <span>·</span>
              <span className="shrink-0">{currentTrip.date}</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-900/10 hover:bg-slate-900/20 text-slate-700 shrink-0 transition"
            title="关闭照片框 (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Multiple trips switcher inside same biome (shows exact model title!) */}
        {trips.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {trips.map((tr, i) => (
              <button
                key={tr.id}
                onClick={() => {
                  setTripIdx(i);
                  setPhotoIdx(0);
                  onSelectTripId?.(tr.id);
                }}
                className={`px-2.5 py-1 rounded-full text-xs whitespace-nowrap transition ${
                  i === tripIdx
                    ? "bg-slate-900 text-white font-medium"
                    : "bg-white/60 text-slate-700 hover:bg-white/90"
                }`}
              >
                {tr.title}
              </button>
            ))}
          </div>
        )}

        {/* Pure Original Photo (Zero Filters!) + Editorial Bottom Photography Watermark */}
        <div className="relative rounded-2xl overflow-hidden bg-slate-950/90 aspect-[4/3] group shadow-inner">
          <img
            src={withBasePath(currentPhoto.url)}
            alt={currentTrip.title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover cursor-zoom-in"
            onClick={() => setLightboxUrl(withBasePath(currentPhoto.url))}
          />

          {/* Minimalist Gallery Photography Watermark (@啃泥) — subtle smoky glass ensures crisp legibility even on bright clothes/snow */}
          <div
            className="pointer-events-none select-none absolute bottom-2.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2.5 py-[2px] rounded-full bg-black/32 backdrop-blur-md border border-white/20 text-white/95 shadow-[0_2px_8px_rgba(0,0,0,0.25)]"
            style={{
              fontFamily:
                '"PingFang SC", "SF Pro Display", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif',
            }}
          >
            <span className="w-2 h-[0.75px] bg-white/55 rounded-full" />
            <span className="inline-flex items-baseline text-[11px] font-normal tracking-[0.2em] pl-[0.2em] whitespace-nowrap">
              <span className="text-[10px] font-light opacity-85 tracking-normal mr-[1px]">@</span>
              <span>啃泥</span>
            </span>
            <span className="w-2 h-[0.75px] bg-white/55 rounded-full" />
          </div>

          <button
            onClick={() => setLightboxUrl(withBasePath(currentPhoto.url))}
            className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-black/50 backdrop-blur-md text-white opacity-80 group-hover:opacity-100 transition"
            title="全屏查看原图"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          {currentTrip.photos.length > 1 && (
            <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 bg-black/55 backdrop-blur-md p-1 rounded-full border border-white/20">
              {currentTrip.photos.map((ph, idx) => (
                <button
                  key={ph.id}
                  onClick={() => setPhotoIdx(idx)}
                  className={`px-2 py-0.5 rounded-full text-xs font-mono transition ${
                    idx === photoIdx
                      ? "bg-white/30 text-white font-semibold"
                      : "text-white/70 hover:text-white"
                  }`}
                >
                  0{idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Travel Note */}
        {currentTrip.note && (
          <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
            {currentTrip.note}
          </p>
        )}

        {/* Footer EXIF & Actions */}
        <div className="pt-2.5 border-t border-slate-900/10 flex items-center justify-between gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-mono truncate">
            <Camera className="w-3.5 h-3.5 shrink-0" />
            {currentPhoto.exif ||
              (currentTrip.lat != null && currentTrip.lng != null
                ? `${currentTrip.lat.toFixed(2)}°, ${currentTrip.lng.toFixed(2)}°`
                : "纯净原图")}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                if (typeof window !== "undefined") {
                  const hashYear = encodeURIComponent(year || "");
                  const hashTrip = encodeURIComponent(currentTrip.id);
                  const url = `${window.location.origin}${window.location.pathname}#${hashYear}/${hashTrip}`;
                  navigator.clipboard?.writeText(url).catch(() => {});
                }
                setCopiedId(currentTrip.id);
                window.setTimeout(() => {
                  setCopiedId((prev) => (prev === currentTrip.id ? null : prev));
                }, 1800);
                onCopyShareLink?.(currentTrip.id, currentTrip.title);
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border transition ${
                copiedId === currentTrip.id
                  ? "bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold"
                  : "bg-white/75 hover:bg-white text-slate-700 border-white/70"
              }`}
              title="复制这一站的直达分享链接"
            >
              {copiedId === currentTrip.id ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3 h-3" />
                  <span>分享</span>
                </>
              )}
            </button>
            {onPinTrip && (!isPrimaryHero || isOverflow) && (
              <button
                onClick={() => onPinTrip(currentTrip.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-300/90 hover:bg-amber-300 text-stone-900 font-bold border border-stone-900/20 transition"
                title={isOverflow ? "将此雕件换上小岛展示" : "置顶到本区最显眼主展位"}
              >
                <Pin className="w-3 h-3" />
                <span>{isOverflow ? "换它登岛" : "置顶主位"}</span>
              </button>
            )}
            {onOpenImporter && (
              <button
                onClick={() => onOpenImporter(biome)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/75 hover:bg-white text-slate-800 font-medium border border-white/70 transition"
              >
                <Plus className="w-3 h-3" />
                <span>新增</span>
              </button>
            )}
            {onDeleteTrip && (
              <button
                onClick={() => {
                  if (confirmDeleteId === currentTrip.id) {
                    setConfirmDeleteId(null);
                    onDeleteTrip(currentTrip.id);
                  } else {
                    setConfirmDeleteId(currentTrip.id);
                    window.setTimeout(() => {
                      setConfirmDeleteId((prev) => (prev === currentTrip.id ? null : prev));
                    }, 3500);
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-semibold transition ${
                  confirmDeleteId === currentTrip.id
                    ? "bg-rose-600 text-white border-rose-700 shadow-xs animate-pulse"
                    : "bg-rose-50/90 hover:bg-rose-100 text-rose-700 border-rose-200"
                }`}
                title={
                  confirmDeleteId === currentTrip.id
                    ? "再次点击确认永久删除此足迹与 3D 模型"
                    : "删除这条足迹（本地版专属）"
                }
              >
                <Trash2 className="w-3 h-3" />
                <span>{confirmDeleteId === currentTrip.id ? "确认删除?" : "删除"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Crisp Original Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 transition"
            onClick={() => setLightboxUrl(null)}
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="relative inline-flex items-center justify-center max-w-full max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxUrl}
              alt="Full Original"
              className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
            />
            <div
              className="pointer-events-none select-none absolute bottom-4 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/36 backdrop-blur-md border border-white/20 text-white/95 shadow-[0_4px_14px_rgba(0,0,0,0.3)]"
              style={{
                fontFamily:
                  '"PingFang SC", "SF Pro Display", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif',
              }}
            >
              <span className="w-3 h-[1px] bg-white/60 rounded-full" />
              <span className="inline-flex items-baseline text-[13px] font-normal tracking-[0.24em] pl-[0.24em] whitespace-nowrap">
                <span className="text-[12px] font-light opacity-85 tracking-normal mr-[2px]">@</span>
                <span>啃泥</span>
              </span>
              <span className="w-3 h-[1px] bg-white/60 rounded-full" />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
