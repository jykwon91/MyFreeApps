import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { DOWNRANK_PROVENANCE_DETAIL } from "@mygamingassistant/api-client/wow/data/downrank/downrankLabels";
import type { DownrankRow } from "@mygamingassistant/api-client/wow/types/downrank/downrankRow";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";

interface DownrankRankLabelProps {
  row: DownrankRow;
}

/** "Rank 2", when it's learned and how long it keeps its full bonus; a Classic rank carries its badge. */
export default function DownrankRankLabel({ row }: DownrankRankLabelProps) {
  const { rank } = row;
  return (
    <span className="flex flex-col gap-0.5">
      <span className="font-medium">
        {DOWNRANK_COPY.rankNumber(rank.rank)}{" "}
        {rank.from === "classic" ? <ProvenanceBadge provenance="classic" detail={DOWNRANK_PROVENANCE_DETAIL.classicRank} /> : null}
      </span>
      <span className="text-xs text-muted-foreground">
        {row.learnable ? DOWNRANK_COPY.learnedAt(rank.level) : DOWNRANK_COPY.learnAt(rank.level)}
        {rank.fullBonusUntil !== null ? ` · ${DOWNRANK_COPY.fullBonusTo(rank.fullBonusUntil)}` : ""}
      </span>
    </span>
  );
}
