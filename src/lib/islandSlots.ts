import { BiomeType, FootprintTrip, IslandArchetype } from "@/types/footprint";
import { getIslandBlueprint } from "./collisionRules";

export interface PhysicalSlotDef {
  slotId: string;
  preferredBiome: BiomeType;
  tier: "highland" | "meadow";
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  radius: number;
  priority: number; // 0 = primary hero slot, 1 = secondary dual slot, 2 = tertiary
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
  overflow: FootprintTrip[];
}

/**
 * All 12 collision-audited physical landmark slots for an island archetype.
 * Every coordinate comes directly from ISLAND_BLUEPRINTS[archetype].slots so
 * cross-biome overflow borrowing NEVER introduces 3D clipping!
 */
export function getPhysicalSlotsForArchetype(archetype: IslandArchetype): PhysicalSlotDef[] {
  const bp = getIslandBlueprint(archetype);
  const sl = bp.slots;
  return [
    // Highland (y = 0.96)
    { slotId: "mountain-1", preferredBiome: "mountain", tier: "highland", x: sl.chalet.x, y: 0.96, z: sl.chalet.z, rotY: sl.chalet.rotY, scale: 0.86, radius: 0.45, priority: 0 },
    { slotId: "mountain-2", preferredBiome: "mountain", tier: "highland", x: sl.mountainDual.x, y: 0.96, z: sl.mountainDual.z, rotY: 0, scale: 0.80, radius: sl.mountainDual.radius, priority: 1 },
    { slotId: "wonder-1", preferredBiome: "wonder", tier: "highland", x: sl.wonder.x, y: 0.96, z: sl.wonder.z, rotY: 0.18, scale: 0.90, radius: 0.60, priority: 0 },
    // Lower Meadow (y = 0.45)
    { slotId: "heritage-1", preferredBiome: "heritage", tier: "meadow", x: sl.heritage.x, y: 0.45, z: sl.heritage.z, rotY: 0.35, scale: 1.0, radius: 0.62, priority: 0 },
    { slotId: "heritage-2", preferredBiome: "heritage", tier: "meadow", x: sl.heritageDual.x, y: 0.45, z: sl.heritageDual.z, rotY: 0.52, scale: 0.72, radius: sl.heritageDual.radius, priority: 1 },
    { slotId: "city-1", preferredBiome: "city", tier: "meadow", x: sl.cityMain.x, y: 0.45, z: sl.cityMain.z, rotY: -0.35, scale: 1.0, radius: 0.62, priority: 0 },
    { slotId: "city-2", preferredBiome: "city", tier: "meadow", x: sl.cityDual.x, y: 0.45, z: sl.cityDual.z, rotY: -0.55, scale: 0.78, radius: sl.cityDual.radius, priority: 1 },
    { slotId: "city-3", preferredBiome: "city", tier: "meadow", x: sl.citySkyA.x, y: 0.45, z: sl.citySkyA.z, rotY: -0.40, scale: 0.72, radius: 0.36, priority: 2 },
    { slotId: "forest-1", preferredBiome: "forest", tier: "meadow", x: sl.mushroom.x, y: 0.45, z: sl.mushroom.z, rotY: 0.2, scale: 0.86, radius: 0.44, priority: 0 },
    { slotId: "forest-2", preferredBiome: "forest", tier: "meadow", x: sl.vinyl.x, y: 0.45, z: sl.vinyl.z, rotY: -0.2, scale: 0.80, radius: 0.42, priority: 1 },
    { slotId: "coast-1", preferredBiome: "coast", tier: "meadow", x: sl.coastMain.x, y: 0.45, z: sl.coastMain.z, rotY: 0.25, scale: 0.96, radius: 0.62, priority: 0 },
    { slotId: "coast-2", preferredBiome: "coast", tier: "meadow", x: sl.coastDual.x, y: 0.45, z: sl.coastDual.z, rotY: -0.45, scale: 0.74, radius: sl.coastDual.radius, priority: 1 },
  ];
}

/**
 * Smart Island-Wide Slot Allocator:
 * 1. Prioritizes pinned trips (pinnedAt desc) then newest created trips (createdAt desc).
 * 2. Pass 1: assigns each trip to an unoccupied native slot in its own biome.
 *    (Special visual polish: if a mountain trip takes slot #2 and wonder-1 is empty with zero wonder trips,
 *     promote it to the prominent wonder-1 perch!)
 * 3. Pass 2: if a biome has >2 (or >3 for city) trips, borrows the nearest unoccupied collision-safe
 *    slot on the island so up to 12 trips stand simultaneously with ZERO clipping!
 * 4. Trips beyond 12 remain safely in `overflow` and can be swapped onto the island via 1-click Pin!
 */
