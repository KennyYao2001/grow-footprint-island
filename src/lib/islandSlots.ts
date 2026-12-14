import { BiomeType, FootprintTrip, IslandArchetype } from "@/types/footprint";
import { getIslandBlueprint } from "./collisionRules";

export interface PhysicalSlotDef {
  slotId: string;
  label: string;
  preferredBiome: BiomeType;
  tier: "highland" | "meadow" | "satellite";
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  radius: number;
  priority: number; // 0 = primary hero slot, 1 = secondary dual slot, 2 = tertiary, 3 = satellite showcase islet
}

export interface PlacedTripSlot {
  trip: FootprintTrip;
  slot: PhysicalSlotDef;
  borrowed: boolean;
}

export interface IslandSlotAllocation {
  placed: PlacedTripSlot[];
  byTripId: Record<string, PlacedTripSlot>;
  bySlotId: Record<string, PlacedTripSlot>;
  allSlots: PhysicalSlotDef[];
  overflow: FootprintTrip[];
}

/**
 * All 18 collision-audited physical landmark slots for an island archetype:
 * - 14 Main-Island Slots (verified across all 8 archetypes via `npm run test:collisions`)
 * - 4 Outer Satellite Showcase Islets (`islet-1`..`islet-4`, auto-materializing when >14 trips or explicitly chosen!)
 */
export function getPhysicalSlotsForArchetype(archetype: IslandArchetype): PhysicalSlotDef[] {
  const bp = getIslandBlueprint(archetype);
  const sl = bp.slots;
  const hlY = bp.highland.topY;
  const mainSlots: PhysicalSlotDef[] = [
    // Upper Highland (y = bp.highland.topY)
    { slotId: "mountain-1", label: "山巅观景主位", preferredBiome: "mountain", tier: "highland", x: sl.chalet.x, y: hlY, z: sl.chalet.z, rotY: sl.chalet.rotY, scale: 0.86, radius: 0.45, priority: 0 },
    { slotId: "mountain-2", label: "高地北岭副位", preferredBiome: "mountain", tier: "highland", x: sl.mountainDual.x, y: hlY, z: sl.mountainDual.z, rotY: 0, scale: 0.80, radius: sl.mountainDual.radius, priority: 1 },
    { slotId: "wonder-1", label: "奇观高台主位", preferredBiome: "wonder", tier: "highland", x: sl.wonder.x, y: hlY, z: sl.wonder.z, rotY: 0.18, scale: 0.90, radius: 0.60, priority: 0 },
    // Lower Meadow (y = 0.45)
    { slotId: "wonder-2", label: "观景湾畔副位", preferredBiome: "wonder", tier: "meadow", x: sl.scenicBay.x, y: 0.45, z: sl.scenicBay.z, rotY: sl.scenicBay.x > 0 ? -0.35 : 0.35, scale: 0.82, radius: sl.scenicBay.radius, priority: 1 },
    { slotId: "heritage-1", label: "古迹西岸主位", preferredBiome: "heritage", tier: "meadow", x: sl.heritage.x, y: 0.45, z: sl.heritage.z, rotY: 0.35, scale: 0.90, radius: 0.58, priority: 0 },
    { slotId: "heritage-2", label: "古迹北侧副位", preferredBiome: "heritage", tier: "meadow", x: sl.heritageDual.x, y: 0.45, z: sl.heritageDual.z, rotY: 0.52, scale: 0.68, radius: sl.heritageDual.radius, priority: 1 },
    { slotId: "heritage-3", label: "西南花径草坪", preferredBiome: "heritage", tier: "meadow", x: sl.heritageThird.x, y: 0.45, z: sl.heritageThird.z, rotY: 0.45, scale: 0.74, radius: sl.heritageThird.radius, priority: 2 },
    { slotId: "city-1", label: "都市东岸主位", preferredBiome: "city", tier: "meadow", x: sl.cityMain.x, y: 0.45, z: sl.cityMain.z, rotY: -0.35, scale: 0.88, radius: 0.58, priority: 0 },
    { slotId: "city-2", label: "都市东北副位", preferredBiome: "city", tier: "meadow", x: sl.cityDual.x, y: 0.45, z: sl.cityDual.z, rotY: -0.55, scale: 0.72, radius: sl.cityDual.radius, priority: 1 },
    { slotId: "city-3", label: "都市东南副位", preferredBiome: "city", tier: "meadow", x: sl.citySkyA.x, y: 0.45, z: sl.citySkyA.z, rotY: -0.40, scale: 0.72, radius: 0.36, priority: 2 },
    { slotId: "forest-1", label: "森林湖畔西位", preferredBiome: "forest", tier: "meadow", x: sl.mushroom.x, y: 0.45, z: sl.mushroom.z, rotY: 0.2, scale: 0.86, radius: 0.44, priority: 0 },
    { slotId: "forest-2", label: "森林湖畔东位", preferredBiome: "forest", tier: "meadow", x: sl.vinyl.x, y: 0.45, z: sl.vinyl.z, rotY: -0.2, scale: 0.80, radius: 0.42, priority: 1 },
    { slotId: "coast-1", label: "海湾南岸主位", preferredBiome: "coast", tier: "meadow", x: sl.coastMain.x, y: 0.45, z: sl.coastMain.z, rotY: 0.25, scale: 0.96, radius: 0.62, priority: 0 },
    { slotId: "coast-2", label: "海湾东侧副位", preferredBiome: "coast", tier: "meadow", x: sl.coastDual.x, y: 0.45, z: sl.coastDual.z, rotY: -0.45, scale: 0.78, radius: sl.coastDual.radius, priority: 1 },
  ];

  // 4 Outer Satellite Showcase Islets (materialize smoothly when >14 trips or manually selected!)
  const satelliteSlots: PhysicalSlotDef[] = bp.satelliteSlots.map((sat, idx) => ({
    slotId: sat.id,
    label: sat.label,
    preferredBiome: idx % 2 === 0 ? "coast" : "wonder",
    tier: "satellite",
    x: sat.x,
    y: sat.y,
    z: sat.z,
    rotY: sat.rotY,
    scale: 0.92,
    radius: sat.radius,
    priority: 3,
  }));

  return [...mainSlots, ...satelliteSlots];
}

