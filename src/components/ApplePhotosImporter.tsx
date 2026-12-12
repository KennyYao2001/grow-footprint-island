"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import exifr from "exifr";
import {
  BIOMES,
  BIOME_ORDER,
  BiomeType,
  FootprintTrip,
  TRAIT_META,
  TravelTrait,
} from "@/types/footprint";
import {
  describeLogicalUpgrade,
  extractPhotoVisualSignals,
  PhotoVisualSignals,
} from "@/lib/photoAssetGenerator";
import { AiAssetBlueprint } from "@/lib/aiAssetArchitect";
import type { AiProviderId, AntigravityCoSculptDraft } from "@/types/aiStudio";
import {
  Upload,
  X,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Send,
  Check,
  Wand2,
  RefreshCw,
  SlidersHorizontal,
  Radio,
} from "lucide-react";
import MiniAssetPreview3D from "./MiniAssetPreview3D";

interface PendingPhoto {
  id: string;
  file: File;
  previewUrl: string;
  exifText?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface ApplePhotosImporterProps {
  open: boolean;
  defaultBiome?: BiomeType;
  activeYear: string;
  existingYearTrips: FootprintTrip[];
  initialDraft?: AntigravityCoSculptDraft | null;
  onDraftConsumed?: () => void;
  onClose: () => void;
  onTripCreated: (trip: FootprintTrip, allTrips: FootprintTrip[]) => void;
}

const PROVIDER_META: Record<
  AiProviderId,
  { label: string; badge: string; defaultModel: string; placeholderKey: string; presets: string[] }
> = {
  auto: {
    label: "自动优选",
    badge: "✨ 自动",
    defaultModel: "",
    placeholderKey: "填入任意 Claude / Gemini / OpenAI / OpenRouter Key（自动识别）",
    presets: [],
  },
  claude: {
    label: "Claude",
    badge: "🟣 Claude",
    defaultModel: "claude-sonnet-4-5-20250929",
    placeholderKey: "sk-ant-...",
    presets: ["claude-sonnet-4-5-20250929", "claude-3-7-sonnet-latest"],
  },
  gemini: {
    label: "Gemini Pro",
    badge: "🔵 Gemini",
    defaultModel: "gemini-2.5-pro",
    placeholderKey: "AIza...",
    presets: ["gemini-2.5-pro", "gemini-2.5-flash"],
  },
  openai: {
    label: "OpenAI",
    badge: "🟢 OpenAI",
    defaultModel: "gpt-4.1",
    placeholderKey: "sk-...",
    presets: ["gpt-4.1", "gpt-4o"],
  },
  openrouter: {
    label: "OpenRouter / 兼容",
    badge: "🟠 OpenRouter",
    defaultModel: "anthropic/claude-sonnet-4",
    placeholderKey: "sk-or-v1-... 或任意兼容 Key",
    presets: ["anthropic/claude-sonnet-4", "google/gemini-2.5-pro", "openai/gpt-4.1", "deepseek/deepseek-chat"],
  },
};

/** Downscale primary photo into a compact JPEG data URL for optional multimodal Vision AI */
async function createCompactPhotoDataUrl(blobUrl: string): Promise<string | undefined> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = blobUrl;
    });
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.78);
  } catch {
    return undefined;
  }
}

