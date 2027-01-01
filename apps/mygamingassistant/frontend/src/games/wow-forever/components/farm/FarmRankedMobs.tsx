import { Map as MapIcon } from "lucide-react";
import { Link } from "react-router-dom";
import FarmMobList from "@/games/wow-forever/components/farm/FarmMobList";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FARM_TEXT, SHOWN_FARM_MOBS } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmMapLink } from "@mygamingassistant/api-client/wow/lib/farm/farmMapLink";
import { farmFitMobs, farmLowerText, farmNoneFitText, farmRankedIntro } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import type { FarmDrop } from "@mygamingassistant/api-client/wow/types/farm/farmDrop";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FarmRankedMobsProps {
  material: FarmMaterial;
  drop: FarmDrop;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
  /** Leave out the mobs too high for the level. */
  fitsOnly: boolean;
}

/** The mobs worth farming, highest drop chance first, with a map of the best zone. */
export default function FarmRankedMobs({ material, drop, farm, faction, level, fitsOnly }: FarmRankedMobsProps) {
  const mobs = farmFitMobs(drop.mobs, level, fitsOnly);
  const [best] = mobs;
  if (!best) {
    return level === null ? null : <p className="text-sm text-muted-foreground">{farmNoneFitText(drop, level)}</p>;
  }
  const map = farmMapLink(material.id, mobs);
  const pinned = map?.pins === 1 ? "it" : `${map?.pins} of these`;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{farmRankedIntro(material.need, best)}</p>
      {drop.outlier && best === drop.mobs[0] ? <p className="rounded-md border border-dashed p-2 text-sm">{FARM_TEXT.outlier}</p> : null}
      <FarmMobList label={`Mobs that drop ${material.name}`} mobs={mobs} shown={SHOWN_FARM_MOBS} farm={farm} faction={faction} level={level} />
      {map ? (
        <Link to={map.href} className={`gap-1.5 ${DETAIL_LINK}`}>
          <MapIcon className="h-4 w-4" aria-hidden />
          Show {pinned} on the World Map: {map.zoneName}
        </Link>
      ) : null}
      {drop.lower > 0 ? <p className="text-xs text-muted-foreground">{farmLowerText(drop.lower)}</p> : null}
    </div>
  );
}
