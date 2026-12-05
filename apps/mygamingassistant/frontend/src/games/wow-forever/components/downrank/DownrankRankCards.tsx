import clsx from "clsx";
import DownrankBestChips from "@/games/wow-forever/components/downrank/DownrankBestChips";
import DownrankRankLabel from "@/games/wow-forever/components/downrank/DownrankRankLabel";
import { downrankRankFigures, isBestRank } from "@mygamingassistant/api-client/wow/lib/downrank/downrankRankFacts";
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
        const isBest = isBestRank(best, row.rank.rank);
        const figures = downrankRankFigures(row, amountWord);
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
              {[...figures.headline, ...figures.detail].map((figure) => (
                <div key={figure.key} className={clsx(figure.key === "bonus" && "col-span-2")}>
                  <dt className={TERM}>{figure.term}</dt>
                  <dd className={clsx(VALUE, figure.key === "total" && "font-medium")}>{figure.value}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