export default function ApplePhotosImporter({
  open,
  defaultBiome,
  activeYear,
  existingYearTrips,
  initialDraft,
  onDraftConsumed,
  onClose,
  onTripCreated,
}: ApplePhotosImporterProps) {
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const [draftPhotoUrl, setDraftPhotoUrl] = useState<string | undefined>(undefined);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState("");
  const [visual, setVisual] = useState<PhotoVisualSignals | null>(null);

  // Auto-inferred EXIF metadata
  const curMonth = String(new Date().getMonth() + 1).padStart(2, "0");
  const defaultYearMonth = /^demo/i.test(activeYear)
    ? `${activeYear} · ${curMonth}`
    : `${activeYear}.${curMonth}`;
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(defaultYearMonth);
  const [lat, setLat] = useState<number | undefined>(undefined);
  const [lng, setLng] = useState<number | undefined>(undefined);
  const [note, setNote] = useState("");
  const [showMore, setShowMore] = useState(false);

  // Live AI-generated 3D Asset Blueprint & Multi-Turn Iteration Chat!
  const [blueprint, setBlueprint] = useState<AiAssetBlueprint | null>(null);
  const [overrideBiome, setOverrideBiome] = useState<BiomeType | null>(null);
  const [overrideTrait, setOverrideTrait] = useState<TravelTrait | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [apiWarning, setApiWarning] = useState("");

  // Multi-Provider Top-Tier LLM Settings (Claude / Gemini 2.5 Pro / GPT-4.1 / OpenRouter)
  const [showModelBox, setShowModelBox] = useState(false);
  const [provider, setProvider] = useState<AiProviderId>("auto");
  const [modelName, setModelName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [serverProviders, setServerProviders] = useState<Record<string, boolean>>({});

  // Antigravity Live Co-Sculptor Draft Sync State!
  const [syncedDraftVer, setSyncedDraftVer] = useState<number>(0);
  const [liveSyncPulse, setLiveSyncPulse] = useState<string>("");
  const lastDraftTimestampRef = useRef<number>(0);

  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedProv = window.localStorage.getItem("grow_ai_provider") as AiProviderId | null;
      const savedModel = window.localStorage.getItem("grow_ai_model");
      const savedKey =
        window.localStorage.getItem("grow_ai_key") ||
        window.localStorage.getItem("grow_island_gemini_key");
      const savedBase = window.localStorage.getItem("grow_ai_base_url");
      if (savedProv && PROVIDER_META[savedProv]) setProvider(savedProv);
      if (savedModel) setModelName(savedModel);
      if (savedKey) setApiKey(savedKey);
      if (savedBase) setBaseUrl(savedBase);
    }
    fetch("/api/ai-asset")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.configuredProviders) setServerProviders(d.configuredProviders);
      })
      .catch(() => {});
  }, []);

  const applyAntigravityDraft = (draft: AntigravityCoSculptDraft, announce = true) => {
    lastDraftTimestampRef.current = draft.updatedAt;
    setSyncedDraftVer(draft.version);
    setBlueprint({
      ...draft.blueprint,
      engine: draft.blueprint.engine || "antigravity",
      modelUsed: draft.blueprint.modelUsed || "Antigravity Co-Sculptor",
    });
    setOverrideBiome(null);
    setOverrideTrait(null);
    setApiWarning("");
    if (draft.title || draft.prompt) setTitle(draft.title || draft.prompt);
    if (draft.location || draft.blueprint.inferredLocation) {
      setLocation(draft.location || draft.blueprint.inferredLocation);
    }
    if (draft.photoUrl) setDraftPhotoUrl(draft.photoUrl);
    if (draft.note) setNote(draft.note);
    setChatMessages(
      (draft.history && draft.history.length > 0
        ? draft.history
        : [{ role: "assistant" as const, text: draft.blueprint.aiReply }]
      ).map((m, idx) => ({
        id: `ag-${draft.version}-${idx}`,
        role: m.role,
        text: m.text,
      }))
    );
    if (announce) {
      setLiveSyncPulse(`✨ 已实时同步 Antigravity 雕塑 v${draft.version}`);
      setTimeout(() => setLiveSyncPulse(""), 4500);
    }
  };

  // Load initialDraft immediately when opened via the Antigravity Live Sync pill
  useEffect(() => {
    if (open && initialDraft && initialDraft.updatedAt !== lastDraftTimestampRef.current) {
      applyAntigravityDraft(initialDraft, true);
    }
  }, [open, initialDraft]);

  // Real-time 2-second Live Sync watcher while the studio modal is open!
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const pollDraft = async () => {
      try {
        const res = await fetch("/api/ai-asset/draft", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const draft = data.draft as AntigravityCoSculptDraft | null;
        if (draft && draft.updatedAt > lastDraftTimestampRef.current) {
          applyAntigravityDraft(draft, true);
        }
      } catch {
        // Ignore transient poll errors
      }
    };
    const timer = setInterval(pollDraft, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setDate(
        /^demo/i.test(activeYear)
          ? `${activeYear} · ${String(new Date().getMonth() + 1).padStart(2, "0")}`
          : `${activeYear}.${String(new Date().getMonth() + 1).padStart(2, "0")}`
      );
      setOverrideBiome(defaultBiome ?? null);
      setOverrideTrait(null);
      setErrorMsg("");
    }
  }, [open, defaultBiome, activeYear]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, generating]);

  const finalBiome: BiomeType = overrideBiome ?? blueprint?.biome ?? defaultBiome ?? "heritage";
  const finalTrait: TravelTrait = overrideTrait ?? blueprint?.trait ?? "culture";
  const traitMeta = TRAIT_META[finalTrait];

  const finalUpgrade = useMemo(
    () => describeLogicalUpgrade(finalBiome, existingYearTrips, finalTrait),
    [finalBiome, existingYearTrips, finalTrait]
  );

  if (!open) return null;

  const resetForm = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPhotos([]);
    setDraftPhotoUrl(undefined);
    setPhotoDataUrl(undefined);
    setTitle("");
    setVisual(null);
    setLocation("");
    setDate(defaultYearMonth);
    setLat(undefined);
    setLng(undefined);
    setNote("");
    setShowMore(false);
    setBlueprint(null);
    setOverrideBiome(null);
    setOverrideTrait(null);
    setChatMessages([]);
    setChatInput("");
    setApiWarning("");
    setSyncedDraftVer(0);
    lastDraftTimestampRef.current = 0;
    setStatusMsg("");
    setErrorMsg("");
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const callAiGenerate = async (promptOverride?: string, photoUrlOverride?: string, visualOverride?: PhotoVisualSignals | null) => {
    const promptText = (promptOverride ?? title).trim();
    if (!promptText && !photoUrlOverride && !photoDataUrl) {
      setErrorMsg("请先输入地标标题/提示词（例如：美国总统山）或上传旅行照片。");
      return;
    }
    setGenerating(true);
    setErrorMsg("");
    try {
      const v = visualOverride !== undefined ? visualOverride : visual;
      const res = await fetch("/api/ai-asset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptText || "旅行纪念微缩建筑",
          photoDataUrl: photoUrlOverride ?? photoDataUrl,
          photoColors: v ? [v.primaryColor, v.secondaryColor, v.accentColor] : undefined,
          provider,
          model: modelName.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          baseUrl: baseUrl.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("AI generation failed");
      const data = await res.json();
      const bp = data.blueprint as AiAssetBlueprint;
      setBlueprint(bp);
      setApiWarning(data.warning || "");
      setOverrideBiome(null);
      setOverrideTrait(null);
      if (!location && bp.inferredLocation) {
        setLocation(bp.inferredLocation);
      }
      setChatMessages([
        {
          id: `ai-${Date.now()}`,
          role: "assistant",
          text: bp.aiReply,
        },
      ]);
    } catch (err) {
      console.error(err);
      setErrorMsg("AI 生成失败，请稍后重试。");
    } finally {
      setGenerating(false);
    }
  };

  const handleSendIteration = async (instructionText?: string) => {
    const instr = (instructionText ?? chatInput).trim();
    if (!instr || !blueprint || generating) return;

    setChatInput("");
    setChatMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: instr },
    ]);
    setGenerating(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/ai-asset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: title.trim() || blueprint.name,
          photoDataUrl,
          photoColors: visual ? [visual.primaryColor, visual.secondaryColor, visual.accentColor] : undefined,
          currentBlueprint: blueprint,
          iterationInstruction: instr,
          history: chatMessages.map((m) => ({ role: m.role, text: m.text })),
          provider,
          model: modelName.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          baseUrl: baseUrl.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("Iteration failed");
      const data = await res.json();
      const nextBp = data.blueprint as AiAssetBlueprint;
      setBlueprint(nextBp);
      setApiWarning(data.warning || "");
      // Sync biome/trait if AI changed them per user's chat instruction
      if (nextBp.biome !== blueprint.biome) setOverrideBiome(null);
      if (nextBp.trait !== blueprint.trait) setOverrideTrait(null);
      setChatMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: nextBp.aiReply },
      ]);
    } catch (err) {
      console.error(err);
      setChatMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "assistant", text: "微调时遇到一点小问题，请再试一次~" },
      ]);
    } finally {
      setGenerating(false);
    }
  };

  const convertHeicIfNeeded = async (file: File): Promise<File> => {
    const isHeic =
      file.type === "image/heic" ||
      file.type === "image/heif" ||
      /\.(heic|heif)$/i.test(file.name);
    if (!isHeic) return file;

    setStatusMsg("正在用 Apple 原生引擎无损转换 iPhone HEIC 原图...");
    const newName = file.name.replace(/\.(heic|heif)$/i, ".jpg");

    // 1. Prefer native macOS CoreImage conversion via `/api/upload?convert=jpeg`:
    //    Supports 100% of iOS 17/18 24MP/48MP Display P3 & HDR HEICs that break browser `heic2any` WASM!
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload?convert=jpeg", {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        const jpegBlob = await res.blob();
        if (jpegBlob.size > 0) {
          return new File([jpegBlob], newName, { type: "image/jpeg" });
        }
      }
    } catch {
      // Fall through to browser WASM fallback
    }

    // 2. Fallback: client-side `heic2any` WASM (for non-macOS hosts)
    const heic2any = (await import("heic2any")).default;
    const converted = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.9,
    });
    const blob = Array.isArray(converted) ? converted[0] : converted;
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

  /**
   * Pure lossless-color Ultra-HD downscaler (ZERO filters / ZERO color edits).
   * Keeps full 4K/Retina sharpness (max 3200px edge, JPEG 0.94) and skips re-encoding
   * altogether for photos <= 3.5 MB so there is NEVER blurry double-compression!
   */
  const optimizePhotoForWeb = async (file: File): Promise<File> => {
    const MAX_EDGE = 3200;
    const SIZE_THRESHOLD = 3_500_000; // 3.5 MB
    if (file.type === "image/gif" || file.type === "image/svg+xml") return file;

    try {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);

      const { naturalWidth: w, naturalHeight: h } = img;
      const longest = Math.max(w, h);
      if (longest <= MAX_EDGE && file.size <= SIZE_THRESHOLD) {
        return file;
      }

      const scale = longest > MAX_EDGE ? MAX_EDGE / longest : 1;
      const outW = Math.max(1, Math.round(w * scale));
      const outH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      // Pure bilinear/bicubic downscale only — strictly NO CSS/canvas filters!
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, outW, outH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.94)
      );
      if (!blob || blob.size >= file.size) return file;

      const nextName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
      return new File([blob], nextName, { type: "image/jpeg" });
    } catch {
      return file;
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg("");
    setParsing(true);
    setStatusMsg("正在读取原图色彩与 EXIF...");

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
            // Do NOT overwrite trip year/date from photo EXIF (camera clocks can be wrong);
            // keep the active island year unless the user manually edits the date input!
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

      if (merged[0]) {
        const [signals, compactUrl] = await Promise.all([
          extractPhotoVisualSignals(merged[0].previewUrl),
          createCompactPhotoDataUrl(merged[0].previewUrl),
        ]);
        setVisual(signals);
        setPhotoDataUrl(compactUrl);
        setStatusMsg("");
        // Auto-generate initial AI 3D model immediately if title is already typed or photo uploaded!
        if (title.trim() || !blueprint) {
          callAiGenerate(title.trim() || location || "旅行记忆微缩地标", compactUrl, signals);
        }
      } else {
        setStatusMsg("");
      }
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
    if (next.length === 0) {
      setVisual(null);
      setPhotoDataUrl(undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (photos.length === 0 && !draftPhotoUrl) {
      setErrorMsg("请先选入 1–2 张旅行原图，再将 AI 模型种上小岛。");
      return;
    }
    if (!title.trim()) {
      setErrorMsg("请写一个简短地标标题或提示词（如：美国总统山）。");
      return;
    }

    setSubmitting(true);
    setErrorMsg("");
    setStatusMsg("正在保存无损原图并把专属 AI 3D 模型种上小岛...");

    try {
      // Ensure we have an AI blueprint even if user clicked submit directly!
      let activeBp = blueprint;
      if (!activeBp) {
        const genRes = await fetch("/api/ai-asset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: title.trim(),
            photoDataUrl,
            photoColors: visual ? [visual.primaryColor, visual.secondaryColor, visual.accentColor] : undefined,
            provider,
            model: modelName.trim() || undefined,
            apiKey: apiKey.trim() || undefined,
            baseUrl: baseUrl.trim() || undefined,
          }),
        });
        if (genRes.ok) {
          const genData = await genRes.json();
          activeBp = genData.blueprint as AiAssetBlueprint;
        }
      }

      const uploadedPhotos = [];
      for (const p of photos) {
        const webFile = await optimizePhotoForWeb(p.file);
        const fd = new FormData();
        fd.append("file", webFile);
        const upRes = await fetch("/api/upload", { method: "POST", body: fd });
        if (!upRes.ok) throw new Error("Upload failed");
        const upData = await upRes.json();
        uploadedPhotos.push({
          id: p.id,
          url: upData.url,
          exif: p.exifText,
        });
      }
      if (uploadedPhotos.length === 0 && draftPhotoUrl) {
        uploadedPhotos.push({
          id: `ph-ag-${Date.now()}`,
          url: draftPhotoUrl,
          exif: "Antigravity Co-Sculptor",
        });
      }

      const chosenBiome = overrideBiome ?? activeBp?.biome ?? finalBiome;
      const chosenTrait = overrideTrait ?? activeBp?.trait ?? finalTrait;

      const customAsset = {
        kind: activeBp?.fallbackKind || "pagoda-eave",
        label: activeBp?.name || title.trim().slice(0, 10),
        primaryColor: activeBp?.primaryColor || visual?.primaryColor || "#38bdf8",
        secondaryColor: activeBp?.secondaryColor || visual?.secondaryColor || "#f8fafc",
        accentColor: activeBp?.accentColor || visual?.accentColor || "#f59e0b",
        reason: activeBp?.upgradeReason,
        aiParts: activeBp?.parts,
        aiSummary: activeBp?.aiReply,
      };

      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          location: location.trim() || activeBp?.inferredLocation || title.trim(),
          date: date.trim() || defaultYearMonth,
          lat,
          lng,
          biome: chosenBiome,
          trait: chosenTrait,
          customAsset,
          note: note.trim(),
          photos: uploadedPhotos,
        }),
      });

      if (!res.ok) throw new Error("Save trip failed");
      const data = await res.json();
      if (syncedDraftVer > 0) {
        fetch("/api/ai-asset/draft", { method: "DELETE" }).catch(() => {});
        onDraftConsumed?.();
      }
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

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-4xl rounded-3xl bg-[#fffef7] border-2 border-[#2b1f16] shadow-[0_8px_0_#2b1f16] overflow-hidden max-h-[92vh] flex flex-col text-[#2b1f16]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Classic EYEZMAZE Cream-Ink Header */}
        <div className="px-5 py-3.5 border-b-2 border-[#2b1f16]/15 bg-[#fff9e6] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#ffe44d] border-2 border-[#2b1f16] flex items-center justify-center shadow-[0_2px_0_#2b1f16]">
              <Wand2 className="w-4 h-4 text-[#2b1f16]" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#2b1f16]">
                AI 专属 3D 地标工坊 · 传照片 / 写提示词 · 对话迭代
              </h2>
              <p className="text-[11px] text-[#6d5947]">
                输入任意世界地标（如美国总统山、悉尼歌剧院）→ AI 现场雕刻 3D 模型并智能匹配岛屿升级类别
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await fetch("/api/ai-asset/draft", { cache: "no-store" });
                  const data = await res.json();
                  if (data.draft) {
                    applyAntigravityDraft(data.draft, true);
                  } else {
                    setLiveSyncPulse("📡 实时监听中：在 Antigravity 对话中发图或描述，雕件会自动出现");
                    setTimeout(() => setLiveSyncPulse(""), 4000);
                  }
                } catch {}
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-violet-400 bg-violet-50 hover:bg-violet-100 text-violet-900 text-[11px] font-bold transition"
              title="路线 C：实时同步 Antigravity 联合雕刻的 3D 雕塑草稿，随时查看并继续迭代"
            >
              <Radio className="w-3 h-3 text-violet-600 animate-pulse" />
              <span className="hidden sm:inline">
                {syncedDraftVer > 0 ? `Antigravity v${syncedDraftVer}` : "Antigravity 同步"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowModelBox((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition ${
                apiKey || Object.values(serverProviders).some(Boolean)
                  ? "bg-emerald-100 border-emerald-500 text-emerald-900"
                  : "bg-white border-[#d8cbb4] text-[#6d5947] hover:bg-[#f4eedd]"
              }`}
              title="路线 A：切换 Claude / Gemini 2.5 Pro / OpenAI GPT-4.1 / OpenRouter 等强推理多模态大模型"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span className="hidden sm:inline">
                {provider !== "auto"
                  ? PROVIDER_META[provider].badge
                  : apiKey || Object.values(serverProviders).some(Boolean)
                  ? "强模型已连接"
                  : "切换大模型"}
              </span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-xl bg-white hover:bg-[#f4eedd] border border-[#2b1f16]/25 text-[#2b1f16] transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Route A: Multi-Provider Top-Tier LLM Settings Drawer (Claude / Gemini 2.5 Pro / GPT-4.1 / OpenRouter) */}
        {showModelBox && (
          <div className="px-5 py-3 bg-[#f8f3e6] border-b-2 border-[#2b1f16]/15 space-y-2.5 text-xs shrink-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-extrabold text-[#2b1f16]">大模型引擎：</span>
                {(["auto", "claude", "gemini", "openai", "openrouter"] as AiProviderId[]).map((pid) => {
                  const active = provider === pid;
                  const envReady = pid !== "auto" && serverProviders[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        setProvider(pid);
                        const defM = PROVIDER_META[pid].defaultModel;
                        setModelName(defM);
                        if (typeof window !== "undefined") {
                          window.localStorage.setItem("grow_ai_provider", pid);
                          window.localStorage.setItem("grow_ai_model", defM);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold transition ${
                        active
                          ? "bg-[#ffe44d] text-[#2b1f16] border-[#2b1f16]"
                          : "bg-white text-[#6d5947] border-[#d8cbb4] hover:bg-[#fff9e6]"
                      }`}
                    >
                      {PROVIDER_META[pid].badge}
                      {envReady ? " ✅" : ""}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setShowModelBox(false)}
                className="px-2.5 py-1 rounded-xl bg-[#2b1f16] text-white text-[11px] font-bold"
              >
                完成
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-5 flex flex-col gap-1">
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem("grow_ai_key", e.target.value);
                    }
                  }}
                  placeholder={PROVIDER_META[provider].placeholderKey}
                  className="px-3 py-1.5 rounded-xl border border-[#cbbda3] bg-white text-xs text-[#2b1f16] focus:outline-none focus:border-[#2b1f16]"
                />
              </div>
              <div className="sm:col-span-4 flex flex-col gap-1">
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => {
                    setModelName(e.target.value);
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem("grow_ai_model", e.target.value);
                    }
                  }}
                  placeholder={PROVIDER_META[provider].defaultModel || "默认：claude-sonnet-4-5 / gemini-2.5-pro"}
                  className="px-3 py-1.5 rounded-xl border border-[#cbbda3] bg-white text-xs text-[#2b1f16] focus:outline-none focus:border-[#2b1f16]"
                />
              </div>
              <div className="sm:col-span-3 flex flex-col gap-1">
                <input
                  type="text"
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem("grow_ai_base_url", e.target.value);
                    }
                  }}
                  placeholder="可选自定义 Base URL"
                  className="px-3 py-1.5 rounded-xl border border-[#cbbda3] bg-white text-xs text-[#2b1f16] focus:outline-none focus:border-[#2b1f16]"
                />
              </div>
            </div>

            {PROVIDER_META[provider].presets.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                <span className="font-bold text-[#7c6a58]">推荐模型：</span>
                {PROVIDER_META[provider].presets.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setModelName(m);
                      if (typeof window !== "undefined") window.localStorage.setItem("grow_ai_model", m);
                    }}
                    className={`px-2 py-0.5 rounded-full border font-semibold ${
                      modelName === m
                        ? "bg-[#9be632] border-[#2b1f16] text-[#2b1f16]"
                        : "bg-white border-[#d8cbb4] text-[#574232] hover:bg-[#fff9e6]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
            <p className="text-[10px] text-[#7c6a58]">
              💡 Key 仅存本地浏览器（或直接写入项目 <code className="px-1 rounded bg-white">.env.local</code> 的 <code className="px-1 rounded bg-white">ANTHROPIC_API_KEY</code> / <code className="px-1 rounded bg-white">GEMINI_API_KEY</code> / <code className="px-1 rounded bg-white">OPENAI_API_KEY</code> / <code className="px-1 rounded bg-white">OPENROUTER_API_KEY</code>）。也可直接用 <strong>路线 C</strong>：在 Antigravity 聊天框发图/提需求，这里会自动 2 秒内实时同步 3D 模型！
            </p>
          </div>
        )}

        {/* Live Antigravity Co-Sculptor Sync Toast */}
        {liveSyncPulse && (
          <div className="px-5 py-1.5 bg-violet-100 border-b border-violet-300 text-[11px] font-extrabold text-violet-900 flex items-center justify-between shrink-0">
            <span>{liveSyncPulse}</span>
            <span className="text-[10px] font-semibold text-violet-700">支持在聊天框继续提修改意见，右侧 360° 画面实时刷新</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-4 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* LEFT COLUMN (5 cols): Photo Upload + Prompt Input + Optional EXIF */}
            <div className="md:col-span-5 space-y-3.5 flex flex-col">
              {/* Step 1: Pure Original Photos */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#2b1f16]">
                    1. 选 1–2 张旅行原图（无滤镜）
                  </span>
                  {photos.length > 0 && (
                    <span className="text-[11px] text-emerald-700 font-bold inline-flex items-center gap-0.5">
                      <Check className="w-3 h-3" /> 已读取色彩
                    </span>
                  )}
                </div>

                {photos.length < 2 && (
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#c9baa0] hover:border-[#2b1f16] hover:bg-[#fff9dc] rounded-2xl py-4 px-3 cursor-pointer transition bg-white">
                    <Upload className="w-5 h-5 text-[#8a755e] mb-1" />
                    <span className="text-xs font-bold text-[#2b1f16]">
                      点击或拖入照片（HEIC / JPG / PNG）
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
                  <div className="grid grid-cols-2 gap-2">
                    {photos.map((p) => (
                      <div
                        key={p.id}
                        className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-[4/3] border-2 border-[#2b1f16]"
                      >
                        <img
                          src={p.previewUrl}
                          alt="preview"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removePhoto(p.id)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/65 text-white hover:bg-black/85 transition"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 2: Prompt Input + Trigger AI Generation */}
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-[#2b1f16]">
                  2. 地标名称 / 画面提示词
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        callAiGenerate();
                      }
                    }}
                    placeholder="例如：美国总统山、悉尼歌剧院、罗马斗兽场..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border-2 border-[#2b1f16] bg-white text-xs font-semibold text-[#2b1f16] placeholder:text-[#a69580] focus:outline-none focus:ring-2 focus:ring-[#ffe44d]"
                  />
                  <button
                    type="button"
                    onClick={() => callAiGenerate()}
                    disabled={generating || (!title.trim() && !photoDataUrl)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#ffe44d] hover:bg-[#ffd824] disabled:opacity-45 border-2 border-[#2b1f16] text-xs font-extrabold text-[#2b1f16] shadow-[0_2px_0_#2b1f16] active:translate-y-[1px] active:shadow-none transition shrink-0"
                  >
                    {generating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{blueprint ? "重新生成" : "AI 生成"}</span>
                  </button>
                </div>

                {/* Quick Example Prompts (Showcase true open-ended AI sculpting!) */}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {["美国总统山", "悉尼歌剧院", "罗马斗兽场", "上海东方明珠", "泰姬陵"].map(
                    (sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          setTitle(sample);
                          callAiGenerate(sample);
                        }}
                        className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#f4eedd] hover:bg-[#ffe44d] border border-[#2b1f16]/30 text-[#2b1f16] transition"
                      >
                        ✨ {sample}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Optional EXIF / Location / Note */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowMore((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6d5947] hover:text-[#2b1f16] transition"
                >
                  {showMore ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  <span>
                    可选补充（日期：{date}
                    {location ? ` · ${location}` : ""} · 随笔）
                  </span>
                </button>

                {showMore && (
                  <div className="mt-2 grid grid-cols-2 gap-2 p-2.5 rounded-2xl bg-[#f8f3e6] border border-[#dfd3bc]">
                    <div>
                      <label className="block text-[10px] font-bold text-[#6d5947] mb-0.5">地点</label>
                      <input
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder={blueprint?.inferredLocation || "自动识别"}
                        className="w-full px-2.5 py-1.5 rounded-xl border border-[#cbbda3] bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-[#6d5947] mb-0.5">年份月份</label>
                      <input
                        type="text"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        placeholder="2025.10"
                        className="w-full px-2.5 py-1.5 rounded-xl border border-[#cbbda3] bg-white text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] font-bold text-[#6d5947] mb-0.5">旅行随笔</label>
                      <input
                        type="text"
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="记下那一刻的光线或心情..."
                        className="w-full px-2.5 py-1.5 rounded-xl border border-[#cbbda3] bg-white text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              {statusMsg && (
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 px-3 py-2 rounded-xl">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}

              {errorMsg && (
                <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN (7 cols): Live 3D AI Turntable + AI Upgrade Category + Multi-Turn Iteration Chat */}
            <div className="md:col-span-7 flex flex-col gap-3 rounded-2xl bg-[#f8f3e6] border-2 border-[#2b1f16] p-3.5">
              {blueprint ? (
                <>
                  {/* Top Row: Live 360° EYEZMAZE 3D Preview + AI Upgrade Category Reasoning */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
                    <div className="sm:col-span-6 relative h-[225px] sm:h-auto sm:min-h-[225px]">
                      <MiniAssetPreview3D
                        recipe={{
                          kind: blueprint.fallbackKind,
                          label: blueprint.name,
                          primaryColor: blueprint.primaryColor,
                          secondaryColor: blueprint.secondaryColor,
                          accentColor: blueprint.accentColor,
                          aiParts: blueprint.parts,
                        }}
                        className="w-full h-full min-h-[225px]"
                      />
                      <div className="absolute top-2 left-2 max-w-[90%] truncate px-2 py-0.5 rounded-full bg-[#fffef7]/95 border border-[#2b1f16] text-[10px] font-extrabold text-[#2b1f16]">
                        🎨 {blueprint.name}
                      </div>
                      <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-white/92 border border-[#2b1f16]/30 text-[10px] font-bold text-[#574232]">
                        {blueprint.engine === "antigravity"
                          ? `✨ Antigravity v${Math.max(1, syncedDraftVer)}`
                          : blueprint.engine === "claude"
                          ? `🟣 ${blueprint.modelUsed || "Claude"}`
                          : blueprint.engine === "gemini"
                          ? `🔵 ${blueprint.modelUsed || "Gemini Pro"}`
                          : blueprint.engine === "openai"
                          ? `🟢 ${blueprint.modelUsed || "GPT-4.1"}`
                          : blueprint.engine === "openrouter"
                          ? `🟠 ${blueprint.modelUsed || "OpenRouter"}`
                          : "⚙️ 本地引擎"}
                      </div>
                      <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/55 text-[10px] font-medium text-white">
                        360° · {blueprint.parts.length} 构件
                      </div>
                    </div>

                    {/* AI Predefined Upgrade Category Decision Card */}
                    <div className="sm:col-span-6 rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] p-3 flex flex-col justify-between gap-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <span className="text-[11px] font-extrabold text-[#2b1f16] inline-flex items-center gap-1 whitespace-nowrap">
                            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            AI 推荐升级类别
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#e0f2fe] border border-[#0284c7]/30 text-[#0369a1] whitespace-nowrap">
                            {traitMeta.icon} {traitMeta.label}
                          </span>
                        </div>

                        <p className="text-[11px] text-[#574232] leading-relaxed">
                          {blueprint.upgradeReason}
                        </p>

                        <div className="rounded-xl bg-[#ecfccb] border border-[#84cc16] px-2.5 py-1.5">
                          <div className="text-[11px] font-extrabold text-[#365314]">
                            {finalUpgrade.summary}
                          </div>
                        </div>
                      </div>

                      {/* Predefined 6-Biome Quick Adjust Pills */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-[#7c6a58]">
                          预定义升级区域（可手动改）：
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {BIOME_ORDER.map((b) => {
                            const bm = BIOMES[b];
                            const active = finalBiome === b;
                            return (
                              <button
                                key={b}
                                type="button"
                                onClick={() => setOverrideBiome(b)}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition ${
                                  active
                                    ? "bg-[#9be632] text-[#2b1f16] border-[#2b1f16]"
                                    : "bg-white text-[#6d5947] border-[#dfd3bc] hover:bg-[#f4eedd]"
                                }`}
                              >
                                {bm.icon} {bm.short.slice(0, 2)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Subtle Warning Banner if fallen back to local engine */}
                  {apiWarning && (
                    <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-[10px] font-semibold text-amber-900 flex items-center justify-between gap-2">
                      <span>⚠️ {apiWarning}</span>
                      <button
                        type="button"
                        onClick={() => setShowModelBox(true)}
                        className="shrink-0 underline font-extrabold text-amber-950"
                      >
                        配置强模型
                      </button>
                    </div>
                  )}

                  {/* Multi-Turn AI Iteration Chat Box */}
                  <div className="rounded-2xl bg-[#fffef7] border-2 border-[#2b1f16] p-2.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-extrabold text-[#2b1f16]">
                        💬 AI 雕塑师对话迭代（实时改 3D 模型）
                      </span>
                      <button
                        type="button"
                        onClick={() => callAiGenerate()}
                        disabled={generating}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-[#6d5947] hover:text-[#2b1f16]"
                      >
                        <RefreshCw className="w-3 h-3" /> 重置初版
                      </button>
                    </div>

                    {/* Chat History */}
                    <div className="max-h-[110px] overflow-y-auto space-y-1.5 px-1 pr-1.5">
                      {chatMessages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[88%] px-2.5 py-1.5 rounded-2xl text-[11px] leading-relaxed ${
                              m.role === "user"
                                ? "bg-[#2b1f16] text-white font-semibold"
                                : "bg-[#f4eedd] text-[#2b1f16] border border-[#e2d6be]"
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      ))}
                      {generating && (
                        <div className="flex justify-start">
                          <div className="px-2.5 py-1.5 rounded-2xl bg-[#fff5cc] border border-[#e6be4c] text-[11px] text-[#6b440a] inline-flex items-center gap-1.5">
                            <Loader2 className="w-3 h-3 animate-spin" /> AI 正在重新雕刻 3D 构件...
                          </div>
                        </div>
                      )}
                      <div ref={chatEndRef} />
                    </div>

                    {/* Quick Iteration Suggestion Chips */}
                    {blueprint.suggestions && blueprint.suggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1 px-0.5">
                        {blueprint.suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            disabled={generating}
                            onClick={() => handleSendIteration(sug)}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#fff5cc] hover:bg-[#ffe44d] border border-[#2b1f16]/30 text-[#2b1f16] transition"
                          >
                            + {sug}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Iteration Input Bar */}
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSendIteration();
                          }
                        }}
                        placeholder="告诉 AI 怎么改模型：如「加点山顶积雪」「屋顶改粉色」「多加几棵松树」「放到奇观区」..."
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-[#2b1f16]/40 bg-white text-xs text-[#2b1f16] placeholder:text-[#a69580] focus:outline-none focus:border-[#2b1f16]"
                      />
                      <button
                        type="button"
                        disabled={generating || !chatInput.trim()}
                        onClick={() => handleSendIteration()}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2b1f16] hover:bg-[#423022] disabled:opacity-40 text-white text-xs font-bold transition shrink-0"
                      >
                        <Send className="w-3 h-3" />
                        <span>修改</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex-1 min-h-[280px] flex flex-col items-center justify-center text-center px-6 py-8">
                  <div className="w-14 h-14 rounded-2xl bg-[#ffe44d] border-2 border-[#2b1f16] shadow-[0_3px_0_#2b1f16] flex items-center justify-center text-2xl mb-3">
                    🗿
                  </div>
                  <div className="text-sm font-extrabold text-[#2b1f16]">
                    输入任意地标或上传照片，AI 现场雕刻专属 3D 模型
                  </div>
                  <p className="text-xs text-[#6d5947] mt-1.5 max-w-sm leading-relaxed">
                    试试点左侧「✨ 美国总统山」或输入任何你想去过的地方！生成后可以在这里旋转预览，并用对话框不断迭代修改细节，最后一键种上你的成长岛。
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Sticky EYEZMAZE Footer CTA */}
          <div className="px-5 py-3 border-t-2 border-[#2b1f16]/15 bg-[#fff9e6] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-[#6d5947] hidden sm:inline">
              {blueprint
                ? `即将把「${blueprint.name}」种入 ${date.slice(0, 4)} 岛 · ${BIOMES[finalBiome].icon} ${BIOMES[finalBiome].short}`
                : "先生成并满意你的 AI 3D 模型，再种上成长岛"}
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#574232] hover:bg-[#f2e8cf] transition"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting || parsing || generating || (photos.length === 0 && !draftPhotoUrl) || !title.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#9be632] hover:bg-[#8cd61e] disabled:opacity-45 border-2 border-[#2b1f16] text-[#2b1f16] text-xs font-extrabold shadow-[0_3px_0_#2b1f16] active:translate-y-[2px] active:shadow-none transition"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>确认种上小岛并触发升级</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
