import { AlertBox } from "@platform/ui";
import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { savingsRunNotice } from "@mybookkeeper/api-client/utils/savingsView";

export interface SavingsRunStatusProps {
  runInProgress: SavingsOverview["run_in_progress"];
  latestRun: SavingsOverview["latest_run"];
}

/** A banner while a run is going, or a note when the last one didn't finish. Nothing otherwise. */
export default function SavingsRunStatus({ runInProgress, latestRun }: SavingsRunStatusProps) {
  const notice = savingsRunNotice({ run_in_progress: runInProgress, latest_run: latestRun });
  if (notice === null) return null;
  if (notice.kind === "running") {
    return (
      <AlertBox variant="info" role="status" data-testid="savings-running">
        {notice.message}
      </AlertBox>
    );
  }
  return (
    <AlertBox variant="warning" data-testid="savings-run-failed">
      {notice.message}
    </AlertBox>
  );
}
