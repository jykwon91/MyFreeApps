import { Link } from "react-router-dom";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import PreBisTick from "@/games/wow-forever/components/preBis/PreBisTick";
import { heldItemIds } from "@mygamingassistant/api-client/wow/lib/owned/heldItemIds";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";

/** The pre-raid best-in-slot items still missing, sharing the Pre-raid BiS page's ticks. */
export default function RaidGearSummary({ plan, have, owned }: { plan: PreBisPlan; have: Checklist; owned: OwnedItems }) {
  const held = heldItemIds(owned);
  const missing = plan.slots.flatMap((slot) => {
    const item = slot.pick?.ranked.item;
    return item && !have.checked.has(String(item.id)) && !held.has(String(item.id)) ? [{ label: slot.label, item }] : [];
  });
  return (
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <p className="text-sm">
        How to get each one, the dungeon runs and the route are on the{" "}
        <Link to="/wow-forever/pre-bis" className="underline underline-offset-2">
          Pre-raid BiS plan
        </Link>
        .
      </p>
      {missing.length === 0 ? <p className="text-sm">You have every pre-raid pick.</p> : null}
      <ul className="grid gap-x-4 md:grid-cols-2">
        {missing.map(({ label, item }) => (
          <li key={label} data-testid="raid-prep-missing" className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>
              <span className="text-muted-foreground">{label}: </span>
              <ItemNameLink itemId={item.id} name={item.name} item={item} withIcon />
            </span>
            <PreBisTick label={item.name} checked={false} status={ownershipStatus(owned, item.id)} onToggle={() => have.toggle(String(item.id))} />
          </li>
        ))}
      </ul>
    </div>
  );
}
