"use client";

import React, { useEffect, useMemo, useState } from "react";
import exifr from "exifr";
import {
  BIOMES,
  BIOME_ORDER,
  BiomeType,
  FootprintTrip,
  ProceduralAssetKind,
  TRAIT_META,
} from "@/types/footprint";
import {
  ASSET_KIND_CATALOG,
  ASSET_KIND_MAP,
  describeLogicalUpgrade,
  extractPhotoVisualSignals,
  generateAssetFromPhotoAndTitle,
  PhotoVisualSignals,
} from "@/lib/photoAssetGenerator";
import {
  Upload,
  X,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Shuffle,
  Check,
  Wand2,
} from "lucide-react";
import MiniAssetPreview3D from "./MiniAssetPreview3D";

interface PendingPhoto {
  id: string;
  file: File;
  previewUrl: string;
  exifText?: string;
}

interface ApplePhotosImporterProps {
  open: boolean;
  defaultBiome?: BiomeType;
  activeYear: string;
  existingYearTrips: FootprintTrip[];
  onClose: () => void;
  onTripCreated: (trip: FootprintTrip, allTrips: FootprintTrip[]) => void;
}

export default function ApplePhotosImporter({
  open,
  defaultBiome,
  activeYear,
  existingYearTrips,
  onClose,
  onTripCreated,
}: ApplePhotosImporterProps) {
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [title, setTitle] = useState("");
  const [visual, setVisual] = useState<PhotoVisualSignals | null>(null);

  // Auto-inferred EXIF metadata (defaults to active island year when photo has no EXIF date!)
  const defaultYearMonth = `${activeYear}.${String(new Date().getMonth() + 1).padStart(2, "0")}`;
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(defaultYearMonth);
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);
  const [note, setNote] = useState("");
  const [showMore, setShowMore] = useState(false);

  // Interactive user tweaks on the auto-generated 3D asset plan
  const [overrideBiome, setOverrideBiome] = useState<BiomeType | null>(null);
  const [overrideKind, setOverrideKind] = useState<ProceduralAssetKind | null>(null);
  const [overrideColors, setOverrideColors] = useState<[string, string, string] | null>(null);

  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (open) {
      setDate(`${activeYear}.${String(new Date().getMonth() + 1).padStart(2, "0")}`);
      setOverrideBiome(defaultBiome ?? null);
      setOverrideKind(null);
      setOverrideColors(null);
      setErrorMsg("");
    }
  }, [open, defaultBiome, activeYear]);

  // Live auto-generated 3D asset plan reacting instantly to photo colors & title prompt!
  const autoPlan = useMemo(
    () => generateAssetFromPhotoAndTitle(title, location, visual, existingYearTrips),
    [title, location, visual, existingYearTrips]
  );

  const finalBiome = overrideBiome ?? autoPlan.biome;
  const finalKind = overrideKind ?? autoPlan.customAsset.kind;
  const finalColors: [string, string, string] = overrideColors ?? [
    autoPlan.customAsset.primaryColor,
    autoPlan.customAsset.secondaryColor,
    autoPlan.customAsset.accentColor,
  ];
  const kindMeta = ASSET_KIND_MAP[finalKind];
  const traitMeta = TRAIT_META[kindMeta.trait];
  const finalUpgrade = useMemo(
    () => describeLogicalUpgrade(finalBiome, existingYearTrips, kindMeta.trait),
    [finalBiome, existingYearTrips, kindMeta.trait]
  );

  if (!open) return null;

  const resetForm = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
    setTitle("");
    setVisual(null);
    setLocation("");
    setDate(new Date().toISOString().slice(0, 7).replace("-", "."));
    setLat(undefined);
    setLng(undefined);
    setNote("");
    setShowMore(false);
    setOverrideBiome(null);
    setOverrideKind(null);
    setOverrideColors(null);
    setStatusMsg("");
    setErrorMsg("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const convertHeicIfNeeded = async (file: File): Promise<File> => {
    const isHeic =
      file.type === "image/heic" ||
      file.type === "image/heif" ||
      /\.(heic|heif)$/i.test(file.name);
    if (!isHeic) return file;

    setStatusMsg("正在将 Apple HEIC 原图转为无损 JPEG...");
    const heic2any = (await import("heic2any")).default;
    const converted = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.94,
    });
    const blob = Array.isArray(converted) ? converted[0] : converted;
    const newName = file.name.replace(/\.(heic|heif)$/i, ".jpg");
    return new File([blob], newName, { type: "image/jpeg" });
  };

  const reverseGeocode = async (latitude: number, longitude: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&accept-language=zh-CN`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) return;
      const data = await res.json();
      const addr = data.address || {};
      const country = addr.country || "";
      const city = addr.city || addr.town || addr.state || addr.county || "";
      const place = [country, city].filter(Boolean).join(" · ");
      if (place) {
        setLocation((prev) => prev || place);
      }
    } catch {
      // Optional enrichment
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg("");
    setParsing(true);
    setStatusMsg("正在解析照片色彩与 EXIF 信息...");

    try {
      const incoming = Array.from(fileList).slice(0, 2 - photos.length);
      const nextPhotos: PendingPhoto[] = [];

      for (const rawFile of incoming) {
        let exifText: string | undefined;
        try {
          const exif = await exifr.parse(rawFile, {
            gps: true,
            exif: true,
            tiff: true,
          });
          if (exif) {
            const dt: Date | undefined = exif.DateTimeOriginal || exif.CreateDate;
            if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
              const yyyy = dt.getFullYear();
              const mm = String(dt.getMonth() + 1).padStart(2, "0");
              setDate(`${yyyy}.${mm}`);
            }
            if (typeof exif.latitude === "number" && typeof exif.longitude === "number") {
              setLat(exif.latitude);
              setLng(exif.longitude);
              reverseGeocode(exif.latitude, exif.longitude);
            }
            const parts: string[] = [];
            if (exif.Model) parts.push(String(exif.Model).trim());
            if (exif.FocalLength) parts.push(`${Math.round(exif.FocalLength)}mm`);
            if (exif.FNumber) parts.push(`f/${exif.FNumber}`);
            if (parts.length > 0) exifText = parts.join(" · ");
          }
        } catch {
          // Non-EXIF image
        }

        const displayFile = await convertHeicIfNeeded(rawFile);
        const previewUrl = URL.createObjectURL(displayFile);
        nextPhotos.push({
          id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          file: displayFile,
          previewUrl,
          exifText,
        });
      }

      const merged = [...photos, ...nextPhotos].slice(0, 2);
      setPhotos(merged);

      // Extract real visual colors & scene signals from the primary photo!
      if (merged[0]) {
        setStatusMsg("正在提取照片配色并生成专属 3D 黏土资产...");
        const signals = await extractPhotoVisualSignals(merged[0].previewUrl);
        setVisual(signals);
        setOverrideColors(null);
      }

      setStatusMsg("");
    } catch (err) {
      console.error(err);
      setErrorMsg("照片读取失败，请尝试 JPG / PNG / HEIC 格式。");
      setStatusMsg("");
    } finally {
      setParsing(false);
    }
  };

  const removePhoto = (id: string) => {
    const target = photos.find((p) => p.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    const next = photos.filter((p) => p.id !== id);
    setPhotos(next);
    if (next.length === 0) setVisual(null);
  };

  const cycleAssetKind = () => {
    const idx = ASSET_KIND_CATALOG.findIndex((k) => k.kind === finalKind);
    const next = ASSET_KIND_CATALOG[(idx + 1) % ASSET_KIND_CATALOG.length];
    setOverrideKind(next.kind);
    if (!overrideBiome) setOverrideBiome(next.defaultBiome);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (photos.length === 0) {
      setErrorMsg("请先拖入或选择 1–2 张旅行照片。");
      return;
    }
    if (!title.trim()) {
      setErrorMsg("请给这张照片写一个简短标题或提示词（如：东京铁塔夜景）。");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");
    setStatusMsg("正在保存原图并把专属 3D 资产种上小岛...");

    try {
      const uploadedPhotos = [];
      for (const p of photos) {
        const fd = new FormData();
        fd.append("file", p.file);
        const upRes = await fetch("/api/upload", { method: "POST", body: fd });
        if (!upRes.ok) throw new Error("Upload failed");
        const upData = await upRes.json();
        uploadedPhotos.push({
          id: p.id,
          url: upData.url,
          exif: p.exifText,
        });
      }

      const customAsset = {
        kind: finalKind,
        label: `${kindMeta.label} · ${title.trim().slice(0, 8)}`,
        primaryColor: finalColors[0],
        secondaryColor: finalColors[1],
        accentColor: finalColors[2],
        reason: autoPlan.customAsset.reason,
      };

      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          location: location.trim() || autoPlan.inferredLocation,
          date: date.trim() || new Date().toISOString().slice(0, 7).replace("-", "."),
          lat,
          lng,
          biome: finalBiome,
          trait: kindMeta.trait,
          regionStyle: autoPlan.regionStyle,
          landmarkSprite: autoPlan.landmarkSprite,
          customAsset,
          note: note.trim(),
          photos: uploadedPhotos,
        }),
      });

      if (!res.ok) throw new Error("Save trip failed");
      const data = await res.json();
      onTripCreated(data.trip, data.trips);
      handleClose();
    } catch (err) {
      console.error(err);
      setErrorMsg("保存失败，请重试。");
    } finally {
      setSubmitting(false);
      setStatusMsg("");
    }
  };

  const hasPreviewReady = photos.length > 0 || title.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-md flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white/90 backdrop-blur-2xl border border-white/75 shadow-[0_24px_80px_rgba(15,23,42,0.32)] overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal Frosted Header */}
        <div className="px-5 py-4 border-b border-slate-900/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-2xl bg-amber-400/20 text-amber-600 flex items-center justify-center">
              <Wand2 className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                上传照片 · 自动生成 3D 黏土资产
              </h2>
              <p className="text-[11px] text-slate-500">
                只需「传照片 + 写标题」，自动提取配色生成专属 3D 模型并触发小岛升级
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-full bg-slate-900/5 hover:bg-slate-900/15 text-slate-600 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
          {/* STEP 1: Drop 1-2 Original Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                1. 选 1–2 张原图（支持 Apple HEIC / JPG / PNG）
              </span>
              {photos.length > 0 && (
                <span className="text-[11px] text-emerald-600 font-medium inline-flex items-center gap-1">
                  <Check className="w-3 h-3" /> 已自动读取色彩与 EXIF
                </span>
              )}
            </div>

            {photos.length < 2 && (
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300/90 hover:border-amber-400 hover:bg-amber-50/40 rounded-2xl py-5 px-4 cursor-pointer transition bg-white/60">
                <Upload className="w-5 h-5 text-slate-400 mb-1.5" />
                <span className="text-xs font-semibold text-slate-700">
                  点击或拖入旅行照片
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5">
                  纯净原图展示，绝不加滤镜
                </span>
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
              </label>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5">
                {photos.map((p) => (
                  <div
                    key={p.id}
                    className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[4/3] border border-white/60 shadow-sm"
                  >
                    <img
                      src={p.previewUrl}
                      alt="preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(p.id)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 text-white hover:bg-black/80 transition"
                    >
                      <X className="w-3 h-3" />
                    </button>
                    {p.exifText && (
                      <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/55 backdrop-blur-sm text-[10px] font-mono text-white/90 truncate">
                        {p.exifText}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* STEP 2: Single Title / Prompt Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              2. 标题 / 画面提示词
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：东京涩谷摩天轮夜景、阿勒泰森林露营、圣托里尼看海..."
              className="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white/85 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/70 focus:border-amber-400 transition"
            />
            {!title && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {["冰岛火山温泉", "新天鹅堡童话古堡", "阿勒泰森林露营", "东京晴空塔夜景"].map(
                  (sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setTitle(sample)}
                      className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 hover:bg-amber-100 text-slate-600 hover:text-amber-900 transition"
                    >
                      + {sample}
                    </button>
                  )
                )}
              </div>
            )}
          </div>

          {/* INTERACTIVE LIVE 3D ASSET GENERATION & LOGICAL UPGRADE PREVIEW */}
          {hasPreviewReady && (
            <div className="rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/90 via-white/90 to-sky-50/80 p-3.5 space-y-3 shadow-xs">
              {/* Top Live 3D Spinning Clay Turntable Preview + Randomize */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MiniAssetPreview3D
                    recipe={{
                      kind: finalKind,
                      label: kindMeta.label,
                      primaryColor: finalColors[0],
                      secondaryColor: finalColors[1],
                      accentColor: finalColors[2],
                    }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        {kindMeta.icon} {kindMeta.label}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-400/25 text-amber-900 font-semibold">
                        实时 3D 预览
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold">
                        {traitMeta.icon} {traitMeta.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                      {autoPlan.customAsset.reason} · {kindMeta.desc}
                    </p>
                    <button
                      type="button"
                      onClick={cycleAssetKind}
                      className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-amber-100 border border-slate-200 text-[11px] font-medium text-slate-700 transition"
                      title="切换其他 3D 黏土资产造型"
                    >
                      <Shuffle className="w-3 h-3" />
                      <span>换一款 3D 造型</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Interactive Photo-Extracted 3-Color Clay Palette */}
              <div className="flex items-center justify-between gap-2 bg-white/75 rounded-xl px-3 py-2 border border-white/80">
                <span className="text-[11px] font-medium text-slate-600">
                  🎨 从照片提取的黏土配色（可点色块微调）
                </span>
                <div className="flex items-center gap-1.5">
                  {finalColors.map((hex, idx) => (
                    <label
                      key={idx}
                      className="w-6 h-6 rounded-full border-2 border-white shadow-sm cursor-pointer overflow-hidden relative"
                      style={{ backgroundColor: hex }}
                      title={`微调配色 ${idx + 1}: ${hex}`}
                    >
                      <input
                        type="color"
                        value={hex}
                        onChange={(e) => {
                          const next: [string, string, string] = [...finalColors];
                          next[idx] = e.target.value;
                          setOverrideColors(next);
                        }}
                        className="opacity-0 absolute inset-0 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* Interactive 1-Click 3D Model Shape Picker (clean wrap, zero ugly scrollbar!) */}
              <div className="flex flex-wrap items-center gap-1.5">
                {ASSET_KIND_CATALOG.map((item) => {
                  const active = item.kind === finalKind;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => {
                        setOverrideKind(item.kind);
                        setOverrideBiome(item.defaultBiome);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] whitespace-nowrap transition shrink-0 ${
                        active
                          ? "bg-slate-900 text-white font-semibold shadow-xs"
                          : "bg-white/80 hover:bg-white text-slate-700 border border-slate-200/80"
                      }`}
                    >
                      <span>{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Logical Upgrade Preview Box + Biome Pills */}
              <div className="rounded-xl bg-emerald-50/85 border border-emerald-200/80 px-3 py-2.5 space-y-2">
                <div className="flex items-start gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <div className="font-bold text-emerald-950">
                      {finalUpgrade.summary}
                    </div>
                    <div className="text-[11px] text-emerald-800/85">
                      {finalUpgrade.detail}
                    </div>
                  </div>
                </div>

                {/* Quick Biome Adjust Row */}
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-[10px] text-emerald-800/70 mr-1">落地区域:</span>
                  {BIOME_ORDER.map((b) => {
                    const bm = BIOMES[b];
                    const active = finalBiome === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setOverrideBiome(b)}
                        className={`px-2 py-0.5 rounded-full text-[10px] transition ${
                          active
                            ? "bg-emerald-600 text-white font-semibold"
                            : "bg-white/80 text-slate-600 hover:bg-white"
                        }`}
                      >
                        {bm.icon} {bm.short.slice(0, 2)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Optional Details Collapse (Date / Location / Note — Hidden by Default!) */}
          <div>
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 transition"
            >
              {showMore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>
                可选补充（日期：{date}
                {location ? ` · ${location}` : ""} · 随笔）
              </span>
            </button>

            {showMore && (
              <div className="mt-2.5 grid grid-cols-2 gap-2.5 p-3 rounded-2xl bg-slate-50/90 border border-slate-200/70">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    地点
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={autoPlan.inferredLocation}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    年份月份（决定种在哪一年岛）
                  </label>
                  <input
                    type="text"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="2025.10"
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono text-slate-900"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    一句旅行随笔
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="记下那一刻的光线、声音或心情..."
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {statusMsg && (
            <div className="flex items-center gap-2 text-xs text-sky-700 bg-sky-50 px-3 py-2 rounded-xl">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-rose-600 bg-rose-50 px-3 py-2 rounded-xl">
              {errorMsg}
            </div>
          )}
          </div>

          {/* Sticky Footer CTA (always visible without scrolling!) */}
          <div className="px-5 py-3.5 border-t border-slate-900/10 bg-white/85 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-full text-xs text-slate-600 hover:bg-slate-100 transition"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting || parsing || photos.length === 0}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-45 shadow-md transition"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>生成 3D 资产并种上小岛</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
