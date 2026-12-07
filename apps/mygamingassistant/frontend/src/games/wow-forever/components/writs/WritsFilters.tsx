import { Button } from "@platform/ui";
import type { DebouncedSearchParam } from "@mygamingassistant/api-client/wow/types/debouncedSearchParam";
import ProfessionSearch from "@/games/wow-forever/components/professionTiers/ProfessionSearch";
import ProfessionSortSelect from "@/games/wow-forever/components/professionTiers/ProfessionSortSelect";
import ProfessionTierFilter from "@/games/wow-forever/components/professionTiers/ProfessionTierFilter";
import WritsLocationSelect from "@/games/wow-forever/components/writs/WritsLocationSelect";
import { WRIT_SORT_CHOICES } from "@mygamingassistant/api-client/wow/data/professions/writs/writSortOptions";
import { WRIT_TIERS, WRIT_TIER_LABEL } from "@mygamingassistant/api-client/wow/data/professions/writs/writTiers";
import { locationOptions, tierCounts } from "@mygamingassistant/api-client/wow/lib/writs/writFacets";
import type { WritFilters } from "@mygamingassistant/api-client/wow/types/writs/writFilters";
import type { WritRow } from "@mygamingassistant/api-client/wow/types/writs/writRow";
import type { WritSort } from "@mygamingassistant/api-client/wow/types/writs/writSort";
import { professionCountText } from "@mygamingassistant/api-client/wow/lib/professionTiers/professionCountText";

interface WritsFiltersProps {
  /** Every writ, unfiltered: the counts are worked out from these. */
  rows: readonly WritRow[];
  /** Every recorded turn-in zone plus "unknown" (any faction). */
  locations: readonly string[];
  shown: number;
  filters: WritFilters;
  sort: WritSort;
  onFilters: (patch: Partial<WritFilters>) => void;
  onSort: (sort: WritSort) => void;
  onClear: () => void;
  search: DebouncedSearchParam;
}

/** Tier, turn-in location, "Only deals", the phone's sort, and "Showing N of M" with a way to clear the filters. */
export default function WritsFilters({ rows, locations, shown, filters, sort, onFilters, onSort, onClear, search }: WritsFiltersProps) {
  const active = filters.tier !== null || filters.location !== null || filters.dealsOnly || filters.query !== "";
  return (
    <section aria-label="Filters" className="space-y-3">
      <ProfessionSearch label="Search writs" placeholder="Writ or item name" testId="writs-search" text={search.text} onText={search.setText} />
      <ProfessionTierFilter
        tiers={WRIT_TIERS}
        labels={WRIT_TIER_LABEL}
        value={filters.tier}
        counts={tierCounts(rows, filters)}
        onChange={(tier) => onFilters({ tier })}
      />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,20rem)]">
        <WritsLocationSelect
          value={filters.location}
          options={locationOptions(rows, filters, locations)}
          onChange={(location) => onFilters({ location })}
        />
        <ProfessionSortSelect id="writ-sort" choices={WRIT_SORT_CHOICES} value={sort} onChange={onSort} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.dealsOnly}
            onChange={(e) => onFilters({ dealsOnly: e.target.checked })}
            className="h-5 w-5"
          />
          Only deals
        </label>
        <p className="text-sm text-muted-foreground" data-testid="writs-count">
          {professionCountText(shown, rows.length)}
        </p>
        {active ? (
          <Button type="button" variant="secondary" size="sm" className="min-h-[44px]" onClick={onClear}>
            Clear filters
          </Button>
        ) : null}
      </div>
    </section>
  );
}
