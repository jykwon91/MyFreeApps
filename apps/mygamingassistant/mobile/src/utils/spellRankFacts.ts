import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { SPELLBOOK_CLASSIC_DETAIL } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookProvenance";
import type { SpellbookRank } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookRank";
import type { SpellRankFact } from "../types/SpellRankFact";

export function spellLevelFact(level: number | null, classic: boolean): SpellRankFact {
  if (level === null) return { text: SPELLBOOK_COPY.levelUnknown, classicDetail: null };
  return { text: SPELLBOOK_COPY.level(level), classicDetail: classic ? SPELLBOOK_CLASSIC_DETAIL.level : null };
}

/** How a rank is learned: the Classic trainer's cost, a quest or a book, or a talent point. Null when not known. */
function learnFact({ learnedBy, cost }: SpellbookRank): SpellRankFact | null {
  if (learnedBy === "talent") return { text: SPELLBOOK_COPY.talentPoint, classicDetail: null };
  if (learnedBy === "trainer" && cost !== null) {
    const price = cost > 0 ? formatPrice(cost) : SPELLBOOK_COPY.freeCost;
    return { text: SPELLBOOK_COPY.trainerCost(price), classicDetail: SPELLBOOK_CLASSIC_DETAIL.cost };
  }
  if (learnedBy === "quest") return { text: SPELLBOOK_COPY.fromQuest, classicDetail: SPELLBOOK_CLASSIC_DETAIL.quest };
  if (learnedBy === "book") return { text: SPELLBOOK_COPY.fromBook, classicDetail: SPELLBOOK_CLASSIC_DETAIL.book };
  return null;
}

/** A rank's learn level (a talent point's rank has none to learn at) and how it's learned. */
export function spellRankFacts(rank: SpellbookRank): SpellRankFact[] {
  const level = rank.learnedBy === "talent" ? null : spellLevelFact(rank.level, rank.levelClassic);
  return [level, learnFact(rank)].filter((fact) => fact !== null);
}
