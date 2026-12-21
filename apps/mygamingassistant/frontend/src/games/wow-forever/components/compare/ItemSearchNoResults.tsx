import { Button } from "@platform/ui";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";

interface ItemSearchNoResultsProps {
  query: string;
  /** Matches hidden by the filters; 0 when only the name didn't match. */
  hiddenCount: number;
  filtersActive: boolean;
  onClearFilters: () => void;
}

/** Nothing matched: a spelling hint, and a way out when filters are hiding matches. */
export default function ItemSearchNoResults({ query, hiddenCount, filtersActive, onClearFilters }: ItemSearchNoResultsProps) {
  return (
    <div className="space-y-2 text-sm">
      <p>{COMPARE_COPY.noMatches(query)}</p>
      {filtersActive ? (
        <Button variant="secondary" size="sm" onClick={onClearFilters}>
          {COMPARE_COPY.clearFilters(hiddenCount)}
        </Button>
      ) : null}
    </div>
  );
}
