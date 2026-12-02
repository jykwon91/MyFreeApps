import type { SideFilter } from "@mygamingassistant/api-client/types/sideFilter";
import type { MapBoardFilters } from "../types/MapBoardFilters";

export const NO_FILTERS: MapBoardFilters = { side: "any", agent: "", utilities: [], zone: null };

export function hasActiveFilter(filters: MapBoardFilters): boolean {
  return filters.side !== "any" || activeFilterCount(filters) > 0;
}

/** How many of the filters in the sheet (everything but the side switch) are on. */
export function activeFilterCount(filters: MapBoardFilters): number {
  return (filters.agent ? 1 : 0) + filters.utilities.length + (filters.zone ? 1 : 0);
}

export function withSide(filters: MapBoardFilters, side: SideFilter): MapBoardFilters {
  return { ...filters, side };
}

/** Everything in the sheet off; the side switch stays where it is. */
export function withoutSheetFilters(filters: MapBoardFilters): MapBoardFilters {
  return { ...NO_FILTERS, side: filters.side };
}

/** Picking the selected agent again clears it. The last agent's abilities don't apply to the next, so they go too. */
export function toggleAgent(filters: MapBoardFilters, agent: string): MapBoardFilters {
  return { ...filters, agent: filters.agent === agent ? "" : agent, utilities: [] };
}

export function toggleUtility(filters: MapBoardFilters, utility: string): MapBoardFilters {
  const utilities = filters.utilities.includes(utility) ? filters.utilities.filter((slug) => slug !== utility) : [...filters.utilities, utility];
  return { ...filters, utilities };
}

/** Picking the selected zone again clears it, as tapping the active zone on the website's minimap does. */
export function toggleZone(filters: MapBoardFilters, zone: string): MapBoardFilters {
  return { ...filters, zone: filters.zone === zone ? null : zone };
}
