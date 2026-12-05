import type { SpellRankFactKind } from "./spellRankFactKind";

/** One thing said about a spell rank, with the note under its "Classic data" tag when only Classic gives it. */
export interface SpellRankFact {
  kind: SpellRankFactKind;
  text: string;
  classicDetail: string | null;
}
