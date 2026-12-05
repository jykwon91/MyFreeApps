import clsx from "clsx";
import DownrankBestChips from "@/games/wow-forever/components/downrank/DownrankBestChips";
import DownrankRankLabel from "@/games/wow-forever/components/downrank/DownrankRankLabel";
import { formatAmount, formatCast, formatRate, formatShare } from "@mygamingassistant/api-client/wow/lib/downrank/downrankFormat";
import { isBestRank } from "@mygamingassistant/api-client/wow/lib/downrank/downrankRankFacts";
import type { DownrankBest } from "@mygamingassistant/api-client/wow/types/downrank/downrankBest";
import type { DownrankRow } from "@mygamingassistant/api-client/wow/types/downrank/downrankRow";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";

interface DownrankRankTableProps {
  rows: readonly DownrankRow[];
  best: DownrankBest;
  amountWord: string;
}

const HEAD = "px-3 py-2 text-left font-medium";
const CELL = "px-3 py-2 align-top tabular-nums";

/** Every rank in one table, from `md` up (phones get `DownrankRankCards`). */
export default function DownrankRankTable({ rows, best, amountWord }: DownrankRankTableProps) {
  return (
    <div className="hidden md:block overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <caption className="sr-only">{DOWNRANK_COPY.ranksListLabel}</caption>
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.rank}</th>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.manaTerm}</th>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.baseTerm(amountWord)}</th>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.castTerm}</th>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.bonusTerm}</th>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.totalTerm(amountWord)}</th>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.perManaTerm}</th>
            <th scope="col" className={HEAD}>{DOWNRANK_COPY.perSecondTerm}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isBest = isBestRank(best, row.rank.rank);
            return (
              <tr
                key={row.rank.spell}
                data-testid="downrank-row"
                data-rank={row.rank.rank}
                className={clsx("border-b last:border-b-0", !row.learnable && "text-muted-foreground opacity-60", isBest && "bg-muted/40")}
              >
                <th scope="row" className={clsx(CELL, "text-left font-normal")}>
                  <span className="flex flex-col gap-1">
                    <DownrankRankLabel row={row} />
                    <DownrankBestChips rank={row.rank.rank} best={best} />
                  </span>
                </th>
                <td className={CELL}>{formatAmount(row.mana)}</td>
                <td className={CELL}>
                  {formatAmount(row.baseMin)}–{formatAmount(row.baseMax)}
                  <span className="block text-xs text-muted-foreground">{DOWNRANK_COPY.averageAmount(formatAmount(row.baseAvg))}</span>
                </td>
                <td className={CELL}>{formatCast(row.rank)}</td>
                <td className={CELL}>
                  +{formatAmount(row.bonusAdded)}
                  <span className="block text-xs text-muted-foreground">{DOWNRANK_COPY.shareOfBonus(formatShare(row.effectiveCoefficient))}</span>
                </td>
                <td className={clsx(CELL, "font-medium")}>{formatAmount(row.amount)}</td>
                <td className={CELL} data-testid="downrank-per-mana">{formatRate(row.perMana, 2)}</td>
                <td className={CELL}>{formatRate(row.perSecond, 1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
