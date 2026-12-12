import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { readTrips, writeTrips } from "@/lib/storage";
import { extractYear, getArchetypeForYear } from "@/lib/islandEngine";
import { allocateIslandTripSlots, pickFirstFreeSlotForNewTrip } from "@/lib/islandSlots";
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
    const tripDate = body.date || new Date().toISOString().slice(0, 7).replace("-", ".");
    const draftForYear = { date: tripDate, createdAt: Date.now() } as FootprintTrip;
    const year = extractYear(draftForYear);
    const sameYearTrips = trips.filter((t) => extractYear(t) === year);
    const assignedSlotId =
      body.slotId ||
      pickFirstFreeSlotForNewTrip(sameYearTrips, body.biome, getArchetypeForYear(year));

    const newTrip: FootprintTrip = {
      id: `trip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: body.title.trim(),
      location: (body.location || body.title).trim(),
      date: tripDate,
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
      slotId: assignedSlotId,
    };

    const updated = [...trips, newTrip];
    await writeTrips(updated);
    return NextResponse.json({ trip: newTrip, trips: updated }, { status: 201 });
  } catch (err) {
    console.error("POST /api/trips error:", err);
    return NextResponse.json({ error: "Failed to save trip" }, { status: 500 });
  }
}

async function cleanupOrphanUploadUrls(removedUrls: string[], remainingTrips: FootprintTrip[]) {
  if (removedUrls.length === 0) return;
  const stillUsed = new Set<string>();
  for (const t of remainingTrips) {
    for (const p of t.photos || []) {
      if (p.url?.startsWith("/uploads/")) stillUsed.add(path.basename(p.url));
    }
  }
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  for (const u of removedUrls) {
    if (u?.startsWith("/uploads/")) {
      const fname = path.basename(u);
      if (!stillUsed.has(fname)) {
        await fs.unlink(path.join(uploadsDir, fname)).catch(() => {});
      }
    }
  }
}

export async function PATCH(req: NextRequest) {
  if (IS_PUBLIC_MODE) {
    return NextResponse.json({ error: "Public showcase mode is read-only" }, { status: 403 });
  }
  try {
    const body = (await req.json()) as {
      id?: string;
      pin?: boolean;
      updates?: Partial<FootprintTrip>;
    };
    if (!body.id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    const trips = await readTrips();
    const existing = trips.find((t) => t.id === body.id);
    if (!existing) {
      return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    }

    let updatedTrip: FootprintTrip = existing;
    const removedUrls: string[] = [];
    let swapPartnerId: string | null = null;
    let swapPartnerNewSlotId: string | undefined = undefined;

    if (body.updates && typeof body.updates === "object") {
      const u = body.updates;
      const nextPhotos =
        Array.isArray(u.photos) && u.photos.length > 0
          ? u.photos.slice(0, 2)
          : existing.photos;

      const nextUrlSet = new Set(nextPhotos.map((p) => p.url));
      for (const oldP of existing.photos || []) {
        if (oldP.url && !nextUrlSet.has(oldP.url)) {
          removedUrls.push(oldP.url);
        }
      }

      const nextDate = typeof u.date === "string" && u.date.trim() ? u.date.trim() : existing.date;
      const nextYear = extractYear({ ...existing, date: nextDate });
      const prevYear = extractYear(existing);
      const targetYearTrips = trips.filter((t) => extractYear(t) === nextYear);
      const targetAlloc = allocateIslandTripSlots(targetYearTrips, getArchetypeForYear(nextYear));
      const existingEffectiveSlotId =
        existing.slotId || targetAlloc.byTripId[existing.id]?.slot.slotId;

      let nextSlotId = existing.slotId;
      if (typeof u.slotId === "string" && u.slotId.trim()) {
        const desiredSlot = u.slotId.trim();
        nextSlotId = desiredSlot;
        const currentHolder = targetAlloc.bySlotId[desiredSlot];
        if (currentHolder && currentHolder.trip.id !== existing.id) {
          // Cleanly swap the two landmarks' slots so neither disappears!
          swapPartnerId = currentHolder.trip.id;
          swapPartnerNewSlotId = existingEffectiveSlotId;
        }
      } else if (nextYear !== prevYear) {
        // Migrated to a different year's island: assign first free slot on destination island
        nextSlotId = pickFirstFreeSlotForNewTrip(
          targetYearTrips,
          u.biome || existing.biome,
          getArchetypeForYear(nextYear)
        );
      }

      updatedTrip = {
        ...existing,
        title: typeof u.title === "string" && u.title.trim() ? u.title.trim() : existing.title,
        location:
          typeof u.location === "string" && u.location.trim()
            ? u.location.trim()
            : existing.location,
        date: nextDate,
        biome: u.biome || existing.biome,
        trait: u.trait !== undefined ? u.trait : existing.trait,
        note: typeof u.note === "string" ? u.note.trim() : existing.note,
        photos: nextPhotos,
        slotId: nextSlotId,
      };
    }

    if (typeof body.pin === "boolean") {
      updatedTrip = {
        ...updatedTrip,
        pinnedAt: body.pin ? Date.now() : undefined,
      };
    }

    const updated = trips.map((t) => {
      if (t.id === body.id) return updatedTrip;
      if (swapPartnerId && t.id === swapPartnerId) {
        return { ...t, slotId: swapPartnerNewSlotId };
      }
      return t;
    });
    await writeTrips(updated);
    await cleanupOrphanUploadUrls(removedUrls, updated);

    return NextResponse.json(
      { trip: updatedTrip, trips: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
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
      await cleanupOrphanUploadUrls(
        doomed.photos.map((p) => p.url),
        updated
      );
    }

    return NextResponse.json({ trips: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("DELETE /api/trips error:", err);
    return NextResponse.json({ error: "Failed to delete trip" }, { status: 500 });
  }
}
