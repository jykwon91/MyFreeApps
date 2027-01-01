import { Link } from "react-router-dom";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { spotMapHref, spotText } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSpotText";
import type { PreBisSpot } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";

/** "Zone (x, y)", linking to directions there on the World Map. */
export default function PreBisMapLink({ spot, className = "underline underline-offset-2" }: { spot: PreBisSpot | null; className?: string }) {
  if (!spot) return <span>{PRE_BIS_COPY.placeMissing}</span>;
  return (
    <Link to={spotMapHref(spot)} className={className}>
      {spotText(spot)}
    </Link>
  );
}
