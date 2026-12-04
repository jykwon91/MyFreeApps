import { useState } from "react";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import FoodMobRow from "@/games/wow-forever/components/food/detail/FoodMobRow";
import { hostileGroundLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { farmRowNote } from "@mygamingassistant/api-client/wow/lib/farm/farmRowNotes";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { FarmMob } from "@mygamingassistant/api-client/wow/types/farm/farmMob";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FarmMobListProps {
  /** The list's name for screen readers. */
  label: string;
  mobs: readonly FarmMob[];
  /** How many rows before "Show all". */
  shown: number;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
}

/** Mobs in the order given, each with its drop chance, where it is and directions there. */
export default function FarmMobList({ label, mobs, shown, farm, faction, level }: FarmMobListProps) {
  const [all, setAll] = useState(false);
  const visible = all ? mobs : mobs.slice(0, shown);
  return (
    <div className="space-y-2">
      <ul className="space-y-2" aria-label={label}>
        {visible.map((mob) => (
          <FoodMobRow
            key={`${mob.name}-${mob.spot?.zoneId ?? ""}-${mob.kind}`}
            mob={mob}
            warning={mob.spot ? hostileGroundLabel(mob.spot, faction) : ""}
            note={farmRowNote(mob, mob.spot ? farm.continent(mob.spot.zoneId) : "", level)}
          />
        ))}
      </ul>
      {visible.length < mobs.length ? (
        <button type="button" className={DETAIL_LINK} onClick={() => setAll(true)}>
          Show all {mobs.length}
        </button>
      ) : null}
    </div>
  );
}
