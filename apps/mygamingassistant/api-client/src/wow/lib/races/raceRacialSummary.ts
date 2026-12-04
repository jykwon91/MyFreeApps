import { RACIAL_STATUS_ORDER } from "../../data/races/racesConfig";
import { RACES_COPY, RACIAL_SUMMARY_COPY } from "../../data/races/racesCopy";
import type { Race } from "../../types/races/race";
import type { RaceFilters } from "../../types/races/raceFilters";

/**
 * A race row's line about its racials: "5 racials · 2 changed · 1 new · 1 removed" (zeros left out). With a racial
 * filter on, the matching ones by name: "Changed: Perception, Sword Specialization". Pass the race `filterRaces` kept.
 */
export function raceRacialSummary(race: Pick<Race, "racials">, filters: Pick<RaceFilters, "status" | "changedOnly">): string {
  const named = filters.status !== null || filters.changedOnly;
  const parts = RACIAL_STATUS_ORDER.flatMap((status) => {
    const racials = race.racials.filter((r) => r.status === status);
    if (racials.length === 0) return [];
    const { count, heading } = RACIAL_SUMMARY_COPY[status];
    if (named) return [`${heading}: ${racials.map((r) => r.name).join(", ")}`];
    return count === null ? [] : [`${racials.length} ${count}`];
  });
  return (named ? parts : [RACES_COPY.racialCount(race.racials.length), ...parts]).join(" · ");
}
