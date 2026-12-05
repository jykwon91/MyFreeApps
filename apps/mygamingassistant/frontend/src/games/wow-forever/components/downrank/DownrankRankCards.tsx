import clsx from "clsx";
import DownrankBestChips from "@/games/wow-forever/components/downrank/DownrankBestChips";
import DownrankRankLabel from "@/games/wow-forever/components/downrank/DownrankRankLabel";
import { formatAmount, formatCast, formatRate, formatShare } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFormat";
import type { DownrankBest } from "@mygamingassistant/api-client/wow/types/downrank/downrankBest";
import type { DownrankRow } from "@mygamingassistant/api-client/wow/types/downrank/downrankRow";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";

interface DownrankRankCardsProps {
  rows: readonly DownrankRow[];
  best: DownrankBest;
  amountWord: string;
}

const TERM = "text-xs text-muted-foreground";
const VALUE = "tabular-nums";

/** Every rank as a card, below `md` — the table's columns as label / value pairs. */
export default function DownrankRankCards({ rows, best, amountWord }: DownrankRankCardsProps) {
  return (
    <ul className="md:hidden space-y-3" aria-label={DOWNRANK_COPY.ranksListLabel}>
      {rows.map((row) => {
        const isBest = best.perMana === row.rank.rank || best.perSecond === row.rank.rank;
        return (
          <li
            key={row.rank.spell}
            data-testid="downrank-card"
            data-rank={row.rank.rank}
            className={clsx("rounded-xl border bg-card p-3 space-y-2", !row.learnable && "opacity-60", isBest && "border-foreground/40")}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <DownrankRankLabel row={row} />
              <DownrankBestChips rank={row.rank.rank} best={best} />
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              <div>
                <dt className={TERM}>{DOWNRANK_COPY.totalTerm(amountWord)}</dt>
                <dd className={clsx(VALUE, "font-medium")}>{formatAmount(row.amount)}</dd>
              </div>
              <div>
                <dt className={TERM}>{DOWNRANK_COPY.manaTerm}</dt>
                <dd className={VALUE}>{formatAmount(row.mana)}</dd>
              </div>
              <div>
                <dt className={TERM}>{DOWNRANK_COPY.perManaTerm}</dt>
                <dd className={VALUE}>{formatRate(row.perMana, 2)}</dd>
              </div>
              <div>
                <dt className={TERM}>{DOWNRANK_COPY.perSecondTerm}</dt>
                <dd className={VALUE}>{formatRate(row.perSecond, 1)}</dd>
              </div>
              <div>
                <dt className={TERM}>{DOWNRANK_COPY.baseTerm(amountWord)}</dt>
                <dd className={VALUE}>
                  {formatAmount(row.baseMin)}–{formatAmount(row.baseMax)} ({DOWNRANK_COPY.averageAmount(formatAmount(row.baseAvg))})
                </dd>
              </div>
              <div>
                <dt className={TERM}>{DOWNRANK_COPY.castTerm}</dt>
                <dd>{formatCast(row.rank)}</dd>
              </div>
              <div className="col-span-2">
                <dt className={TERM}>{DOWNRANK_COPY.bonusTerm}</dt>
                <dd className={VALUE}>
                  +{formatAmount(row.bonusAdded)} ({DOWNRANK_COPY.shareOfBonus(formatShare(row.effectiveCoefficient))})
                </dd>
              </div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
