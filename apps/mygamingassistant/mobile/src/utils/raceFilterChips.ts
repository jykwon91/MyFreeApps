import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import { findClass } from "@mygamingassistant/api-client/wow/data/classes";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import {
  RACE_FACTION_LABEL,
  RACE_FACTION_ORDER,
  RACIAL_STATUS_LABEL,
  RACIAL_STATUS_ORDER,
} from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import type { RaceFilterCounts } from "@mygamingassistant/api-client/wow/types/races/raceFilterCounts";
import type { RaceFilters } from "@mygamingassistant/api-client/wow/types/races/raceFilters";
import { RACE_FILTER_KIND, RACE_ONLY_CHANGED_VALUE } from "../constants/wowRaces";
import type { RaceFilterChip } from "../types/RaceFilterChip";

const counted = (label: string, count: number) => `${label} · ${count}`;

export function factionOptions(counts: RaceFilterCounts): ChipOption[] {
  return RACE_FACTION_ORDER.map((id) => ({ value: id, label: counted(RACE_FACTION_LABEL[id], counts.faction[id]) }));
}

/** Each racial status, then "Only changed". */
export function statusOptions(counts: RaceFilterCounts): ChipOption[] {
  return [
    ...RACIAL_STATUS_ORDER.map((id) => ({ value: id, label: counted(RACIAL_STATUS_LABEL[id], counts.status[id]) })),
    { value: RACE_ONLY_CHANGED_VALUE, label: counted(RACES_COPY.onlyChanged, counts.changed) },
  ];
}

/** The chosen values among `statusOptions`. */
export function selectedStatusValues({ status, changedOnly }: RaceFilters): string[] {
  return [...(status ? [status] : []), ...(changedOnly ? [RACE_ONLY_CHANGED_VALUE] : [])];
}

/** Picking a chip in the status group: "Only changed" switches by itself; a status replaces the last, or clears it. */
export function toggleStatusValue(filters: RaceFilters, value: string): Partial<RaceFilters> {
  if (value === RACE_ONLY_CHANGED_VALUE) return { changedOnly: !filters.changedOnly };
  const picked = RACIAL_STATUS_ORDER.find((id) => id === value) ?? null;
  return { status: filters.status === picked ? null : picked };
}

/** The sheet's filters that are on. */
export function raceFilterChips({ status, changedOnly, classId }: RaceFilters): RaceFilterChip[] {
  const chips: RaceFilterChip[] = [];
  if (classId) chips.push({ kind: RACE_FILTER_KIND.classId, value: classId, label: findClass(classId)?.name ?? classId });
  if (status) chips.push({ kind: RACE_FILTER_KIND.status, value: status, label: RACIAL_STATUS_LABEL[status] });
  if (changedOnly) chips.push({ kind: RACE_FILTER_KIND.changed, value: RACE_ONLY_CHANGED_VALUE, label: RACES_COPY.onlyChanged });
  return chips;
}

/** What turns a chip's filter off. */
export function withoutRaceFilter(kind: RaceFilterChip["kind"]): Partial<RaceFilters> {
  if (kind === RACE_FILTER_KIND.classId) return { classId: null };
  if (kind === RACE_FILTER_KIND.status) return { status: null };
  return { changedOnly: false };
}
