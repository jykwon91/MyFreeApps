import type { Mortgage } from "@mybookkeeper/api-client/types/mortgage/mortgage";
import EmptyState from "@/shared/components/ui/EmptyState";
import type { ListLoadMode } from "@/shared/types/list-load-mode";
import PayoffCalculator from "./PayoffCalculator";
import PayoffSkeleton from "./PayoffSkeleton";

export interface PayoffPageBodyProps {
  mode: ListLoadMode;
  mortgages: readonly Mortgage[];
  /** Absent for a viewer, who can't add a loan. */
  onAdd?: () => void;
}

export default function PayoffPageBody({ mode, mortgages, onAdd }: PayoffPageBodyProps) {
  switch (mode) {
    case "error":
      // The page's LoadErrorAlert says the list couldn't load.
      return null;
    case "loading":
      return <PayoffSkeleton />;
    case "empty":
      return (
        <div data-testid="payoff-empty">
          <EmptyState
            message="No mortgages yet, so there's nothing to calculate."
            action={onAdd ? { label: "Add mortgage", onClick: onAdd } : undefined}
          />
        </div>
      );
    case "list":
      return <PayoffCalculator mortgages={mortgages} />;
  }
}
