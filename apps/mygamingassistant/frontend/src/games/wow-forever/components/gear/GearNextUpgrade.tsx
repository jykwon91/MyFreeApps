import type { ReactNode } from "react";
import clsx from "clsx";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import GearSourceChip from "@/games/wow-forever/components/gear/GearSourceChip";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import RequirementBadge from "@/games/wow-forever/components/shared/RequirementBadge";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { sourceChipKind } from "@mygamingassistant/api-client/wow/gear/gearSourceText";
import { needsText } from "@mygamingassistant/api-client/wow/lib/professions/skillRequirement";
import type { NextGearUpgrade } from "@mygamingassistant/api-client/wow/types/nextGearUpgrade";

/** "Next upgrade at level 38: Battle Healer's Cloak (135% of your best now)"; no percent with nothing to compare. */
export default function GearNextUpgrade({ upgrade, extra }: { upgrade: NextGearUpgrade; extra?: ReactNode }) {
  const line = (
    <p data-testid="gear-next-upgrade" className="flex flex-wrap items-center gap-1.5 border-t pt-3 text-sm">
      <span className="text-muted-foreground">
        {GEAR_COPY.nextUpgradeLead(upgrade.availableFromEstimated, upgrade.availableFrom)}
      </span>
      <span className={clsx("font-medium", QUALITY_TEXT_CLASSES[upgrade.item.quality])}>
        <ItemIcon itemId={upgrade.item.id} />
        {upgrade.item.name}
      </span>
      {upgrade.pctOfBest !== null ? <span className="text-xs text-muted-foreground">{GEAR_COPY.pctOfYourBest(upgrade.pctOfBest)}</span> : null}
      <GearSourceChip kind={sourceChipKind(upgrade.sources)} />
      {upgrade.facts.requires ? <RequirementBadge text={needsText(upgrade.facts.requires)} /> : null}
    </p>
  );
  if (!extra) return line;
  return (
    <div className="space-y-2">
      {line}
      {extra}
    </div>
  );
}
