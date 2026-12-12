/**
 * =========================================================================
 * DUAL-MODE CONFIG: LOCAL STUDIO EDITION vs. PUBLIC HARMLESS SHOWCASE
 *
 * - Local Dev (`npm run dev`):
 *     IS_PUBLIC_MODE = false -> Full photo upload, AI 3D sculptor, pin/delete,
 *     and Antigravity live co-sculptor sync.
 * - Public Web Showcase (`NEXT_PUBLIC_PUBLIC_MODE=true` / GitHub Pages / Vercel):
 *     IS_PUBLIC_MODE = true -> 100% read-only interactive 3D diorama!
 *     Zero upload/AI/write UI, zero background API polling, zero backend risk.
 * =========================================================================
 */

export const IS_PUBLIC_MODE = process.env.NEXT_PUBLIC_PUBLIC_MODE === "true";

export const PUBLIC_BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(
  /\/+$/,
  ""
);

/** Prefixes root-relative public asset URLs (e.g. /models/..., /uploads/...) with GitHub Pages basePath when configured */
export function withBasePath(url: string): string {
  if (!url) return url;
  if (
    url.startsWith("data:") ||
    url.startsWith("blob:") ||
    url.startsWith("http://") ||
    url.startsWith("https://")
  ) {
    return url;
  }
  if (!PUBLIC_BASE_PATH) return url;
  if (url.startsWith(PUBLIC_BASE_PATH + "/")) return url;
  return `${PUBLIC_BASE_PATH}${url.startsWith("/") ? url : `/${url}`}`;
}
