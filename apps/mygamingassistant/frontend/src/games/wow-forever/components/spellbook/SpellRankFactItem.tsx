import ClassicTagged from "@/games/wow-forever/components/spellbook/ClassicTagged";
import type { SpellRankFact } from "@mygamingassistant/api-client/wow/types/spellbook/spellRankFact";

/** A rank's learn level or how it's learned, tagged Classic data when only Classic gives it. */
export default function SpellRankFactItem({ fact }: { fact: SpellRankFact }) {
  if (fact.classicDetail === null) {
    return <span className={fact.kind === "levelUnknown" ? "text-muted-foreground" : undefined}>{fact.text}</span>;
  }
  return <ClassicTagged text={fact.text} detail={fact.classicDetail} testId={fact.kind === "cost" ? "spell-rank-cost" : undefined} />;
}
