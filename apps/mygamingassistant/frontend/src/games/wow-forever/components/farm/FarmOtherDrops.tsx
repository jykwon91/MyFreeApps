import { useState } from "react";
import FarmMobList from "@/games/wow-forever/components/farm/FarmMobList";
import InstanceDropList from "@/games/wow-forever/components/itemPages/InstanceDropList";
import { FARM_TEXT } from "@/games/wow-forever/data/farm/farmConfig";
import { levelRange } from "@/games/wow-forever/food/recipeSources";
import { otherCountsText } from "@/games/wow-forever/lib/farm/farmRowNotes";
import type { FarmDrop } from "@/games/wow-forever/types/farm/farmDrop";
import type { FarmLookup } from "@/games/wow-forever/types/farm/farmLookup";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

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
  const counted = Object.values(drop.otherCounts).reduce((sum, n) => sum + (n ?? 0), 0);
  const inside = drop.instance.length + drop.instanceMore;
  const summary = [otherCountsText(drop.otherCounts), inside ? `${inside} in dungeons and raids` : ""].filter(Boolean).join(", ");
  return (
    <div className="space-y-2">
      {summary ? (
        <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} data-testid="farm-others">
          <summary className="min-h-[44px] cursor-pointer py-2.5 text-sm marker:text-muted-foreground sm:min-h-0 sm:py-1">
            <span className="font-medium">{FARM_TEXT.otherMobs}:</span> <span className="text-muted-foreground">{summary}</span>
          </summary>
          <div className="space-y-3 pt-2">
            {drop.others.length ? (
              <div className="space-y-2">
                {counted > drop.others.length ? <p className="text-xs text-muted-foreground">The likeliest {drop.others.length}:</p> : null}
                <FarmMobList
                  label={`Mobs left out of the ranking for ${name}`}
                  mobs={drop.others}
                  shown={drop.others.length}
                  farm={farm}
                  faction={faction}
                  level={level}
                />
              </div>
            ) : null}
            {drop.instance.length ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">{FARM_TEXT.inside}</p>
                <InstanceDropList drops={drop.instance} more={drop.instanceMore} note="" />
              </div>
            ) : null}
          </div>
        </details>
      ) : null}
      {drop.unplaced ? (
        <p className="text-xs text-muted-foreground">
          {drop.unplaced === 1 ? "1 summoned, scripted or event mob" : `${drop.unplaced} summoned, scripted or event mobs`} with no fixed spawn can also drop it.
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
