import { formatLoanMonth } from "@mybookkeeper/api-client/utils/mortgageFormat";
import Card from "@/shared/components/ui/Card";
import PayoffWhichFirstRow from "./PayoffWhichFirstRow";
import { payoffStartRows } from "./payoff-start-rows";
import type { usePayoffCalculator } from "./usePayoffCalculator";

export interface PayoffWhichFirstProps {
  calculator: ReturnType<typeof usePayoffCalculator>;
}

export default function PayoffWhichFirst({ calculator }: PayoffWhichFirstProps) {
  const { startComparison, hasAmount, loans } = calculator;
  const rows = payoffStartRows(loans, calculator.analyze, startComparison, hasAmount);
  return (
    <Card className="p-4 sm:p-6">
      <div data-testid="payoff-which-first">
        <h2 className="text-base font-medium">Which first</h2>
        <div className="text-xs text-muted-foreground mt-0.5 mb-3 space-y-1">
          <p>
            All your loans together. The extra and lump sum go to the loan you start with. When a loan is paid off, its
            payment and the extra move to the highest rate still open.
          </p>
          <p>
            Savings are against paying only the required payments, with paid-off payments moving the same way.
            {loans.some((loan) => loan.rate_type === "arm") ? " Today's rates are used throughout." : null}
          </p>
          {startComparison.baseline ? (
            <p data-testid="payoff-baseline">
              Required payments only: debt-free {formatLoanMonth(startComparison.baseline.debtFreeDate)}.
            </p>
          ) : null}
          {startComparison.starts.length < loans.length ? (
            <p data-testid="payoff-left-out">Loans that need something below are left out of the totals.</p>
          ) : null}
        </div>
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.mortgage.id}>
              <PayoffWhichFirstRow
                row={row}
                isSelected={row.mortgage.id === calculator.loan.id}
                onSelect={calculator.selectLoan}
              />
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
