"use client";

import React from "react";
import { ComputedIslandState } from "@/lib/islandEngine";
import { ARCHETYPE_META, COMBO_META } from "@/types/footprint";
import { Download, X, Sparkles, Stamp } from "lucide-react";

interface PostcardModalProps {
  open: boolean;
  snapshotDataUrl: string | null;
  island: ComputedIslandState;
  onClose: () => void;
}

/**
 * Generates a crisp downloadable Annual GROW Island Postcard PNG
 * compositing the live 3D WebGL snapshot with year stamp, island archetype,
 * trip counts, and unlocked passport combo badges!
 */
export default function PostcardModal({
  open,
  snapshotDataUrl,
  island,
  onClose,
}: PostcardModalProps) {
  if (!open || !snapshotDataUrl) return null;

  const arch = ARCHETYPE_META[island.archetype];

  const handleDownloadPostcard = () => {
    const img = new Image();
    img.onload = () => {
      const cardW = 1400;
      const cardH = 1020;
      const canvas = document.createElement("canvas");
      canvas.width = cardW;
      canvas.height = cardH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Warm cream postcard stock background
      ctx.fillStyle = "#fffdf7";
      ctx.fillRect(0, 0, cardW, cardH);

      // Subtle inner border
      ctx.strokeStyle = "#e7e5e4";
      ctx.lineWidth = 4;
      ctx.strokeRect(24, 24, cardW - 48, cardH - 48);

      // Draw crisp 3D island snapshot with cover-fit inside rounded frame
      const padX = 56;
      const padY = 56;
      const photoW = cardW - padX * 2;
      const photoH = 740;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(padX, padY, photoW, photoH, 28);
      ctx.clip();

      const scale = Math.max(photoW / img.width, photoH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(
        img,
        padX + (photoW - dw) / 2,
        padY + (photoH - dh) / 2,
        dw,
        dh
      );

      // Minimalist Photography Watermark (@啃泥) centered cleanly at bottom of postcard frame
      ctx.save();
      const wmY = padY + photoH - 26;
      const wmX = padX + photoW / 2;
      ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
      ctx.beginPath();
      ctx.roundRect(wmX - 96, wmY - 24, 192, 34, 17);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font =
        '400 20px "PingFang SC", "SF Pro Display", "Hiragino Sans GB", "Noto Sans SC", sans-serif';
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.textAlign = "center";
      ctx.fillText("@ 啃 泥", wmX, wmY);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(wmX - 78, wmY - 7);
      ctx.lineTo(wmX - 54, wmY - 7);
      ctx.moveTo(wmX + 54, wmY - 7);
      ctx.lineTo(wmX + 78, wmY - 7);
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Bottom postcard typography & passport stamp strip
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 40px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${island.year} 足迹成长岛 · ${arch.name}`, padX, 868);

      ctx.fillStyle = "#64748b";
      ctx.font = "500 24px ui-monospace, SFMono-Regular, monospace";
      ctx.fillText(
        `LV.${island.totalLevel}/${island.maxLevel}  ·  ${island.tripsOnIsland.length} 处足迹  ·  跨越 ${island.uniqueCountryCount} 国`,
        padX,
        916
      );

      // Unlocked combo icons on right side
      const stampText = island.combos
        .map((c) => `${COMBO_META[c].icon} ${COMBO_META[c].name}`)
        .slice(0, 3)
        .join("   ");
      if (stampText) {
        ctx.fillStyle = "#b45309";
        ctx.font = "600 22px system-ui, -apple-system, sans-serif";
        ctx.fillText(stampText, padX, 958);
      }

      // Vintage airmail postage stamp badge on bottom right
      ctx.save();
      ctx.translate(cardW - 185, 895);
      ctx.rotate(-0.08);
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 4;
      ctx.strokeRect(-95, -52, 190, 104);
      ctx.fillStyle = "#d97706";
      ctx.font = "bold 24px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`GROW ${island.year}`, 0, -6);
      ctx.font = "600 18px system-ui, sans-serif";
      ctx.fillText("ANNUAL ISLAND", 0, 26);
      ctx.restore();

      const link = document.createElement("a");
      link.download = `grow-island-${island.year}-postcard.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = snapshotDataUrl;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-[#fffdf7] border border-white/80 shadow-[0_32px_90px_rgba(15,23,42,0.4)] overflow-hidden p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-2xl bg-amber-400/20 text-amber-600 flex items-center justify-center">
              <Stamp className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {island.year} 年度成长岛明信片
              </h2>
              <p className="text-[11px] text-slate-500">
                已定格你当前旋转的 3D 岛屿视角，可一键导出高清纪念明信片 PNG
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-900/5 hover:bg-slate-900/15 text-slate-600 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crisp Postcard Frame */}
        <div className="rounded-2xl border-2 border-stone-200/90 bg-white p-3 shadow-inner space-y-3">
          <div className="relative rounded-xl overflow-hidden aspect-[16/10] bg-sky-500/20">
            <img
              src={snapshotDataUrl}
              alt={`${island.year} GROW Island Postcard`}
              className="w-full h-full object-cover"
            />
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
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-0.5">
            <div>
              <div className="text-sm font-bold text-slate-900">
                {island.year} 足迹成长岛 · {arch.name}
              </div>
              <div className="text-xs font-mono text-slate-500 mt-0.5">
                LV.{island.totalLevel}/{island.maxLevel} · {island.tripsOnIsland.length} 处足迹 · 跨越 {island.uniqueCountryCount} 国
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {island.combos.slice(0, 3).map((cid) => (
                <span
                  key={cid}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] text-amber-900 font-medium"
                >
                  <span>{COMBO_META[cid].icon}</span>
                  <span>{COMBO_META[cid].name}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs text-slate-600 hover:bg-slate-100 transition"
          >
            关闭
          </button>
          <button
            onClick={handleDownloadPostcard}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 shadow-md transition"
          >
            <Download className="w-3.5 h-3.5 text-amber-300" />
            <span>保存高清明信片 PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
