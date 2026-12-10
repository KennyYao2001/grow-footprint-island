import { readTrips } from "@/lib/storage";
import IslandWorkspace from "@/components/IslandWorkspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const trips = await readTrips();
  return <IslandWorkspace initialTrips={trips} />;
}
