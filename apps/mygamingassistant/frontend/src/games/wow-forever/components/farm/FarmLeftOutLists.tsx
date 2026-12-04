import FarmMobList from "@/games/wow-forever/components/farm/FarmMobList";
import InstanceDropList from "@/games/wow-forever/components/itemPages/InstanceDropList";
import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import type { FarmDrop } from "@mygamingassistant/api-client/wow/types/farm/farmDrop";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FarmLeftOutListsProps {
  name: string;
  drop: FarmDrop;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
}

/** The likeliest open-world mobs left out of the ranking, then the ones in dungeons and raids. */
export default function FarmLeftOutLists({ name, drop, farm, faction, level }: FarmLeftOutListsProps) {
  const counted = Object.values(drop.otherCounts).reduce((sum, n) => sum + (n ?? 0), 0);
  const onlySome = counted > drop.others.length;
  const outside = drop.others.length > 0;
  const inside = drop.instance.length > 0;
  return (
    <div className="space-y-3 pt-2">
      {outside && onlySome ? <p className="text-xs text-muted-foreground">The likeliest {drop.others.length}:</p> : null}
      {outside ? (
        <FarmMobList
          label={`Mobs left out of the ranking for ${name}`}
          mobs={drop.others}
          shown={drop.others.length}
          farm={farm}
          faction={faction}
          level={level}
        />
      ) : null}
      {inside ? <p className="text-sm font-medium">{FARM_TEXT.inside}</p> : null}
      {inside ? <InstanceDropList drops={drop.instance} more={drop.instanceMore} note="" /> : null}
    </div>
  );
}
