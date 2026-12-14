import { useId, useState } from "react";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import PreBisChoiceView from "@/games/wow-forever/components/preBis/PreBisChoiceView";
import PreBisTick from "@/games/wow-forever/components/preBis/PreBisTick";
import ExpandToggle from "@/games/wow-forever/components/shared/ExpandToggle";
import { leftOutReason } from "@mygamingassistant/api-client/wow/lib/preBis/itemWays";
import { preBisWaySummary } from "@mygamingassistant/api-client/wow/lib/preBis/preBisWaySummary";
import type { OwnershipStatus } from "@mygamingassistant/api-client/wow/types/owned/ownershipStatus";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { PreBisSlot } from "@mygamingassistant/api-client/wow/types/preBis/preBisSlot";

interface PreBisSlotCardProps {
  slot: PreBisSlot;
  plan: PreBisPlan;
  checked: boolean;
  status: OwnershipStatus;
  /** The worn piece that scores as high or higher than the pick, when there is one. */
  coveredBy?: string;
  onToggle: () => void;
}

/** One slot: the pick and where it comes from in a line; every source, the next best and what was passed over behind "How to get it". */
export default function PreBisSlotCard({ slot, plan, checked, status, coveredBy, onToggle }: PreBisSlotCardProps) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const { pick, fallback, skipped } = slot;
  return (
    <li data-testid="pre-bis-slot" className="rounded-xl border bg-card p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{slot.label}</h3>
        {pick ? <PreBisTick label={pick.ranked.item.name} checked={checked} status={status} onToggle={onToggle} /> : null}
      </div>
      {pick ? (
        <p className="text-sm">
          <ItemNameLink itemId={pick.ranked.item.id} name={pick.ranked.item.name} item={pick.ranked.item} withIcon />
          <span className="text-muted-foreground"> · {preBisWaySummary(pick.ways)}</span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing for this slot has a known pre-raid way yet.</p>
      )}
      {coveredBy ? (
        <p className="text-sm" data-testid="pre-bis-covered">
          No need to get this: your {coveredBy} scores as high or higher on stats. Use and proc effects aren&apos;t counted.
        </p>
      ) : null}
      {pick && plan.clashes.has(pick.ranked.item.id) ? (
        <p className="text-sm">Same quest as {plan.clashes.get(pick.ranked.item.id)?.join(" and ")}: you can only choose one reward.</p>
      ) : null}
      <ExpandToggle expanded={open} controlsId={panel} collapsedLabel="How to get it" expandedLabel="Hide" onToggle={() => setOpen((v) => !v)} />
      {open ? (
        <div id={panel} className="space-y-4">
          {pick ? <PreBisChoiceView choice={pick} plan={plan} /> : null}
          {fallback ? (
            <section className="space-y-1">
              <h4 className="text-xs font-semibold uppercase">Next best</h4>
              <PreBisChoiceView choice={fallback} plan={plan} />
            </section>
          ) : null}
          {skipped.length > 0 ? (
            <section className="space-y-1 text-sm text-muted-foreground">
              <h4 className="text-xs font-semibold uppercase">Scores higher, but left out</h4>
              <ul>
                {skipped.map((c) => (
                  <li key={c.ranked.item.id}>
                    <ItemNameLink itemId={c.ranked.item.id} name={c.ranked.item.name} item={c.ranked.item} />:{" "}
                    {leftOutReason(c.ways)}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
