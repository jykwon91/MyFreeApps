import type { ReactNode } from "react";
import clsx from "clsx";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import GearSourceChip from "@/games/wow-forever/components/gear/GearSourceChip";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { describeSource, pctLabel, sourceChipKind } from "@mygamingassistant/api-client/wow/gear/gearSourceText";
import { gearLevelLabel } from "@mygamingassistant/api-client/wow/lib/gear/gearItemText";
import type { RankedGearItem } from "@mygamingassistant/api-client/wow/types/rankedGearItem";

const BADGE = "inline-block rounded border px-1.5 py-0.5 text-xs text-muted-foreground";

interface GearItemRowProps {
  ranked: RankedGearItem;
  /** The card's first item. */
  isTop: boolean;
  /**
   * True when this top pick ranks above a higher-scoring no-source item due
   * to the close rule. Used to explain the preference in the label.
   */
  closeRuleApplied?: boolean;
  /** Shown under the item (the Playstyle builds page's "Where to get it"). */
  extra?: ReactNode;
}

/** One ranked item: name, level, how it compares, where it comes from. */
export default function GearItemRow({ ranked, isTop, closeRuleApplied = false, extra }: GearItemRowProps) {
  const { item, facts, sources } = ranked;
  const level = gearLevelLabel(item.requiredLevel, ranked.availableFrom, ranked.availableFromEstimated);
  return (
    <li data-testid="gear-item-row" className="space-y-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <ItemNameLink itemId={item.id} name={item.name} item={item} className={clsx("font-medium", QUALITY_TEXT_CLASSES[item.quality])} withIcon />
        <span className="text-xs text-muted-foreground tabular-nums">
          {GEAR_COPY.scoreLine(pctLabel(ranked.pctOfBest, isTop, closeRuleApplied), ranked.score)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span>{level}</span>
        <GearSourceChip kind={sourceChipKind(sources)} />
        {facts.bindOnPickup ? <span className={BADGE}>{GEAR_COPY.bindOnPickup}</span> : null}
        {facts.requires ? (
          <span className={BADGE}>
            {GEAR_COPY.needs(facts.requires.skill, facts.requires.rank)}
          </span>
        ) : null}
        {facts.reputation ? (
          <span className={BADGE}>
            {GEAR_COPY.reputation(facts.reputation.rank, facts.reputation.faction)}
          </span>
        ) : null}
        {facts.pvp ? <span className={BADGE}>{GEAR_COPY.pvp}</span> : null}
      </div>
      {sources.length > 0 ? (
        <ul className="text-xs text-muted-foreground space-y-0.5">
          {sources.map((source, index) => (
            // Two quests can read the same (same title and level, different side).
            <li key={`${index}-${describeSource(source)}`}>{describeSource(source)}</li>
          ))}
        </ul>
      ) : null}
      {extra}
    </li>
  );
}
