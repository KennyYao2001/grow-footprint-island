import { NextRequest, NextResponse } from "next/server";
import { readTrips, writeTrips } from "@/lib/storage";
import { FootprintTrip } from "@/types/footprint";

export async function GET() {
  try {
    const trips = await readTrips();
    return NextResponse.json({ trips });
  } catch (err) {
    console.error("GET /api/trips error:", err);
    return NextResponse.json({ error: "Failed to read trips" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    const trips = await readTrips();
    const updated = trips.filter((t) => t.id !== id);
    await writeTrips(updated);
    return NextResponse.json({ trips: updated });
  } catch (err) {
    console.error("DELETE /api/trips error:", err);
    return NextResponse.json({ error: "Failed to delete trip" }, { status: 500 });
  }
}