/**
 * Zero-Shuffle, Zero-Steal 18-Slot Permanent Island Allocator:
 * 0. Pass 0 (PERMANENT LOCK): Every trip with an explicit `trip.slotId` ALWAYS keeps its exact slot!
 *    Adding new trips NEVER moves, shrinks, or steals a slot from an existing landmark.
 * 1. Unlocked trips are processed in FIFO order (`createdAt` ascending, oldest first) so earlier
 *    models naturally settle into stable home slots and new arrivals only fill empty slots!
 *    (`pinnedAt` elevates archived trips if total > 18.)
 * 2. Pass 1: First free native slot in the trip's own biome (`priority` 0 -> 1 -> 2).
 * 3. Pass 2: Closest free main-island slot (`tier !== "satellite"`).
 * 4. Pass 3: Outer Satellite Showcase Islets (`islet-1`..`islet-4`, slots #15..#18).
 * 5. Beyond 18: Safely preserved in `overflow` (never kicks out locked models; user can swap anytime in Edit!).
 */
export function allocateIslandTripSlots(
  tripsOnIsland: FootprintTrip[],
  archetype: IslandArchetype
): IslandSlotAllocation {
  const allSlots = getPhysicalSlotsForArchetype(archetype);
  const slotById = new Map<string, PhysicalSlotDef>(allSlots.map((s) => [s.slotId, s]));
  const usedSlotIds = new Set<string>();
  const placed: PlacedTripSlot[] = [];
  const byTripId: Record<string, PlacedTripSlot> = {};
  const bySlotId: Record<string, PlacedTripSlot> = {};

  const claim = (trip: FootprintTrip, slot: PhysicalSlotDef, borrowed: boolean) => {
    usedSlotIds.add(slot.slotId);
    const entry: PlacedTripSlot = { trip, slot, borrowed };
    placed.push(entry);
    byTripId[trip.id] = entry;
    bySlotId[slot.slotId] = entry;
  };

  // Pass 0: Honor explicit permanent `trip.slotId` locks first (stable oldest-first tiebreaker if two somehow share an ID)
  const unlocked: FootprintTrip[] = [];
  const lockedSorted = [...tripsOnIsland]
    .filter((t) => Boolean(t.slotId && slotById.has(t.slotId)))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  for (const trip of lockedSorted) {
    const targetSlot = trip.slotId ? slotById.get(trip.slotId) : undefined;
    if (targetSlot && !usedSlotIds.has(targetSlot.slotId)) {
      claim(
        trip,
        targetSlot,
        targetSlot.tier !== "satellite" && targetSlot.preferredBiome !== trip.biome
      );
    } else {
      unlocked.push(trip);
    }
  }

  // Gather trips without explicit `slotId`, sorted FIFO (createdAt ascending; pinned archive items first if needed)
  const unslotted = tripsOnIsland
    .filter((t) => !t.slotId || !slotById.has(t.slotId))
    .concat(unlocked)
    .sort((a, b) => {
      const pa = a.pinnedAt || 0;
      const pb = b.pinnedAt || 0;
      if (pb !== pa) return pb - pa;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });

  // Pass 1: Native biome free slots on main island
  const needBorrow: FootprintTrip[] = [];
  for (const trip of unslotted) {
    const nativeFree = allSlots
      .filter(
        (s) =>
          s.tier !== "satellite" &&
          s.preferredBiome === trip.biome &&
          !usedSlotIds.has(s.slotId)
      )
      .sort((a, b) => a.priority - b.priority);

    if (nativeFree.length > 0) {
      claim(trip, nativeFree[0], false);
    } else {
      needBorrow.push(trip);
    }
  }

  // Pass 2: Closest free main-island slot, then Pass 3: Satellite Showcase Islets (`islet-1`..`islet-4`)
  const overflow: FootprintTrip[] = [];
  for (const trip of needBorrow) {
    const homeSlot =
      allSlots.find((s) => s.preferredBiome === trip.biome && s.priority === 0) || allSlots[0];

    const freeMain = allSlots.filter(
      (s) => s.tier !== "satellite" && !usedSlotIds.has(s.slotId)
    );
    if (freeMain.length > 0) {
      freeMain.sort((a, b) => {
        const tierA = a.tier === homeSlot.tier ? 0 : 1;
        const tierB = b.tier === homeSlot.tier ? 0 : 1;
        if (tierA !== tierB) return tierA - tierB;
        const distA = Math.hypot(a.x - homeSlot.x, a.z - homeSlot.z);
        const distB = Math.hypot(b.x - homeSlot.x, b.z - homeSlot.z);
        return distA - distB;
      });
      claim(trip, freeMain[0], true);
      continue;
    }

    const freeSat = allSlots.filter(
      (s) => s.tier === "satellite" && !usedSlotIds.has(s.slotId)
    );
    if (freeSat.length > 0) {
      claim(trip, freeSat[0], false);
      continue;
    }

    overflow.push(trip);
  }

  return { placed, byTripId, bySlotId, allSlots, overflow };
}