export function allocateIslandTripSlots(
  tripsOnIsland: FootprintTrip[],
  archetype: IslandArchetype
): IslandSlotAllocation {
  const allSlots = getPhysicalSlotsForArchetype(archetype);
  const usedSlotIds = new Set<string>();
  const placed: PlacedTripSlot[] = [];
  const byTripId: Record<string, PlacedTripSlot> = {};
  const bySlotId: Record<string, PlacedTripSlot> = {};
  const unplaced: FootprintTrip[] = [];

  // Sort by pinnedAt descending, then createdAt descending (newest & pinned ALWAYS win!)
  const prioritized = [...tripsOnIsland].sort((a, b) => {
    const pa = a.pinnedAt || 0;
    const pb = b.pinnedAt || 0;
    if (pb !== pa) return pb - pa;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  const hasWonderTrip = prioritized.some((t) => t.biome === "wonder");

  const claim = (trip: FootprintTrip, slot: PhysicalSlotDef, borrowed: boolean) => {
    usedSlotIds.add(slot.slotId);
    const entry: PlacedTripSlot = { trip, slot, borrowed };
    placed.push(entry);
    byTripId[trip.id] = entry;
    bySlotId[slot.slotId] = entry;
  };

  // Pass 1: Native biome slots (in priority order 0 -> 1 -> 2)
  for (const trip of prioritized) {
    const nativeSlots = allSlots
      .filter((s) => s.preferredBiome === trip.biome && !usedSlotIds.has(s.slotId))
      .sort((a, b) => a.priority - b.priority);

    if (nativeSlots.length > 0) {
      let chosen = nativeSlots[0];
      // Visual polish: if mountain's 2nd slot is chosen and wonder-1 has no wonder trips, use the more front-visible wonder-1 highland perch!
      if (chosen.slotId === "mountain-2" && !hasWonderTrip && !usedSlotIds.has("wonder-1")) {
        const wonderSlot = allSlots.find((s) => s.slotId === "wonder-1");
        if (wonderSlot) chosen = wonderSlot;
      }
      claim(trip, chosen, chosen.preferredBiome !== trip.biome);
    } else {
      unplaced.push(trip);
    }
  }

  // Pass 2: Smart Cross-Biome Overflow Borrowing (closest free collision-safe slot!)
  const overflow: FootprintTrip[] = [];
  for (const trip of unplaced) {
    const homeSlot = allSlots.find((s) => s.preferredBiome === trip.biome && s.priority === 0) || allSlots[0];
    const freeSlots = allSlots.filter((s) => !usedSlotIds.has(s.slotId));
    if (freeSlots.length === 0) {
      overflow.push(trip);
      continue;
    }
    // Prefer same elevation tier first, then shortest horizontal distance to home biome!
    freeSlots.sort((a, b) => {
      const tierA = a.tier === homeSlot.tier ? 0 : 1;
      const tierB = b.tier === homeSlot.tier ? 0 : 1;
      if (tierA !== tierB) return tierA - tierB;
      const distA = Math.hypot(a.x - homeSlot.x, a.z - homeSlot.z);
      const distB = Math.hypot(b.x - homeSlot.x, b.z - homeSlot.z);
      return distA - distB;
    });
    claim(trip, freeSlots[0], true);
  }

  return { placed, byTripId, bySlotId, overflow };
}

/**
 * Safe standing position for Hero Onky next to a specific placed 3D model during chronological playback!
 * Always picks a clear, nearby point on the same elevation plateau so Onky never clips the building or railway.
 */
export function getOnkyVisitSpotForPlacedTrip(
  placedSlot: PlacedTripSlot,
  archetype: IslandArchetype
): [number, number, number] {
  const bp = getIslandBlueprint(archetype);
  const { slot } = placedSlot;
  if (slot.tier === "highland") {
    // Stand slightly in front of the highland sculpture (towards +Z), clamped cleanly on the highland plateau!
    const tx = Math.max(-1.6, Math.min(1.6, slot.x * 0.72));
    const tz = Math.min(-0.68, slot.z + 0.68);
    return [tx, 0.96, tz];
  }
  // Meadow slots: use the biome's collision-audited check-in spot or stand gently inward toward the ring
  const homeBiomeSpot = bp.onkyBiomeSpots[slot.preferredBiome];
  if (homeBiomeSpot && homeBiomeSpot[1] < 0.8) {
    return homeBiomeSpot;
  }
  return [slot.x * 0.82, 0.45, Math.min(2.85, slot.z + 0.55)];
}
