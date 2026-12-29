import Card from "@/shared/components/ui/Card";
import PayoffWhichFirstRow from "./PayoffWhichFirstRow";
import type { usePayoffCalculator } from "./usePayoffCalculator";

export interface PayoffWhichFirstProps {
  calculator: ReturnType<typeof usePayoffCalculator>;
}

export default function PayoffWhichFirst({ calculator }: PayoffWhichFirstProps) {
  return (
    <Card className="p-4 sm:p-6">
      <div data-testid="payoff-which-first">
        <h2 className="text-base font-medium">Which first</h2>
        <p className="text-xs text-muted-foreground mt-0.5 mb-3">
          The same amounts applied to each loan on its own, highest rate first.
        </p>
        <ul className="space-y-2">
          {calculator.comparisons.map(({ mortgage, analysis }) => (
            <li key={mortgage.id}>
              <PayoffWhichFirstRow
                mortgage={mortgage}
                analysis={analysis}
                hasAmount={calculator.hasAmount}
                isSelected={mortgage.id === calculator.loan.id}
                onSelect={calculator.selectLoan}
              />
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
