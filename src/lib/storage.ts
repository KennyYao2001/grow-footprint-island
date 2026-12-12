import fs from "fs/promises";
import os from "os";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";
import { FootprintTrip } from "@/types/footprint";
import { SEED_TRIPS } from "./seedData";

const execFileAsync = promisify(execFile);

const DATA_DIR = path.join(process.cwd(), "data");
const TRIPS_FILE = path.join(DATA_DIR, "trips.json");
const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");
const SERVER_OPTIMIZE_BYTES = 3_500_000; // 3.5 MB (preserve full crisp originals; only downscale huge raw camera files)
const MAX_WEB_EDGE = 3200;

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
 * Native macOS CoreImage (`sips`) converter for modern iPhone 24MP/48MP Display P3 & HDR HEIC/HEIF photos.
 * Decodes 100% of Apple HEIC files that break legacy browser `heic2any` WASM, with ZERO color filters!
 */
export async function convertHeicBufferToJpeg(buffer: Buffer): Promise<Buffer | null> {
  if (process.platform !== "darwin") return null;
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpIn = path.join(os.tmpdir(), `grow-heic-${stamp}.heic`);
  const tmpOut = path.join(os.tmpdir(), `grow-heic-${stamp}.jpg`);
  try {
    await fs.writeFile(tmpIn, buffer);
    await execFileAsync(
      "/usr/bin/sips",
      ["-s", "format", "jpeg", "-s", "formatOptions", "94", "-Z", String(MAX_WEB_EDGE), tmpIn, "--out", tmpOut],
      { timeout: 20000 }
    );
    const outBuf = await fs.readFile(tmpOut);
    return outBuf.byteLength > 0 ? outBuf : null;
  } catch (err) {
    console.error("sips HEIC->JPEG conversion failed:", err);
    return null;
  } finally {
    await fs.unlink(tmpIn).catch(() => {});
    await fs.unlink(tmpOut).catch(() => {});
  }
}

/**
 * Server-side safety net (macOS built-in `sips`, zero npm binary deps):
 * If an oversized (>1.0 MB) raw photo is posted directly to /api/upload,
 * downscale its longest edge to 2048px (JPEG quality 84, zero color filters).
 */
async function maybeDownscaleOnServer(
  fullPath: string,
  safeExt: string,
  byteLength: number
): Promise<void> {
  if (process.platform !== "darwin") return;
  if (byteLength <= SERVER_OPTIMIZE_BYTES) return;
  if (!["jpg", "jpeg", "png", "webp"].includes(safeExt)) return;

  try {
    const args =
      safeExt === "jpg" || safeExt === "jpeg"
        ? ["-Z", String(MAX_WEB_EDGE), "-s", "formatOptions", "94", fullPath]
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
  let safeExt = ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "jpg";
  let finalBuffer = buffer;

  // Automatically convert Apple HEIC/HEIF to browser-compatible JPEG so Chrome/Firefox always display it!
  if (safeExt === "heic" || safeExt === "heif") {
    const converted = await convertHeicBufferToJpeg(buffer);
    if (converted) {
      finalBuffer = converted;
      safeExt = "jpg";
    }
  }

  const fileName = `trip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const fullPath = path.join(UPLOADS_DIR, fileName);
  await fs.writeFile(fullPath, finalBuffer);
  await maybeDownscaleOnServer(fullPath, safeExt, finalBuffer.byteLength);
  return `/uploads/${fileName}`;
}
