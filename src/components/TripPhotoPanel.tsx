"use client";

import React, { useEffect, useState } from "react";
import { BIOMES, BiomeType, FootprintTrip } from "@/types/footprint";
import { Maximize2, MapPin, Trash2, X, Camera, Plus } from "lucide-react";

interface TripPhotoPanelProps {
  biome: BiomeType;
  level: 0 | 1 | 2 | 3;
  trips: FootprintTrip[];
  onClose: () => void;
  onDeleteTrip: (id: string) => void;
  onOpenImporter: (defaultBiome?: BiomeType) => void;
}

export default function TripPhotoPanel({
  biome,
  level,
  trips,
  onClose,
  onDeleteTrip,
  onOpenImporter,
}: TripPhotoPanelProps) {
  const [tripIdx, setTripIdx] = useState(0);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  useEffect(() => {
    setTripIdx(0);
    setPhotoIdx(0);
  }, [biome, trips.length]);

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

  if (trips.length === 0) {
    return (
      <div className="w-[330px] max-w-[calc(100vw-2rem)] rounded-3xl border border-white/60 bg-white/75 backdrop-blur-2xl shadow-[0_24px_64px_rgba(15,23,42,0.24)] p-5 text-center space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">
            {meta.icon} {meta.short}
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
            导入 1–2 张纯净原图即可点亮「{meta.short}」并触发小岛成长。
          </p>
          <button
            onClick={() => onOpenImporter(biome)}
            className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>导入足迹照片</span>
          </button>
        </div>
      </div>
    );
  }

  const currentTrip = trips[Math.min(tripIdx, trips.length - 1)];
  const currentPhoto =
    currentTrip.photos[Math.min(photoIdx, currentTrip.photos.length - 1)];

  return (
    <>
      <div className="w-[352px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-8.5rem)] overflow-y-auto rounded-3xl border border-white/70 bg-white/75 backdrop-blur-2xl shadow-[0_24px_64px_rgba(15,23,42,0.25)] p-4 flex flex-col gap-3 text-slate-900">
        {/* Top Row: Badge + Close */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-400/90 text-stone-900 font-bold shadow-xs">
                {level === 3 ? "★ MAX" : `LV.${level}`}
              </span>
              <span className="text-xs text-slate-700 font-medium truncate">
                {meta.icon} {meta.short} · {meta.stages[Math.max(0, level - 1)]}
              </span>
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

        {/* Multiple trips switcher inside same biome */}
        {trips.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {trips.map((tr, i) => (
              <button
                key={tr.id}
                onClick={() => {
                  setTripIdx(i);
                  setPhotoIdx(0);
                }}
                className={`px-2.5 py-1 rounded-full text-xs whitespace-nowrap transition ${
                  i === tripIdx
                    ? "bg-slate-900 text-white font-medium"
                    : "bg-white/60 text-slate-700 hover:bg-white/90"
                }`}
              >
                {tr.location}
              </button>
            ))}
          </div>
        )}

        {/* Pure Original Photo (Zero Filters!) */}
        <div className="relative rounded-2xl overflow-hidden bg-slate-950/90 aspect-[4/3] group shadow-inner">
          <img
            src={currentPhoto.url}
            alt={currentTrip.title}
            className="w-full h-full object-cover cursor-zoom-in"
            onClick={() => setLightboxUrl(currentPhoto.url)}
          />

          <button
            onClick={() => setLightboxUrl(currentPhoto.url)}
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
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onOpenImporter(biome)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/75 hover:bg-white text-slate-800 font-medium border border-white/70 transition"
            >
              <Plus className="w-3 h-3" />
              <span>新增</span>
            </button>
            <button
              onClick={() => onDeleteTrip(currentTrip.id)}
              className="p-1.5 rounded-full text-slate-500 hover:text-rose-600 hover:bg-rose-50/80 transition"
              title="删除这条足迹"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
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
          <img
            src={lightboxUrl}
            alt="Full Original"
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}
