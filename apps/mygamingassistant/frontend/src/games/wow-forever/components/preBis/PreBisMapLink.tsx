import { Link } from "react-router-dom";
import { ENDPOINT_KIND, formatEndpoint } from "@mygamingassistant/api-client/wow/worldMap/trip";
import type { PreBisSpot } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";

/** "Zone (x, y)", linking to directions there on the World Map. */
export default function PreBisMapLink({ spot, className = "underline underline-offset-2" }: { spot: PreBisSpot | null; className?: string }) {
  if (!spot) return <span>(place not in the data)</span>;
  const to = formatEndpoint({ kind: ENDPOINT_KIND.point, zoneId: spot.zoneId, x: spot.x, y: spot.y });
  return (
    <Link to={`/wow-forever/map?to=${encodeURIComponent(to)}&dir=1`} className={className}>
      {spot.subzone ? `${spot.subzone}, ` : ""}
      {spot.zoneName} ({spot.x}, {spot.y})
    </Link>
  );
}
