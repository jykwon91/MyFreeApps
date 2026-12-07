import ChoiceSelect from "@/games/wow-forever/components/shared/ChoiceSelect";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { CLASS_TAGGED_CATEGORIES } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { CHANGE_CLASS_IDS, CHANGE_CLASS_LABELS } from "@mygamingassistant/api-client/wow/data/changes/changeClassOptions";
import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";
import { changeCategoryOptions } from "@mygamingassistant/api-client/wow/lib/changes/changeCategoryOptions";
import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";

const CATEGORY_OPTIONS = changeCategoryOptions(CHANGE_INDEX.counts);
const FIELD = "min-h-[44px] w-full rounded-md border bg-card px-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary";

interface ChangeFiltersBarProps {
  filters: ChangeFilters;
  onChange: (patch: Partial<ChangeFilters>) => void;
}

/** Category, class (where rows have one), search and "since last build" (once a second refresh has run). */
export default function ChangeFiltersBar({ filters, onChange }: ChangeFiltersBarProps) {
  const { previousBuild } = CHANGE_INDEX;
  const sinceAvailable = previousBuild !== null;
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="change-filters">
      <SegmentedToggle
        label={CHANGES_COPY.categoryLegend}
        options={CATEGORY_OPTIONS}
        value={filters.category}
        onChange={(category) => onChange({ category })}
        className="flex-wrap"
      />
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <div className="flex flex-col gap-1">
          <label htmlFor="change-search" className="text-sm font-medium">
            {CHANGES_COPY.searchLabel}
          </label>
          <input
            id="change-search"
            type="search"
            placeholder={CHANGES_COPY.searchPlaceholder}
            value={filters.query}
            onChange={(e) => onChange({ query: e.target.value })}
            className={FIELD}
          />
        </div>
        {CLASS_TAGGED_CATEGORIES.has(filters.category) ? (
          <ChoiceSelect
            id="change-class"
            label={CHANGES_COPY.classLegend}
            options={CHANGE_CLASS_IDS}
            labels={CHANGE_CLASS_LABELS}
            value={filters.classId ?? undefined}
            onChange={(classId) => onChange({ classId: classId ?? null })}
            emptyLabel={CHANGES_COPY.everyClass}
          />
        ) : null}
      </div>
      {sinceAvailable ? (
        <label className="flex min-h-[44px] items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filters.sinceLastBuild}
            onChange={(e) => onChange({ sinceLastBuild: e.target.checked })}
            className="h-5 w-5"
          />
          {CHANGES_COPY.sinceLabel(previousBuild)}
        </label>
      ) : (
        <p className="text-xs text-muted-foreground" data-testid="change-since-note">
          {CHANGES_COPY.sinceNote}
        </p>
      )}
    </div>
  );
}
