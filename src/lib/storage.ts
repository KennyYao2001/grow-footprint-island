import fs from "fs/promises";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { FootprintTrip } from "@/types/footprint";
import { SEED_TRIPS } from "./seedData";

const execFileAsync = promisify(execFile);

const DATA_DIR = path.join(process.cwd(), "data");
const TRIPS_FILE = path.join(DATA_DIR, "trips.json");
const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");
const SERVER_OPTIMIZE_BYTES = 1_200_000; // 1.2 MB
const MAX_WEB_EDGE = 2048;

async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

export async function readTrips(): Promise<FootprintTrip[]> {
  await ensureDirs();
  try {
    const raw = await fs.readFile(TRIPS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as FootprintTrip[];
  } catch {
    // First launch: initialize with starter trips
    await fs.writeFile(TRIPS_FILE, JSON.stringify(SEED_TRIPS, null, 2), "utf-8");
    return SEED_TRIPS;
  }
  return SEED_TRIPS;
}

export async function writeTrips(trips: FootprintTrip[]): Promise<void> {
  await ensureDirs();
  await fs.writeFile(TRIPS_FILE, JSON.stringify(trips, null, 2), "utf-8");
}

/**
 * Server-side safety net (macOS built-in `sips`, zero npm binary deps):
 * If an oversized (>1.2 MB) raw photo is posted directly to /api/upload,
 * downscale its longest edge to 2048px (JPEG quality 88, zero color filters).
 */
async function maybeDownscaleOnServer(
  fullPath: string,
  safeExt: string,
  byteLength: number
): Promise<void> {
  if (process.platform !== "darwin") return;
  if (byteLength <= SERVER_OPTIMIZE_BYTES) return;
  if (!["jpg", "jpeg", "png", "heic", "heif", "webp"].includes(safeExt)) return;

  try {
    const args =
      safeExt === "jpg" || safeExt === "jpeg"
        ? ["-Z", String(MAX_WEB_EDGE), "-s", "formatOptions", "88", fullPath]
        : ["-Z", String(MAX_WEB_EDGE), fullPath];
    await execFileAsync("/usr/bin/sips", args, { timeout: 15000 });
  } catch {
    // Keep original file untouched if sips is unavailable or fails
  }
}

export async function saveUploadedImage(
  buffer: Buffer,
  ext: string
): Promise<string> {
  await ensureDirs();
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "jpg";
  const fileName = `trip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const fullPath = path.join(UPLOADS_DIR, fileName);
  await fs.writeFile(fullPath, buffer);
  await maybeDownscaleOnServer(fullPath, safeExt, buffer.byteLength);
  return `/uploads/${fileName}`;
}
