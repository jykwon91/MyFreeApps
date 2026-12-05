import { DOWNRANK_COPY } from "../../data/downrank/downrankCopy";
import type { DownrankBest } from "../../types/downrank/downrankBest";
import type { DownrankSuggestion } from "../../types/downrank/downrankSuggestion";

/** The suggestions in one sentence, for a screen reader to hear when they change. */
export function downrankSuggestionSpeech(spellName: string, picks: readonly DownrankSuggestion[], firstLevel: number): string {
  if (picks.length === 0) return DOWNRANK_COPY.learnSpellAt(spellName, firstLevel);
  return `${spellName}. ${picks.map((pick) => `${pick.label}: ${DOWNRANK_COPY.rankNumber(pick.rank)}`).join(". ")}`;
}

/** The ranks to suggest: one when the same rank wins both ways, none while no rank is learnable. */
export function downrankSuggestions(best: DownrankBest, amountWord: string): DownrankSuggestion[] {
  if (best.perMana === null || best.perSecond === null) return [];
  if (best.perMana === best.perSecond) {
    return [{ key: "both", label: DOWNRANK_COPY.mostBoth(amountWord), rank: best.perMana }];
  }
  return [
    { key: "mana", label: DOWNRANK_COPY.mostPerMana(amountWord), rank: best.perMana },
    { key: "speed", label: DOWNRANK_COPY.mostPerSecond(amountWord), rank: best.perSecond },
  ];
}
