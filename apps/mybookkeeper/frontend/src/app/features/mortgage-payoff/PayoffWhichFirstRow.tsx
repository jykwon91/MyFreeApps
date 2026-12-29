import { cn } from "@platform/ui";
import { formatRatePct } from "@mybookkeeper/api-client/utils/mortgageFormat";
import Badge from "@/shared/components/ui/Badge";
import type { PayoffStartRow } from "@/shared/types/mortgage/payoff-start-row";

export interface PayoffWhichFirstRowProps {
  row: PayoffStartRow;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

export default function PayoffWhichFirstRow({ row, isSelected, onSelect }: PayoffWhichFirstRowProps) {
  const { mortgage } = row;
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
            row.rate === null ? null : formatRatePct(row.rate),
            mortgage.rate_type === "arm" ? "ARM" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </span>
      <span className="shrink-0 sm:text-right">
        {row.isBest ? <Badge label="Best" color="green" /> : null}
        <span className="block font-medium">{row.outcome}</span>
        {row.debtFree ? <span className="block text-xs text-muted-foreground">{row.debtFree}</span> : null}
      </span>
    </button>
  );
}
