import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import Card from "@/shared/components/ui/Card";
import { armRateNote } from "./arm-rate-note";

export interface PayoffBeforeYouPayProps {
  loan: Mortgage;
}

export default function PayoffBeforeYouPay({ loan }: PayoffBeforeYouPayProps) {
  return (
    <Card className="p-4 sm:p-6">
      <div data-testid="payoff-before-you-pay">
        <h2 className="text-base font-medium mb-2">Before you pay</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Mark the extra money &quot;principal only&quot;.</li>
          <li>Check the loan for a prepayment penalty.</li>
          <li>Extra payments don&apos;t usually lower the required payment, and the cash is hard to get back.</li>
          <li>On a low-rate loan, savings that earn more after tax may beat paying early.</li>
          {loan.rate_type === "arm" ? (
            <li data-testid="payoff-arm-note">
              {armRateNote(loan.fixed_until)}
            </li>
          ) : null}
        </ul>
      </div>
    </Card>
  );
}
