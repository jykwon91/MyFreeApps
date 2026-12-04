import RaceFilterChip from "@/games/wow-forever/components/races/RaceFilterChip";
import ChoiceSelect from "@/games/wow-forever/components/shared/ChoiceSelect";
import { WOW_CLASSES, type WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import {
  RACE_FACTION_LABEL,
  RACE_FACTION_ORDER,
  RACIAL_STATUS_LABEL,
  RACIAL_STATUS_ORDER,
} from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { isDefaultRaceFilters } from "@mygamingassistant/api-client/wow/lib/races/raceFilterParams";
import type { RaceFilterCounts } from "@mygamingassistant/api-client/wow/types/races/raceFilterCounts";
import type { RaceFilters } from "@mygamingassistant/api-client/wow/types/races/raceFilters";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";

interface RaceFiltersBarProps {
  filters: RaceFilters;
  counts: RaceFilterCounts;
  onChange: (patch: Partial<RaceFilters>) => void;
  onReset: () => void;
}

const CLASS_IDS: readonly WowClassId[] = WOW_CLASSES.map((c) => c.id);
const CLASS_LABELS = Object.fromEntries(WOW_CLASSES.map((c) => [c.id, c.name])) as Readonly<Record<WowClassId, string>>;

/** Faction and status chips (with counts), "Only changed", and a class picker ("which races can be a Warlock"). */
export default function RaceFiltersBar({ filters, counts, onChange, onReset }: RaceFiltersBarProps) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="race-filters">
      <div className="flex flex-wrap gap-2" role="group" aria-label={RACES_COPY.faction}>
        {RACE_FACTION_ORDER.map((id) => (
          <RaceFilterChip
            key={id}
            label={RACE_FACTION_LABEL[id]}
            count={counts.faction[id]}
            pressed={filters.faction === id}
            onClick={() => onChange({ faction: filters.faction === id ? null : id })}
            testId={`race-faction-${id}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={RACES_COPY.racialStatus}>
        {RACIAL_STATUS_ORDER.map((id) => (
          <RaceFilterChip
            key={id}
            label={RACIAL_STATUS_LABEL[id]}
            count={counts.status[id]}
            pressed={filters.status === id}
            onClick={() => onChange({ status: filters.status === id ? null : id })}
            testId={`race-status-${id}`}
          />
        ))}
        <RaceFilterChip
          label={RACES_COPY.onlyChanged}
          count={counts.changed}
          pressed={filters.changedOnly}
          onClick={() => onChange({ changedOnly: !filters.changedOnly })}
          testId="race-changed-only"
        />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <ChoiceSelect
          id="race-class"
          label={RACES_COPY.canBeA}
          options={CLASS_IDS}
          labels={CLASS_LABELS}
          value={filters.classId ?? undefined}
          onChange={(id) => onChange({ classId: id ?? null })}
          emptyLabel={RACES_COPY.anyClass}
        />
        {!isDefaultRaceFilters(filters) ? (
          <button type="button" onClick={onReset} className="rounded-md border px-3 text-sm min-h-[44px] hover:bg-muted/40">
            {RACES_COPY.resetFilters}
          </button>
        ) : null}
      </div>
    </div>
  );
}
