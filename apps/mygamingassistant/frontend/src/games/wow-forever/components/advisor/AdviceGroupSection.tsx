import { useState } from "react";
import { Button } from "@platform/ui";
import AdviceFlagCard from "@/games/wow-forever/components/advisor/AdviceFlagCard";
import { FLAGS_SHOWN } from "@mygamingassistant/api-client/wow/data/advisor/advisorConfig";
import { ADVISOR_COPY, type ADVICE_GROUPS } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import type { AdviceFlag } from "@mygamingassistant/api-client/wow/types/advisor/adviceFlag";

interface AdviceGroupSectionProps {
  group: (typeof ADVICE_GROUPS)[number];
  flags: AdviceFlag[];
}

/** One group's cards, best first: a few, then the rest on request. */
export default function AdviceGroupSection({ group, flags }: AdviceGroupSectionProps) {
  const [all, setAll] = useState(false);
  const shown = all ? flags : flags.slice(0, FLAGS_SHOWN);
  return (
    <section aria-labelledby={`advice-${group.id}`} className="space-y-2">
      <h2 id={`advice-${group.id}`} className="text-lg font-semibold">
        {group.title} ({flags.length})
      </h2>
      {group.note ? <p className="text-sm text-muted-foreground">{group.note}</p> : null}
      <ul className="space-y-3">
        {shown.map((flag) => (
          <AdviceFlagCard key={flag.id} flag={flag} />
        ))}
      </ul>
      {flags.length > FLAGS_SHOWN ? (
        <Button type="button" variant="secondary" size="sm" onClick={() => setAll(!all)} aria-expanded={all} className="min-h-[44px]">
          {all ? ADVISOR_COPY.showFewer : ADVISOR_COPY.showMore(flags.length - FLAGS_SHOWN)}
        </Button>
      ) : null}
    </section>
  );
}
