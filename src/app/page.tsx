import { readTrips } from "@/lib/storage";
import { extractYear } from "@/lib/islandEngine";
import { IS_PUBLIC_MODE } from "@/lib/appMode";
import IslandWorkspace from "@/components/IslandWorkspace";

export default async function HomePage() {
  const allTrips = await readTrips();
  // Demo 1 / Demo 2 are local testing sandboxes — keep the Public Showcase strictly for real travel islands!
  const trips = IS_PUBLIC_MODE
    ? allTrips.filter((t) => !/^demo\b/i.test(extractYear(t)))
    : allTrips;
  return <IslandWorkspace initialTrips={trips} />;
}
