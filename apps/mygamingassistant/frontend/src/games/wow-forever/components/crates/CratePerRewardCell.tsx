import { Skeleton } from "@platform/ui";
import { formatCrateCost } from "@mygamingassistant/api-client/wow/lib/crates/formatCrateCost";
import { CRATE_NO_PER_REWARD } from "@mygamingassistant/api-client/wow/data/professions/crates/cratesCopy";
import type { CrateRow } from "@mygamingassistant/api-client/wow/types/crates/crateRow";

interface CratePerRewardCellProps {
  row: CrateRow;
  loading: boolean;
}

/** What one reward costs (the total after the refund over the crate's rewards), the figure the grid is ordered by. A phone card adds the reward count. */
export default function CratePerRewardCell({ row, loading }: CratePerRewardCellProps) {
  if (loading) return <Skeleton className="h-6 w-20" />;
  return (
    <div className="flex flex-wrap items-baseline gap-x-2">
      {row.costPerReward === null ? (
        <span className="text-sm italic text-muted-foreground">{CRATE_NO_PER_REWARD}</span>
      ) : (
        <span className="text-xl font-bold tabular-nums text-primary lg:text-base" data-testid="crate-per-reward">
          {formatCrateCost(row.costPerReward)}
          <span className="text-sm font-medium lg:hidden"> per reward</span>
        </span>
      )}
      <span className="text-xs text-muted-foreground lg:hidden" data-testid="crate-reward-phone">
        {row.reward} rewards
      </span>
    </div>
  );
}
