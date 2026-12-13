import AdviceGroupSection from "@/games/wow-forever/components/advisor/AdviceGroupSection";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import { ADVICE_GROUPS } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import type { Advice } from "@mygamingassistant/api-client/wow/types/advisor/advice";

/** The flags by group, then what couldn't be checked. */
export default function AdvisorAdvice({ advice }: { advice: Advice }) {
  return (
    <>
      {advice.flags.length === 0 ? <EmptyStateNote message="Nothing to flag from what could be checked." /> : null}
      {ADVICE_GROUPS.map((group) => {
        const flags = advice.flags.filter((f) => f.group === group.id);
        return flags.length === 0 ? null : <AdviceGroupSection key={group.id} group={group} flags={flags} />;
      })}
      {advice.unknowns.length > 0 ? (
        <section aria-labelledby="advice-unknowns" className="rounded-xl border bg-card p-4 space-y-2 text-sm">
          <h2 id="advice-unknowns" className="text-lg font-semibold">
            Not checked
          </h2>
          <ul className="space-y-1">
            {advice.unknowns.map((unknown) => (
              <li key={unknown.id}>
                <span className="font-medium">{unknown.title}:</span> {unknown.reason}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
