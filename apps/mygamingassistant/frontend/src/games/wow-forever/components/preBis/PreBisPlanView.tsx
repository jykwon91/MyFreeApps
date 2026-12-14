import { useMemo } from "react";
import OwnedBagsNotice from "@/games/wow-forever/components/owned/OwnedBagsNotice";
import PreBisEnchants from "@/games/wow-forever/components/preBis/PreBisEnchants";
import PreBisRoute from "@/games/wow-forever/components/preBis/PreBisRoute";
import PreBisRuns from "@/games/wow-forever/components/preBis/PreBisRuns";
import PreBisSlotCard from "@/games/wow-forever/components/preBis/PreBisSlotCard";
import { PRE_BIS_HAVE_STORAGE_KEY, PRE_BIS_ROUTE_START } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { heldItemIds } from "@mygamingassistant/api-client/wow/lib/owned/heldItemIds";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import { preBisPlanView } from "@mygamingassistant/api-client/wow/lib/preBis/preBisPlanView";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface PreBisPlanViewProps {
  plan: PreBisPlan;
  faction: PlayerFaction;
  warlock: boolean;
  /** What the selected character wears and carries. */
  items: OwnedItems;
  /** Picks the character has no need to get, with the worn piece that scores as high or higher. */
  covered: ReadonlyMap<number, string>;
}

const SECTION = "space-y-3 scroll-mt-4";
const SECTIONS = [
  ["slots", "Gear"],
  ["runs", "Dungeon runs"],
  ["route", "Route"],
  ["enchants", "Enchants"],
] as const;

/** Progress and next run first, then slots, dungeon runs, route and enchants. */
export default function PreBisPlanView({ plan, faction, warlock, items, covered }: PreBisPlanViewProps) {
  const have = useChecklist(PRE_BIS_HAVE_STORAGE_KEY);
  const ownedIds = useMemo(() => new Set([...have.checked, ...heldItemIds(items), ...[...covered.keys()].map(String)]), [have.checked, items, covered]);
  const { runs, route } = useMemo(() => preBisPlanView(plan, ownedIds, faction), [plan, ownedIds, faction]);
  const isDone = (id: number | undefined) => id !== undefined && ownedIds.has(String(id));
  const withPick = plan.slots.filter((s) => s.pick);
  const done = withPick.filter((s) => isDone(s.pick?.ranked.item.id)).length;
  const unknown = plan.slots.length - withPick.length;
  // Ticked slots sink to the bottom; the order is otherwise the character sheet's.
  const slots = [...plan.slots].sort((a, b) => Number(isDone(a.pick?.ranked.item.id)) - Number(isDone(b.pick?.ranked.item.id)));

  return (
    <div className="space-y-6">
      <OwnedBagsNotice owned={items} />
      <div className="rounded-xl border bg-card p-4 space-y-1" data-testid="pre-bis-summary">
        <p className="font-semibold">
          {done} / {withPick.length} slots done
          {unknown > 0 ? ` · ${unknown} with nothing known` : ""}
        </p>
        <p className="text-sm">{runs[0] ? `Next run: ${runs[0].instance.name} (${runs[0].slots} slots).` : "No dungeon run left on the list."}</p>
        <nav aria-label="On this page" className="flex flex-wrap gap-x-4 text-sm">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center underline underline-offset-2">
              {label}
            </a>
          ))}
        </nav>
      </div>
      <section id="slots" className={SECTION}>
        <h2 className="text-lg font-semibold">Gear, slot by slot</h2>
        <ul className="grid gap-3 md:grid-cols-2 items-start">
          {slots.map((slot) => {
            const id = String(slot.pick?.ranked.item.id);
            return (
              <PreBisSlotCard
                key={slot.label}
                slot={slot}
                plan={plan}
                checked={have.checked.has(id)}
                status={ownershipStatus(items, id)}
                coveredBy={slot.pick ? covered.get(slot.pick.ranked.item.id) : undefined}
                onToggle={() => have.toggle(id)}
              />
            );
          })}
        </ul>
      </section>
      <section id="runs" className={SECTION}>
        <h2 className="text-lg font-semibold">Dungeon runs</h2>
        <PreBisRuns runs={runs} clashes={plan.clashes} />
      </section>
      <section id="route" className={SECTION}>
        <h2 className="text-lg font-semibold">Route</h2>
        <PreBisRoute route={route} start={PRE_BIS_ROUTE_START[faction].name} warlock={warlock} />
      </section>
      <section id="enchants" className={SECTION}>
        <h2 className="text-lg font-semibold">Enchants</h2>
        <PreBisEnchants plan={plan} have={have} />
      </section>
    </div>
  );
}
