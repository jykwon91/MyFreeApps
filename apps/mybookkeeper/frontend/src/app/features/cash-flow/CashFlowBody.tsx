import type { CashFlow } from "@mybookkeeper/api-client/types/cash-flow/cash-flow";
import { cashFlowChartRows } from "@mybookkeeper/api-client/utils/cashFlowChartRows";
import { formatAccountBalance } from "@mybookkeeper/api-client/utils/financialAccountFormat";
import FinancialAccountTotalTile from "@/app/features/financial-accounts/FinancialAccountTotalTile";
import EmptyState from "@/shared/components/ui/EmptyState";
import LoadErrorAlert from "@/shared/components/ui/LoadErrorAlert";
import { CASH_FLOW_TOTALS_GRID_CLASS } from "@/shared/lib/budget-pages";
import { CASH_FLOW_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import CashBasisNote from "./CashBasisNote";
import CashFlowChart from "./CashFlowChart";
import CashFlowSkeleton from "./CashFlowSkeleton";

export interface CashFlowBodyProps {
  data: CashFlow | undefined;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
}

export default function CashFlowBody({ data, isLoading, isError, isRetrying, onRetry }: CashFlowBodyProps) {
  if (isLoading) return <CashFlowSkeleton />;
  if (isError || !data) return <LoadErrorAlert message={MSG.loadFailed} isRetrying={isRetrying} onRetry={onRetry} />;

  const money = (cents: number) => formatAccountBalance(cents, data.currency);
  const { totals } = data;
  const isEmpty = totals.money_in_cents === 0 && totals.money_out_cents === 0;

  return (
    <div className="space-y-6">
      <CashBasisNote bankHistoryStart={data.bank_history_start} />
      <div className={CASH_FLOW_TOTALS_GRID_CLASS} data-testid="cash-flow-totals">
        <FinancialAccountTotalTile label={MSG.moneyIn} value={money(totals.money_in_cents)} testId="cash-flow-total-in" />
        <FinancialAccountTotalTile label={MSG.moneyOut} value={money(totals.money_out_cents)} testId="cash-flow-total-out" />
        <FinancialAccountTotalTile
          label={MSG.mortgagesLoans}
          value={money(totals.mortgages_loans_cents)}
          testId="cash-flow-total-loans"
        />
        <FinancialAccountTotalTile label={MSG.net} value={money(totals.net_cents)} testId="cash-flow-total-net" emphasis />
      </div>
      <div className="border rounded-lg p-4">
        {isEmpty ? <EmptyState message={MSG.empty} /> : <CashFlowChart rows={cashFlowChartRows(data.months)} />}
      </div>
    </div>
  );
}
