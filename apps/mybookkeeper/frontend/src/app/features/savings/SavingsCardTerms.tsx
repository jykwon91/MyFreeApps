import type { SavingsCardDetails } from "@mybookkeeper/api-client/types/savings/savings-card-details";
import { savingsCardTerms } from "@mybookkeeper/api-client/utils/savingsView";
import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";

export interface SavingsCardTermsProps {
  details: SavingsCardDetails;
}

/** A credit card offer's terms; any the research didn't find are left out. */
export default function SavingsCardTerms({ details }: SavingsCardTermsProps) {
  const terms = savingsCardTerms(details);
  if (terms.length === 0) return null;

  return (
    <div className="space-y-1" data-testid="savings-card-terms">
      <h4 className="text-sm font-medium">{MSG.cardTerms}</h4>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        {terms.map((term) => (
          <div key={term.label} className="contents">
            <dt className="text-muted-foreground">{term.label}</dt>
            <dd>{term.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
