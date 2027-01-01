import Card from "@/shared/components/ui/Card";
import PayoffResultBody, { type PayoffResultBodyProps } from "./PayoffResultBody";

export interface PayoffResultCardProps extends PayoffResultBodyProps {
  /** With other loans, the card says its figures leave them out. */
  hasOtherLoans: boolean;
}

export default function PayoffResultCard({ analysis, hasAmount, hasOtherLoans }: PayoffResultCardProps) {
  return (
    <Card className="p-4 sm:p-6">
      <div className="space-y-4" data-testid="payoff-result">
        <div>
          <h2 className="text-base font-medium">This loan on its own</h2>
          {hasOtherLoans ? (
            <p className="text-xs text-muted-foreground mt-0.5" data-testid="payoff-own-note">
              Only this loan, as if you had no others. &quot;Which first&quot; counts all your loans together, so its
              figures differ. Use it to choose a loan.
            </p>
          ) : null}
        </div>
        <PayoffResultBody analysis={analysis} hasAmount={hasAmount} />
      </div>
    </Card>
  );
}
