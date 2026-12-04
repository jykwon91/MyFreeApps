import { Map as MapIcon } from "lucide-react";
import { Link } from "react-router-dom";
import FarmMobList from "@/games/wow-forever/components/farm/FarmMobList";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FARM_TEXT, SHOWN_FARM_MOBS } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { canFarm, FARM_LEVELS_ABOVE } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { farmMapLink } from "@mygamingassistant/api-client/wow/lib/farm/farmMapLink";
import { killsFor } from "@mygamingassistant/api-client/wow/lib/farm/farmRowNotes";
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
  const mobs = fitsOnly && level !== null ? drop.mobs.filter((m) => canFarm(m, level)) : drop.mobs;
  const [best] = mobs;
  if (!best) {
    const from = Math.min(...drop.mobs.map((m) => m.maxLevel)) - FARM_LEVELS_ABOVE;
    return (
      <p className="text-sm text-muted-foreground">
        You can't farm any of these at level {level} yet. The first one opens up at level {from}.
      </p>
    );
  }
  const map = farmMapLink(material.id, mobs);
  const pinned = map?.pins === 1 ? "it" : `${map?.pins} of these`;
  const lower = drop.lower === 1 ? "1 more mob drops it at a lower chance." : `${drop.lower} more mobs drop it at lower chances.`;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {FARM_TEXT.mobsOrder} At {best.chance}%, {material.need} takes about {killsFor(material.need, best.chance).toLocaleString("en-US")} kills
        of the first one, or fewer when one kill gives more than one.
      </p>
      {drop.outlier && best === drop.mobs[0] ? <p className="rounded-md border border-dashed p-2 text-sm">{FARM_TEXT.outlier}</p> : null}
      <FarmMobList label={`Mobs that drop ${material.name}`} mobs={mobs} shown={SHOWN_FARM_MOBS} farm={farm} faction={faction} level={level} />
      {map ? (
        <Link to={map.href} className={`gap-1.5 ${DETAIL_LINK}`}>
          <MapIcon className="h-4 w-4" aria-hidden />
          Show {pinned} on the World Map: {map.zoneName}
        </Link>
      ) : null}
      {drop.lower > 0 ? <p className="text-xs text-muted-foreground">{lower}</p> : null}
    </div>
  );
}
