import NumberField from "@/games/wow-forever/components/shared/NumberField";
import SpellbookFilterChip from "@/games/wow-forever/components/spellbook/SpellbookFilterChip";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { isDefaultSpellbookFilters, toSpellbookLevel } from "@mygamingassistant/api-client/wow/lib/spellbook/spellbookFilterParams";
import type { SpellbookFilterResult } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilterResult";
import type { SpellbookFilters } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookFilters";
import type { SpellbookTab } from "@mygamingassistant/api-client/wow/types/spellbook/spellbookTab";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";

const FIELD = "min-h-[44px] w-full rounded-md border bg-card px-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary";

interface SpellbookFiltersBarProps {
  tabs: readonly SpellbookTab[];
  filters: SpellbookFilters;
  result: SpellbookFilterResult;
  onChange: (patch: Partial<SpellbookFilters>) => void;
  onReset: () => void;
}

/** Search, "learnable by level", the spell tabs and "Only different from Classic", each chip with its count. */
export default function SpellbookFiltersBar({ tabs, filters, result, onChange, onReset }: SpellbookFiltersBarProps) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="spellbook-filters">
      <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
        <div className="flex flex-col gap-1">
          <label htmlFor="spellbook-search" className="text-sm font-medium">
            {SPELLBOOK_COPY.searchLabel}
          </label>
          <input
            id="spellbook-search"
            type="search"
            placeholder={SPELLBOOK_COPY.searchPlaceholder}
            value={filters.query}
            onChange={(e) => onChange({ query: e.target.value })}
            className={FIELD}
          />
        </div>
        <NumberField
          label={SPELLBOOK_COPY.levelLabel}
          value={filters.level}
          onChange={(v) => onChange({ level: toSpellbookLevel(v) })}
          min={1}
          max={MAX_LEVEL}
        />
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={SPELLBOOK_COPY.tabGroupLabel}>
        <SpellbookFilterChip
          label={SPELLBOOK_COPY.allTabs}
          count={result.allTabsCount}
          pressed={filters.tab === null}
          onClick={() => onChange({ tab: null })}
          testId="spellbook-tab-all"
        />
        {tabs.map((tab) => (
          <SpellbookFilterChip
            key={tab.id}
            label={tab.name}
            count={result.tabCounts.get(tab.id) ?? 0}
            pressed={filters.tab === tab.id}
            onClick={() => onChange({ tab: filters.tab === tab.id ? null : tab.id })}
            testId={`spellbook-tab-${tab.id}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SpellbookFilterChip
          label={SPELLBOOK_COPY.differentOnly}
          count={result.differentCount}
          pressed={filters.differentOnly}
          onClick={() => onChange({ differentOnly: !filters.differentOnly })}
          testId="spellbook-different-chip"
        />
        {!isDefaultSpellbookFilters(filters) ? (
          <button type="button" onClick={onReset} className="rounded-md border px-3 text-sm min-h-[44px] hover:bg-muted/40">
            {SPELLBOOK_COPY.resetFilters}
          </button>
        ) : null}
      </div>
      {filters.level !== null ? (
        <p className="text-xs text-muted-foreground">{SPELLBOOK_COPY.levelNote(filters.level)}</p>
      ) : null}
    </div>
  );
}
