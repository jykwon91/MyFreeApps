import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import PayoffBeforeYouPay from "./PayoffBeforeYouPay";
import PayoffInputsCard from "./PayoffInputsCard";
import PayoffResultCard from "./PayoffResultCard";
import PayoffWhichFirst from "./PayoffWhichFirst";
import { usePayoffCalculator } from "./usePayoffCalculator";

export interface PayoffCalculatorProps {
  /** Never empty. */
  mortgages: readonly Mortgage[];
}

export default function PayoffCalculator({ mortgages }: PayoffCalculatorProps) {
  const calculator = usePayoffCalculator(mortgages);
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <PayoffInputsCard mortgages={calculator.loans} calculator={calculator} />
      <div className="min-w-0 space-y-6">
        <PayoffResultCard
          analysis={calculator.analysis}
          hasAmount={calculator.hasAmount}
          hasOtherLoans={mortgages.length > 1}
        />
        {mortgages.length > 1 ? <PayoffWhichFirst calculator={calculator} /> : null}
        <PayoffBeforeYouPay loan={calculator.loan} />
      </div>
    </div>
  );
}
