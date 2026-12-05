import { DOWNRANK_COPY } from "../../data/downrank/downrankCopy";
import type { DownrankBest } from "../../types/downrank/downrankBest";
import type { DownrankFigures } from "../../types/downrank/downrankFigures";
import type { DownrankRow } from "../../types/downrank/downrankRow";
import { formatAmount, formatCast, formatRate, formatShare } from "./downrankFormat";

/** Whether a rank is one of the two highlighted ones. */
export function isBestRank(best: DownrankBest, rank: number): boolean {
  return best.perMana === rank || best.perSecond === rank;
}

/** "Learned at 14 · full bonus to 24", or "Learn at 22" for a rank above the character. */
export function downrankRankLevelLine({ rank, learnable }: DownrankRow): string {
  const learned = learnable ? DOWNRANK_COPY.learnedAt(rank.level) : DOWNRANK_COPY.learnAt(rank.level);
  if (rank.fullBonusUntil === null) return learned;
  return `${learned} · ${DOWNRANK_COPY.fullBonusTo(rank.fullBonusUntil)}`;
}

/** A rank's figures as term and value, for a card. */
export function downrankRankFigures(row: DownrankRow, amountWord: string): DownrankFigures {
  const range = `${formatAmount(row.baseMin)}–${formatAmount(row.baseMax)}`;
  return {
    headline: [
      { key: "total", term: DOWNRANK_COPY.totalTerm(amountWord), value: formatAmount(row.amount) },
      { key: "mana", term: DOWNRANK_COPY.manaTerm, value: formatAmount(row.mana) },
      { key: "perMana", term: DOWNRANK_COPY.perManaTerm, value: formatRate(row.perMana, 2) },
      { key: "perSecond", term: DOWNRANK_COPY.perSecondTerm, value: formatRate(row.perSecond, 1) },
    ],
    detail: [
      { key: "base", term: DOWNRANK_COPY.baseTerm(amountWord), value: `${range} (${DOWNRANK_COPY.averageAmount(formatAmount(row.baseAvg))})` },
      { key: "cast", term: DOWNRANK_COPY.castTerm, value: formatCast(row.rank) },
      {
        key: "bonus",
        term: DOWNRANK_COPY.bonusTerm,
        value: `+${formatAmount(row.bonusAdded)} (${DOWNRANK_COPY.shareOfBonus(formatShare(row.effectiveCoefficient))})`,
      },
    ],
  };
}
