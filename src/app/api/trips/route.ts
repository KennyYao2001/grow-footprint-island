import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { readTrips, writeTrips } from "@/lib/storage";
import { FootprintTrip } from "@/types/footprint";

const IS_PUBLIC_MODE = process.env.NEXT_PUBLIC_PUBLIC_MODE === "true";

export async function GET() {
  try {
    const trips = await readTrips();
    return NextResponse.json(
      { trips },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("GET /api/trips error:", err);
    return NextResponse.json({ error: "Failed to read trips" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (IS_PUBLIC_MODE) {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as Partial<FootprintTrip>;
    if (!body.title || !body.biome || !body.photos || body.photos.length === 0) {
      return NextResponse.json(
        { error: "Missing required fields: title, biome, photos" },
        { status: 400 }
      );
    }

    const trips = await readTrips();
    const newTrip: FootprintTrip = {
      id: `trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: body.title.trim(),
      location: (body.location || body.title).trim(),
      date: body.date || new Date().toISOString().slice(0, 7).replace("-", "."),
      lat: typeof body.lat === "number" ? body.lat : undefined,
      lng: typeof body.lng === "number" ? body.lng : undefined,
      biome: body.biome,
      regionStyle: body.regionStyle,
      landmarkSprite: body.landmarkSprite,
      customModelUrl: body.customModelUrl,
      customAsset: body.customAsset,
      trait: body.trait,
      note: (body.note || "").trim(),
      photos: body.photos.slice(0, 2),
      createdAt: Date.now(),
    };

    const updated = [...trips, newTrip];
    await writeTrips(updated);
    return NextResponse.json({ trip: newTrip, trips: updated }, { status: 201 });
  } catch (err) {
    console.error("POST /api/trips error:", err);
    return NextResponse.json({ error: "Failed to save trip" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (IS_PUBLIC_MODE) {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as { id?: string; pin?: boolean };
    if (!body.id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    const trips = await readTrips();
    const updated = trips.map((t) =>
      t.id === body.id
        ? { ...t, pinnedAt: body.pin === false ? undefined : Date.now() }
        : t
    );
    await writeTrips(updated);
    return NextResponse.json({ trips: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("PATCH /api/trips error:", err);
    return NextResponse.json({ error: "Failed to update trip" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (IS_PUBLIC_MODE) {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    const trips = await readTrips();
    const doomed = trips.find((t) => t.id === id);
    const updated = trips.filter((t) => t.id !== id);
    await writeTrips(updated);

    // Clean up any local `/uploads/...` photo files that are no longer referenced by remaining trips
    if (doomed?.photos?.length) {
      const stillUsed = new Set<string>();
      for (const t of updated) {
        for (const p of t.photos || []) {
          if (p.url?.startsWith("/uploads/")) stillUsed.add(path.basename(p.url));
        }
      }
      const uploadsDir = path.join(process.cwd(), "public", "uploads");
      for (const p of doomed.photos) {
        if (p.url?.startsWith("/uploads/")) {
          const fname = path.basename(p.url);
          if (!stillUsed.has(fname)) {
            await fs.unlink(path.join(uploadsDir, fname)).catch(() => {});
          }
        }
      }
    }

    return NextResponse.json({ trips: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("DELETE /api/trips error:", err);
    return NextResponse.json({ error: "Failed to delete trip" }, { status: 500 });
  }
}
