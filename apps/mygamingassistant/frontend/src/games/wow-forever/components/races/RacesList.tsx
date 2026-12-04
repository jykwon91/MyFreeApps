import { useMemo } from "react";
import RaceCard from "@/games/wow-forever/components/races/RaceCard";
import RaceFiltersBar from "@/games/wow-forever/components/races/RaceFiltersBar";
import { RACES_TEXT } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { useRaceFilters } from "@mygamingassistant/api-client/wow/hooks/useRaceFilters";
import { filterRaces, raceFilterCounts, shownRacialCount } from "@mygamingassistant/api-client/wow/lib/races/filterRaces";
import type { Race } from "@mygamingassistant/api-client/wow/types/races/race";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";

/** Every race: the filters, a count, then the race cards (or an empty state with Reset). */
export default function RacesList({ races }: { races: readonly Race[] }) {
  const { filters, update, reset } = useRaceFilters();
  const shown = useMemo(() => filterRaces(races, filters), [races, filters]);
  const counts = useMemo(() => raceFilterCounts(races, filters), [races, filters]);
  const racials = shownRacialCount(shown);

  return (
    <div className="space-y-4">
      <RaceFiltersBar filters={filters} counts={counts} onChange={update} onReset={reset} />
      <p className="text-sm text-muted-foreground" role="status" data-testid="races-count">
        {RACES_COPY.raceCount(shown.length)} · {RACES_COPY.racialCount(racials)}
      </p>
      {shown.length > 0 ? (
        <ul className="space-y-3">
          {shown.map((race) => (
            <RaceCard key={race.slug} race={race} linkName />
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border bg-card p-4 text-sm" data-testid="races-empty">
          <p>{RACES_TEXT.emptyFiltered}</p>
          <button type="button" onClick={reset} className="mt-2 rounded-md border px-3 min-h-[44px] hover:bg-muted/40">
            {RACES_COPY.resetFilters}
          </button>
        </div>
      )}
    </div>
  );
}
