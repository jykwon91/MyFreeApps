import { useState } from "react";
import FarmLeftOutLists from "@/games/wow-forever/components/farm/FarmLeftOutLists";
import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { levelRange } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { otherCountsText } from "@mygamingassistant/api-client/wow/lib/farm/farmRowNotes";
import type { FarmDrop } from "@mygamingassistant/api-client/wow/types/farm/farmDrop";
import type { FarmLookup } from "@mygamingassistant/api-client/wow/types/farm/farmLookup";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FarmOtherDropsProps {
  name: string;
  drop: FarmDrop;
  farm: FarmLookup;
  faction: PlayerFaction;
  level: number | null;
  /** Starts open: there's no ranked mob and nothing easier. */
  defaultOpen: boolean;
}

/** Everything else that drops it, kept out of the ranking and saying why. */
export default function FarmOtherDrops({ name, drop, farm, faction, level, defaultOpen }: FarmOtherDropsProps) {
  const [open, setOpen] = useState(defaultOpen);
  const inside = drop.instance.length + drop.instanceMore;
  const summary = [otherCountsText(drop.otherCounts), inside ? `${inside} in dungeons and raids` : ""].filter(Boolean).join(", ");
  const unplaced = drop.unplaced === 1 ? "1 summoned, scripted or event mob" : `${drop.unplaced} summoned, scripted or event mobs`;
  return (
    <div className="space-y-2">
      {summary ? (
        <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="farm-others">
          <summary className="min-h-[44px] cursor-pointer py-2.5 text-sm marker:text-muted-foreground sm:min-h-0 sm:py-1">
            <span className="font-medium">{FARM_TEXT.otherMobs}:</span> <span className="text-muted-foreground">{summary}</span>
          </summary>
          <FarmLeftOutLists name={name} drop={drop} farm={farm} faction={faction} level={level} />
        </details>
      ) : null}
      {drop.unplaced ? (
        <p className="text-xs text-muted-foreground">
          {unplaced} with no fixed spawn can also drop it.
        </p>
      ) : null}
      {drop.world ? (
        <p className="text-xs text-muted-foreground">
          It's also in shared world-drop loot on mobs {levelRange(drop.world)}. The chances above already count that.
        </p>
      ) : null}
    </div>
  );
}
