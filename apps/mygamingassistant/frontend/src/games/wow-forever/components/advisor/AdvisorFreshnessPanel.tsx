import { freshnessNotes } from "@mygamingassistant/api-client/wow/lib/advisor/freshnessNotes";
import type { AdvisorFreshness } from "@mygamingassistant/api-client/wow/types/advisor/advisorFreshness";
import { ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";

/** How old each source is; old ones are marked in words as well as colour. */
export default function AdvisorFreshnessPanel({ freshness }: { freshness: AdvisorFreshness }) {
  return (
    <section aria-label={ADVISOR_COPY.freshnessLabel} data-testid="advisor-freshness" className="rounded-xl border bg-card p-4 text-sm">
      <dl className="space-y-1">
        {freshnessNotes(freshness).map((note) => (
          <div key={note.id} data-testid={`freshness-${note.id}`} data-stale={note.stale} className="sm:flex sm:gap-2">
            <dt className="font-medium">{note.label}:</dt>
            <dd className={note.stale ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}>{note.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