/**
 * Picks the permanent `slotId` for a brand-new trip being added to an island
 * WITHOUT ever disturbing any existing trip's locked slot!
 */
export function pickFirstFreeSlotForNewTrip(
  existingYearTrips: FootprintTrip[],
  newBiome: BiomeType,
  archetype: IslandArchetype
): string | undefined {
  const probeTrip: FootprintTrip = {
    id: "__new_trip_probe__",
    title: "",
    location: "",
    date: "",
    biome: newBiome,
    note: "",
    photos: [],
    createdAt: Date.now() + 999999,
  };
  const alloc = allocateIslandTripSlots([...existingYearTrips, probeTrip], archetype);
  return alloc.byTripId["__new_trip_probe__"]?.slot.slotId;
}

/**
 * Safe standing position for Hero Onky next to a specific placed 3D model during chronological playback!
 * Always picks a clear, nearby point on the main island so Onky never walks off-island or clips buildings.
 */
export function getOnkyVisitSpotForPlacedTrip(
  placedSlot: PlacedTripSlot,
  archetype: IslandArchetype
): [number, number, number] {
  const bp = getIslandBlueprint(archetype);
  const { slot } = placedSlot;
  if (slot.tier === "satellite") {
    // Stand on the main island shore facing out toward this satellite showcase islet!
    const ang = Math.atan2(slot.z, slot.x);
    return [
      Number((Math.cos(ang) * 3.15).toFixed(2)),
      0.45,
      Number((Math.sin(ang) * 2.95).toFixed(2)),
    ];
  }
  if (slot.tier === "highland") {
    const tx = Math.max(-1.6, Math.min(1.6, slot.x * 0.72));
    const tz = Math.min(-0.68, slot.z + 0.68);
    return [tx, bp.highland.topY, tz];
  }
  const homeBiomeSpot = bp.onkyBiomeSpots[slot.preferredBiome];
  if (homeBiomeSpot && homeBiomeSpot[1] < 0.8) {
    return homeBiomeSpot;
  }
  return [slot.x * 0.82, 0.45, Math.min(2.85, slot.z + 0.55)];
}
