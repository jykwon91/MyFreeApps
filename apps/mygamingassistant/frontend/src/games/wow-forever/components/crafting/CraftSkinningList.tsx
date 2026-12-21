import { useState } from "react";
import FoodMobRow from "@/games/wow-forever/components/food/detail/FoodMobRow";
import { DETAIL_LINK } from "@/games/wow-forever/components/food/detail/detailStyles";
import { describeSkinning } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { SKINNING_BEASTS_SHOWN, SKINNING_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { skinningBeastNote } from "@mygamingassistant/api-client/wow/crafting/skinningBeasts";
import { farmSpots, hostileGroundLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { SkinningSource } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface CraftSkinningListProps {
  skinning: SkinningSource;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** Leather and hides: the level band, then a beast to skin per zone (closest to home first) with directions. */
export default function CraftSkinningList({ skinning, faction, zoneId, level }: CraftSkinningListProps) {
  const [showAll, setShowAll] = useState(false);
  const beasts = farmSpots(skinning, faction, zoneId, level);
  const hidden = showAll ? 0 : Math.max(0, beasts.length - SKINNING_BEASTS_SHOWN);
  return (
    <div className="space-y-2">
      <p className="text-sm">{describeSkinning(skinning)}</p>
      {beasts.length ? (
        <>
          <p className="text-xs text-muted-foreground">{SKINNING_TEXT.hint}</p>
          <ul className="space-y-2" aria-label={SKINNING_TEXT.listLabel}>
            {beasts.slice(0, beasts.length - hidden).map((m) => (
              <FoodMobRow
                key={m.name}
                mob={m}
                warning={m.spot ? hostileGroundLabel(m.spot, faction) : ""}
                note={skinningBeastNote(m, level)}
              />
            ))}
          </ul>
        </>
      ) : null}
      {hidden > 0 ? (
        <button type="button" className={DETAIL_LINK} onClick={() => setShowAll(true)}>
          {SKINNING_TEXT.showMore(hidden)}
        </button>
      ) : null}
    </div>
  );
}
