import OwnedBagsNotice from "@/games/wow-forever/components/owned/OwnedBagsNotice";
import PreBisEnchants from "@/games/wow-forever/components/preBis/PreBisEnchants";
import PreBisRoute from "@/games/wow-forever/components/preBis/PreBisRoute";
import PreBisRuns from "@/games/wow-forever/components/preBis/PreBisRuns";
import PreBisSlotCard from "@/games/wow-forever/components/preBis/PreBisSlotCard";
import { PRE_BIS_ROUTE_START, PRE_BIS_SECTIONS } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { usePreBisProgress } from "@mygamingassistant/api-client/wow/hooks/usePreBisProgress";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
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

/** Progress and next run first, then slots, dungeon runs, route and enchants. */
export default function PreBisPlanView({ plan, faction, warlock, items, covered }: PreBisPlanViewProps) {
  const { have, runs, route, slots, done, withPick, unknown } = usePreBisProgress(plan, items, covered, faction);

  return (
    <div className="space-y-6">
      <OwnedBagsNotice owned={items} />
      <div className="rounded-xl border bg-card p-4 space-y-1" data-testid="pre-bis-summary">
        <p className="font-semibold">
          {PRE_BIS_COPY.slotsDone(done, withPick, unknown)}
        </p>
        <p className="text-sm">{runs[0] ? PRE_BIS_COPY.nextRun(runs[0].instance.name, runs[0].slots) : PRE_BIS_COPY.noRunLeft}</p>
        <nav aria-label={PRE_BIS_COPY.onThisPage} className="flex flex-wrap gap-x-4 text-sm">
          {PRE_BIS_SECTIONS.map((id) => (
            <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center underline underline-offset-2">
              {PRE_BIS_COPY.sections[id].label}
            </a>
          ))}
        </nav>
      </div>
      <section id="slots" className={SECTION}>
        <h2 className="text-lg font-semibold">{PRE_BIS_COPY.sections.slots.heading}</h2>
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
        <h2 className="text-lg font-semibold">{PRE_BIS_COPY.sections.runs.heading}</h2>
        <PreBisRuns runs={runs} clashes={plan.clashes} />
      </section>
      <section id="route" className={SECTION}>
        <h2 className="text-lg font-semibold">{PRE_BIS_COPY.sections.route.heading}</h2>
        <PreBisRoute route={route} start={PRE_BIS_ROUTE_START[faction].name} warlock={warlock} />
      </section>
      <section id="enchants" className={SECTION}>
        <h2 className="text-lg font-semibold">{PRE_BIS_COPY.sections.enchants.heading}</h2>
        <PreBisEnchants plan={plan} have={have} />
      </section>
    </div>
  );
}
