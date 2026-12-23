import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import PreBisTick from "@/games/wow-forever/components/preBis/PreBisTick";
import PreBisChoiceView from "@/games/wow-forever/components/preBis/PreBisChoiceView";
import { fireResistance } from "@mygamingassistant/api-client/wow/lib/raidPrep/fireResistance";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { usePreBisPlan } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import { loadResistGear } from "@mygamingassistant/api-client/wow/lib/raidPrep/loadResistGear";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";

interface RaidResistGearProps {
  data: GearDataState;
  settings: GearSettings;
  have: Checklist;
  owned: OwnedItems;
}

/** Per slot, the fire resistance piece this class can get before raiding, and how. */
export default function RaidResistGear({ data, settings, have, owned }: RaidResistGearProps) {
  const state = usePreBisPlan(data, settings, loadResistGear);
  if (state.status === "loading") return <div className="h-32 animate-pulse rounded-xl bg-muted" data-testid="raid-prep-resist-skeleton" />;
  if (state.status === "error") {
    return <LoadErrorRetry message={RAID_PREP_COPY.resistLoadError} onRetry={state.retry} retrying={state.retrying} />;
  }
  const picks = state.plan.slots.flatMap((slot) => (slot.pick ? [{ label: slot.label, choice: slot.pick }] : []));
  return (
    <ul className="grid items-start gap-2 md:grid-cols-2">
      {picks.map(({ label, choice }) => {
        const { item } = choice.ranked;
        const id = String(item.id);
        return (
          <li key={label} data-testid="raid-prep-resist-item" className="space-y-1 rounded-xl border bg-card p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="text-muted-foreground">{label}: </span>
                <ItemNameLink itemId={item.id} name={item.name} item={item} withIcon /> {RAID_PREP_COPY.fireResist(fireResistance(item))}
              </span>
              <PreBisTick label={item.name} checked={have.checked.has(id)} status={ownershipStatus(owned, id)} onToggle={() => have.toggle(id)} />
            </div>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-2">{RAID_PREP_COPY.howToGet}</summary>
              <PreBisChoiceView choice={choice} plan={state.plan} />
            </details>
          </li>
        );
      })}
    </ul>
  );
}
