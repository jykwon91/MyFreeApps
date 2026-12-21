import { closeRuleApplied } from "@mygamingassistant/api-client/wow/lib/gear/closeRuleApplied";
import type { ReactNode } from "react";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import GearItemRow from "@/games/wow-forever/components/gear/GearItemRow";
import GearNextUpgrade from "@/games/wow-forever/components/gear/GearNextUpgrade";
import GearUnknownEpics from "@/games/wow-forever/components/gear/GearUnknownEpics";
import type { NextGearUpgrade } from "@mygamingassistant/api-client/wow/types/nextGearUpgrade";
import type { GearSlotResult } from "@mygamingassistant/api-client/wow/types/gearSlotResult";
import type { RankedGearItem } from "@mygamingassistant/api-client/wow/types/rankedGearItem";

interface GearSlotCardProps {
  result: GearSlotResult;
  itemExtra?: (ranked: RankedGearItem | NextGearUpgrade) => ReactNode;
}

/** One equipment slot: its top items, the next upgrade (leveling) and unknown-source epics (level 60). */
export default function GearSlotCard({ result, itemExtra }: GearSlotCardProps) {
  const { group, top, nextUpgrade, unknownEpics } = result;
  const headingId = `gear-slot-${group.id}`;
  return (
    <section aria-labelledby={headingId} data-testid="gear-slot-card" className="rounded-xl border bg-card p-4 space-y-3 min-w-0">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="font-semibold">
          {group.label}
        </h2>
        {group.note ? <span className="text-xs text-muted-foreground">{group.note}</span> : null}
      </header>
      {top.length > 0 ? (
        <ol className="divide-y">
          {top.map((r, index) => (
            <GearItemRow
              key={r.item.id}
              ranked={r}
              isTop={index === 0}
              closeRuleApplied={closeRuleApplied(top, index)}
              extra={itemExtra?.(r)}
            />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">{GEAR_COPY.nothingToWear}</p>
      )}
      {nextUpgrade ? <GearNextUpgrade upgrade={nextUpgrade} extra={itemExtra?.(nextUpgrade)} /> : null}
      {unknownEpics.length > 0 ? <GearUnknownEpics items={unknownEpics} itemExtra={itemExtra} /> : null}
    </section>
  );
}
