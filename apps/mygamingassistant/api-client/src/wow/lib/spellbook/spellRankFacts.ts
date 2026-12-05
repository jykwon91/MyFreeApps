import { formatPrice } from "../../crafting/matPrices";
import { SPELLBOOK_COPY } from "../../data/spellbook/spellbookCopy";
import { SPELLBOOK_CLASSIC_DETAIL } from "../../data/spellbook/spellbookProvenance";
import type { SpellbookRank } from "../../types/spellbook/spellbookRank";
import type { SpellRankFact } from "../../types/spellbook/spellRankFact";

function levelFact({ level, levelClassic }: SpellbookRank): SpellRankFact {
  if (level === null) return { kind: "levelUnknown", text: SPELLBOOK_COPY.levelUnknown, classicDetail: null };
  return { kind: "level", text: SPELLBOOK_COPY.level(level), classicDetail: levelClassic ? SPELLBOOK_CLASSIC_DETAIL.level : null };
}

/** How a rank is learned: the Classic trainer's cost, a quest or a book, or a talent point. Null when not known. */
function learnFact({ learnedBy, cost }: SpellbookRank): SpellRankFact | null {
  if (learnedBy === "talent") return { kind: "talent", text: SPELLBOOK_COPY.talentPoint, classicDetail: null };
  if (learnedBy === "trainer" && cost !== null) {
    const price = cost > 0 ? formatPrice(cost) : SPELLBOOK_COPY.freeCost;
    return { kind: "cost", text: SPELLBOOK_COPY.trainerCost(price), classicDetail: SPELLBOOK_CLASSIC_DETAIL.cost };
  }
  if (learnedBy === "quest") return { kind: "quest", text: SPELLBOOK_COPY.fromQuest, classicDetail: SPELLBOOK_CLASSIC_DETAIL.quest };
  if (learnedBy === "book") return { kind: "book", text: SPELLBOOK_COPY.fromBook, classicDetail: SPELLBOOK_CLASSIC_DETAIL.book };
  return null;
}

/** A rank's learn level (a talent point's rank has none to learn at) and how it's learned. */
export function spellRankFacts(rank: SpellbookRank): SpellRankFact[] {
  const level = rank.learnedBy === "talent" ? null : levelFact(rank);
  return [level, learnFact(rank)].filter((fact) => fact !== null);
}
