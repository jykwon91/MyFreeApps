import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { formatSavingsRange } from "@mybookkeeper/api-client/utils/savingsFormat";
import { lastResearchedText, nextResearchText, runsLeftText } from "@mybookkeeper/api-client/utils/savingsView";
import FinancialAccountTotalTile from "@/app/features/financial-accounts/FinancialAccountTotalTile";
import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import SavingsResearchNowButton from "./SavingsResearchNowButton";
import SavingsResearchToggle from "./SavingsResearchToggle";

export interface SavingsHeaderProps {
  overview: SavingsOverview;
}

/** The total the open ideas add up to, when research last ran and runs next, and "Research now". */
export default function SavingsHeader({ overview }: SavingsHeaderProps) {
  const limitReached = overview.manual_runs_left === 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <FinancialAccountTotalTile
          label={MSG.totalLabel}
          value={formatSavingsRange(overview.total_savings_low_cents, overview.total_savings_high_cents)}
          testId="savings-total"
          emphasis
        />
        <FinancialAccountTotalTile label={MSG.lastResearched} value={lastResearchedText(overview)} testId="savings-last-researched" />
        <FinancialAccountTotalTile label={MSG.nextResearch} value={nextResearchText(overview)} testId="savings-next-research" />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SavingsResearchNowButton runInProgress={overview.run_in_progress} limitReached={limitReached} />
        <p className="text-xs text-muted-foreground" data-testid="savings-runs-left">
          {runsLeftText(overview)}
        </p>
        <div className="sm:ml-auto">
          <SavingsResearchToggle turnOn={false} />
        </div>
      </div>
    </div>
  );
}
