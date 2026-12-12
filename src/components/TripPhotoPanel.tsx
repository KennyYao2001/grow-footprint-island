"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  BIOMES,
  BIOME_ORDER,
  BiomeType,
  FootprintPhoto,
  FootprintTrip,
  getBiomeDisplayMeta,
  IslandArchetype,
  TRAIT_META,
  TravelTrait,
} from "@/types/footprint";
import type { IslandSlotAllocation } from "@/lib/islandSlots";
import { withBasePath } from "@/lib/appMode";
import {
  Maximize2,
  MapPin,
  Trash2,
  X,
  Camera,
  Plus,
  Pin,
  Share2,
  Check,
  Pencil,
  Upload,
  Loader2,
  ArrowLeftRight,
} from "lucide-react";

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
  onUpdateTrip?: (id: string, updates: Partial<FootprintTrip>) => Promise<void> | void;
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
  onUpdateTrip,
  onDeleteTrip,
  onOpenImporter,
}: TripPhotoPanelProps) {
  const [tripIdx, setTripIdx] = useState(0);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Local Studio Inline Editor state
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editBiome, setEditBiome] = useState<BiomeType>(biome);
  const [editTrait, setEditTrait] = useState<TravelTrait | undefined>(undefined);
  const [editSlotId, setEditSlotId] = useState<string>("");
  const [editNote, setEditNote] = useState("");
  const [editPhotos, setEditPhotos] = useState<FootprintPhoto[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setConfirmDeleteId(null);
    setIsEditing(false);
    setEditError(null);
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

  const startEditing = () => {
    setEditTitle(currentTrip.title);
    setEditLocation(currentTrip.location);
    setEditDate(currentTrip.date);
    setEditBiome(currentTrip.biome);
    setEditTrait(currentTrip.trait);
    setEditSlotId(currentTrip.slotId || placedInfo?.slot.slotId || "");
    setEditNote(currentTrip.note || "");
    setEditPhotos([...currentTrip.photos]);
    setEditError(null);
    setIsEditing(true);
  };

  const handleUploadExtraPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingPhoto(true);
    setEditError(null);
    try {
      const lower = file.name.toLowerCase();
      const isHeic =
        lower.endsWith(".heic") ||
        lower.endsWith(".heif") ||
        file.type === "image/heic" ||
        file.type === "image/heif";
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(isHeic ? "/api/upload?convert=jpeg" : "/api/upload", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "图片上传失败");
      }
      const data = await res.json();
      const newPhoto: FootprintPhoto = {
        id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        url: data.url as string,
        exif: isHeic ? "iPhone HEIC 纯净原图" : "纯净原图",
      };
      setEditPhotos((prev) =>
        prev.length >= 2 ? [prev[0], newPhoto] : [...prev, newPhoto]
      );
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "上传失败，请重试");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateTrip || !editTitle.trim() || editPhotos.length === 0) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await onUpdateTrip(currentTrip.id, {
        title: editTitle.trim(),
        location: editLocation.trim() || editTitle.trim(),
        date: editDate.trim() || currentTrip.date,
        biome: editBiome,
        trait: editTrait,
        slotId: editSlotId || undefined,
        note: editNote.trim(),
        photos: editPhotos.slice(0, 2),
      });
      setIsEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "保存失败，请重试");
    } finally {
      setSavingEdit(false);
    }
  };

  if (isEditing && onUpdateTrip) {
    return (
      <form
        onSubmit={handleSaveEdit}
        className="w-full md:w-[372px] max-h-[68vh] md:max-h-[calc(100vh-7.5rem)] overflow-y-auto rounded-3xl border-2 border-[#2b1f16] bg-[#fffef7] shadow-[0_6px_0_#2b1f16] p-4 flex flex-col gap-3 text-[#2b1f16]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-extrabold">
            <span>✏️</span>
            <span>编辑旅行足迹</span>
          </div>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="p-1.5 rounded-full hover:bg-[#f2ebd9] text-[#574232] transition"
            title="取消编辑"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Title */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6d5947]">足迹标题</label>
          <input
            type="text"
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#cfc2ab] text-xs font-semibold focus:outline-none focus:border-[#2b1f16]"
            placeholder="例如：雷尼尔雪山"
          />
        </div>

        {/* Location + Date */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#6d5947]">地点</label>
            <input
              type="text"
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#cfc2ab] text-xs focus:outline-none focus:border-[#2b1f16]"
              placeholder="美国 · 西雅图"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#6d5947]">日期 (改年份可迁岛)</label>
            <input
              type="text"
              value={editDate}
              onChange={(e) => setEditDate(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#cfc2ab] text-xs font-mono focus:outline-none focus:border-[#2b1f16]"
              placeholder="2026.06"
            />
          </div>
        </div>

        {/* Biome 6-choice */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6d5947]">落位地貌区域（3D 雕件保留不动）</label>
          <div className="grid grid-cols-3 gap-1">
            {BIOME_ORDER.map((b) => {
              const bm = getBiomeDisplayMeta(b, archetype);
              const active = editBiome === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => setEditBiome(b)}
                  className={`flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    active
                      ? "bg-[#ffe44d] text-[#2b1f16] border-[#2b1f16] shadow-[0_1.5px_0_#2b1f16]"
                      : "bg-white text-[#6d5947] border-[#dfd3bc] hover:bg-[#f8f3e6]"
                  }`}
                >
                  <span>{bm.icon}</span>
                  <span className="truncate">{bm.short}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Travel Trait 6-choice */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6d5947]">旅行风貌气质（影响 4 维 DNA）</label>
          <div className="grid grid-cols-3 gap-1">
            {(Object.keys(TRAIT_META) as TravelTrait[]).map((tr) => {
              const active = editTrait === tr;
              return (
                <button
                  key={tr}
                  type="button"
                  onClick={() => setEditTrait(active ? undefined : tr)}
                  className={`flex items-center justify-center gap-1 px-1.5 py-1 rounded-xl text-[10px] font-bold border transition ${
                    active
                      ? "bg-[#9be632] text-[#1c3405] border-[#2b1f16]"
                      : "bg-white text-[#6d5947] border-[#dfd3bc] hover:bg-[#f8f3e6]"
                  }`}
                >
                  <span>{TRAIT_META[tr].icon}</span>
                  <span className="truncate">{TRAIT_META[tr].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Permanent 18-Slot Position Picker & Swapper */}
        {slotAllocation && slotAllocation.allSlots.length > 0 && (
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#6d5947]">
              📍 摆放槽位（永久锁定 · 选已有位置将自动互换）
            </label>
            <select
              value={editSlotId}
              onChange={(e) => setEditSlotId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#cfc2ab] text-xs font-semibold text-[#2b1f16] focus:outline-none focus:border-[#2b1f16]"
            >
              <optgroup label="🏝️ 主岛 14 槽位">
                {slotAllocation.allSlots
                  .filter((s) => s.tier !== "satellite")
                  .map((s) => {
                    const holder = slotAllocation.bySlotId[s.slotId];
                    const statusLabel =
                      holder?.trip.id === currentTrip.id
                        ? "✅ 当前位置"
                        : holder
                        ? `🔄 互换：${holder.trip.title.slice(0, 12)}`
                        : "🟢 空位";
                    return (
                      <option key={s.slotId} value={s.slotId}>
                        {s.label} ({s.slotId}) — {statusLabel}
                      </option>
                    );
                  })}
              </optgroup>
              <optgroup label="🛰️ 外圈 4 座卫星浮岛展台">
                {slotAllocation.allSlots
                  .filter((s) => s.tier === "satellite")
                  .map((s) => {
                    const holder = slotAllocation.bySlotId[s.slotId];
                    const statusLabel =
                      holder?.trip.id === currentTrip.id
                        ? "✅ 当前位置"
                        : holder
                        ? `🔄 互换：${holder.trip.title.slice(0, 12)}`
                        : "🟢 空位（自动升起浮岛）";
                    return (
                      <option key={s.slotId} value={s.slotId}>
                        {s.label} ({s.slotId}) — {statusLabel}
                      </option>
                    );
                  })}
              </optgroup>
            </select>
          </div>
        )}

        {/* Travel Note */}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6d5947]">旅行笔记</label>
          <textarea
            rows={2}
            value={editNote}
            onChange={(e) => setEditNote(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#cfc2ab] text-xs leading-relaxed resize-none focus:outline-none focus:border-[#2b1f16]"
            placeholder="记录那一刻的心情和故事..."
          />
        </div>

        {/* Pure Original Photos Manager (1-2 photos) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-[#6d5947]">
              纯净原图 ({editPhotos.length}/2 · 支持 JPG/PNG/iPhone HEIC)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.heic,.heif"
              onChange={handleUploadExtraPhoto}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f4eedd] hover:bg-[#ffe44d] border border-[#2b1f16]/40 text-[10px] font-bold transition disabled:opacity-50"
            >
              {uploadingPhoto ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Upload className="w-3 h-3" />
              )}
              <span>{editPhotos.length >= 2 ? "替换副图" : "添加原图"}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {editPhotos.map((ph, idx) => (
              <div
                key={ph.id}
                className="relative rounded-xl overflow-hidden border border-[#cfc2ab] aspect-[4/3] bg-slate-900"
              >
                <img
                  src={withBasePath(ph.url)}
                  alt={`photo-${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-mono">
                  {idx === 0 ? "主图" : "副图"}
                </span>
                <div className="absolute bottom-1 right-1 flex items-center gap-1">
                  {idx === 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditPhotos((prev) => [prev[1], prev[0]])
                      }
                      className="p-1 rounded-full bg-white/90 text-slate-800 hover:bg-[#ffe44d] transition"
                      title="设为主图"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                    </button>
                  )}
                  {editPhotos.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditPhotos((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 rounded-full bg-rose-600/90 text-white hover:bg-rose-700 transition"
                      title="移除这张图"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {editError && (
          <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
            ⚠️ {editError}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e5dac5]">
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="px-3 py-1.5 rounded-xl bg-white border border-[#cfc2ab] text-xs font-bold text-[#6d5947] hover:bg-[#f4eedd] transition"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={savingEdit || uploadingPhoto || !editTitle.trim()}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#9be632] hover:bg-[#8cd61e] border-2 border-[#2b1f16] shadow-[0_2px_0_#2b1f16] active:translate-y-[1px] active:shadow-none text-xs font-extrabold text-[#2b1f16] transition disabled:opacity-50"
          >
            {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>💾</span>}
            <span>{savingEdit ? "保存中..." : "保存修改"}</span>
          </button>
        </div>
      </form>
    );
  }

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
                      : placedInfo.slot.tier === "satellite"
                      ? "bg-violet-100 text-violet-800"
                      : placedInfo.borrowed
                      ? "bg-sky-100 text-sky-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {isOverflow
                    ? "📦 纪念馆珍藏"
                    : placedInfo.slot.tier === "satellite"
                    ? `🛰️ ${placedInfo.slot.label}`
                    : `📍 ${placedInfo.slot.label}`}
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

        {/* Permanent 18-Slot Position Picker & Swapper */}
        {slotAllocation && slotAllocation.allSlots.length > 0 && (
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#6d5947]">
              📍 摆放槽位（永久锁定 · 选已有位置将自动互换）
            </label>
            <select
              value={editSlotId}
              onChange={(e) => setEditSlotId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#cfc2ab] text-xs font-semibold text-[#2b1f16] focus:outline-none focus:border-[#2b1f16]"
            >
              <optgroup label="🏝️ 主岛 14 槽位">
                {slotAllocation.allSlots
                  .filter((s) => s.tier !== "satellite")
                  .map((s) => {
                    const holder = slotAllocation.bySlotId[s.slotId];
                    const statusLabel =
                      holder?.trip.id === currentTrip.id
                        ? "✅ 当前位置"
                        : holder
                        ? `🔄 互换：${holder.trip.title.slice(0, 12)}`
                        : "🟢 空位";
                    return (
                      <option key={s.slotId} value={s.slotId}>
                        {s.label} ({s.slotId}) — {statusLabel}
                      </option>
                    );
                  })}
              </optgroup>
              <optgroup label="🛰️ 外圈 4 座卫星浮岛展台">
                {slotAllocation.allSlots
                  .filter((s) => s.tier === "satellite")
                  .map((s) => {
                    const holder = slotAllocation.bySlotId[s.slotId];
                    const statusLabel =
                      holder?.trip.id === currentTrip.id
                        ? "✅ 当前位置"
                        : holder
                        ? `🔄 互换：${holder.trip.title.slice(0, 12)}`
                        : "🟢 空位（自动升起浮岛）";
                    return (
                      <option key={s.slotId} value={s.slotId}>
                        {s.label} ({s.slotId}) — {statusLabel}
                      </option>
                    );
                  })}
              </optgroup>
            </select>
          </div>
        )}

        {/* Travel Note */}
        {currentTrip.note && (
          <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
            {currentTrip.note}
          </p>
        )}

        {/* Footer EXIF & Actions */}
        <div className="pt-2.5 border-t border-slate-900/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-mono truncate max-w-full">
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {currentPhoto.exif ||
                (currentTrip.lat != null && currentTrip.lng != null
                  ? `${currentTrip.lat.toFixed(2)}°, ${currentTrip.lng.toFixed(2)}°`
                  : "纯净原图")}
            </span>
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto">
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
            {onPinTrip && isOverflow && (
              <button
                onClick={() => onPinTrip(currentTrip.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-300/90 hover:bg-amber-300 text-stone-900 font-bold border border-stone-900/20 transition"
                title="将此雕件换上小岛展示"
              >
                <Pin className="w-3 h-3" />
                <span>换它登岛</span>
              </button>
            )}
            {onUpdateTrip && (
              <button
                onClick={startEditing}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50/95 hover:bg-sky-100 text-sky-800 font-semibold border border-sky-200 transition"
                title="编辑这条足迹的标题、日期、地点、笔记或照片（本地版专属）"
              >
                <Pencil className="w-3 h-3" />
                <span>编辑</span>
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
