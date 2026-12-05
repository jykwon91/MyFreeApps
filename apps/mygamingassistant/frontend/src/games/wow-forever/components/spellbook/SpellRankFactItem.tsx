import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { SpellRankFact } from "@mygamingassistant/api-client/wow/types/spellbook/spellRankFact";

/** A rank's learn level or how it's learned, tagged Classic data when only Classic gives it. */
export default function SpellRankFactItem({ fact }: { fact: SpellRankFact }) {
  const testId = fact.kind === "cost" ? "spell-rank-cost" : undefined;
  if (fact.classicDetail === null) {
    return <span className={fact.kind === "levelUnknown" ? "text-muted-foreground" : undefined}>{fact.text}</span>;
  }
  return (
    <span className="inline-flex items-center gap-1" data-testid={testId}>
      {fact.text}
      <ProvenanceBadge provenance={PROVENANCE.classic} detail={fact.classicDetail} />
    </span>
  );
}
