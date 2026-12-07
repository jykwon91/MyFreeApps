import { Button } from "@platform/ui";
import type { DebouncedSearchParam } from "@mygamingassistant/api-client/wow/types/debouncedSearchParam";
import ProfessionSearch from "@/games/wow-forever/components/professionTiers/ProfessionSearch";
import ProfessionSortSelect from "@/games/wow-forever/components/professionTiers/ProfessionSortSelect";
import ProfessionTierFilter from "@/games/wow-forever/components/professionTiers/ProfessionTierFilter";
import { CRATE_SORT_CHOICES } from "@mygamingassistant/api-client/wow/data/professions/crates/crateSortOptions";
import { CRATE_TIER_LABEL, CRATE_TIERS } from "@mygamingassistant/api-client/wow/data/professions/crates/crateTiers";
import { crateTierCounts } from "@mygamingassistant/api-client/wow/lib/crates/crateFacets";
import type { CrateFilters } from "@mygamingassistant/api-client/wow/types/crates/crateFilters";
import type { CrateRow } from "@mygamingassistant/api-client/wow/types/crates/crateRow";
import type { CrateSort } from "@mygamingassistant/api-client/wow/types/crates/crateSort";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";

interface CratesFiltersProps {
  /** Every crate, unfiltered: the counts are worked out from these. */
  rows: readonly CrateRow[];
  shown: number;
  filters: CrateFilters;
  sort: CrateSort;
  onFilters: (patch: Partial<CrateFilters>) => void;
  onSort: (sort: CrateSort) => void;
  onClear: () => void;
  search: DebouncedSearchParam;
}

/** Tier, the phone's sort, and "Showing N of M" with a way to clear the filter. */
export default function CratesFilters({ rows, shown, filters, sort, onFilters, onSort, onClear, search }: CratesFiltersProps) {
  return (
    <section aria-label="Filters" className="space-y-3">
      <ProfessionSearch label="Search crates" placeholder="Crate or material name" testId="crates-search" text={search.text} onText={search.setText} />
      <ProfessionTierFilter
        tiers={CRATE_TIERS}
        labels={CRATE_TIER_LABEL}
        value={filters.tier}
        counts={crateTierCounts(rows, filters)}
        onChange={(tier) => onFilters({ tier })}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,20rem)]">
        <ProfessionSortSelect id="crate-sort" choices={CRATE_SORT_CHOICES} value={sort} onChange={onSort} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-sm text-muted-foreground" data-testid="crates-count">
          {professionCountText(shown, rows.length)}
        </p>
        {filters.tier !== null || filters.query !== "" ? (
          <Button type="button" variant="secondary" size="sm" className="min-h-[44px]" onClick={onClear}>
            Clear filters
          </Button>
        ) : null}
      </div>
    </section>
  );
}
