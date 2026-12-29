import { cn } from "@platform/ui";
import { formatRatePct } from "@mybookkeeper/api-client/utils/mortgageFormat";
import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import type { PayoffAnalysis } from "@mybookkeeper/api-client/types/mortgage/payoff-analysis";
import { payoffRowOutcome } from "./payoff-row-outcome";

export interface PayoffWhichFirstRowProps {
  mortgage: Mortgage;
  analysis: PayoffAnalysis;
  hasAmount: boolean;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

export default function PayoffWhichFirstRow({ mortgage, analysis, hasAmount, isSelected, onSelect }: PayoffWhichFirstRowProps) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={() => onSelect(mortgage.id)}
      className={cn(
        "flex w-full min-h-[44px] flex-col gap-1 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted sm:flex-row sm:items-center sm:justify-between sm:gap-3",
        isSelected && "border-primary",
      )}
      data-testid={`payoff-row-${mortgage.id}`}
    >
      <span className="min-w-0">
        <span className="block truncate font-medium">{mortgage.property_name ?? "Unassigned property"}</span>
        <span className="block text-xs text-muted-foreground">
          {[
            mortgage.lender,
            mortgage.interest_rate === null ? null : formatRatePct(mortgage.interest_rate),
            mortgage.rate_type === "arm" ? "ARM" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <span className="shrink-0">{payoffRowOutcome(analysis, hasAmount)}</span>
    </button>
  );
}
