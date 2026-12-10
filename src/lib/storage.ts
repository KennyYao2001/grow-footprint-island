import fs from "fs/promises";
import path from "path";
import { FootprintTrip } from "@/types/footprint";
import { SEED_TRIPS } from "./seedData";

const DATA_DIR = path.join(process.cwd(), "data");
const TRIPS_FILE = path.join(DATA_DIR, "trips.json");
const UPLOADS_DIR = path.join(process.cwd(), "public", "uploads");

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

export async function saveUploadedImage(
  buffer: Buffer,
  ext: string
): Promise<string> {
  await ensureDirs();
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "jpg";
  const fileName = `trip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
  const fullPath = path.join(UPLOADS_DIR, fileName);
  await fs.writeFile(fullPath, buffer);
  return `/uploads/${fileName}`;
}
