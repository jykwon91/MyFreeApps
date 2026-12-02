import type { Agent, Lineup, MapDetail, UtilityType } from "@mygamingassistant/api-client/types/game";
import { AGENT_ROLE_ORDER, UTILITY_DISPLAY } from "../constants/gameBoard";
import type { MapBoardFilters } from "../types/MapBoardFilters";
import type { UtilityOption } from "../types/UtilityOption";
import { utilitySortOrder } from "./lineupOrdering";

export const NO_FILTERS: MapBoardFilters = { side: "any", agent: "", utilities: [], zone: null };

export function hasActiveFilter(filters: MapBoardFilters): boolean {
  return filters.side !== "any" || filters.agent !== "" || filters.utilities.length > 0 || filters.zone !== null;
}

function roleRank(role: string | null): number {
  const index = role === null ? -1 : AGENT_ROLE_ORDER.indexOf(role);
  return index === -1 ? AGENT_ROLE_ORDER.length : index;
}

/** The agents that own a lineup in what's loaded, by role in Valorant's usual order and then by name. */
export function presentAgents(agents: readonly Agent[], lineups: readonly Lineup[]): Agent[] {
  const present = new Set(lineups.flatMap((lineup) => (lineup.utility_type?.agent ? [lineup.utility_type.agent.slug] : [])));
  return agents
    .filter((agent) => present.has(agent.slug))
    .sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.name.localeCompare(b.name));
}

/**
 * The utility chips for a map. Valorant: the selected agent's abilities, none until an agent is picked
 * (the whole catalog would be about ninety chips). Elsewhere: only the utilities that have lineups on the map.
 */
export function utilityOptions(
  detail: Pick<MapDetail, "utility_types" | "present_utility_type_slugs">,
  isValorant: boolean,
  agent: string,
): UtilityOption[] {
  if (isValorant) {
    if (!agent) return [];
    return detail.utility_types.filter((utility) => utility.agent_slug === agent).map((utility) => ({ value: utility.slug, label: utility.name }));
  }
  const present = new Set(detail.present_utility_type_slugs);
  return detail.utility_types
    .filter((utility: UtilityType) => present.has(utility.slug))
    .sort((a, b) => utilitySortOrder(a.slug) - utilitySortOrder(b.slug))
    .map((utility) => ({ value: utility.slug, label: UTILITY_DISPLAY[utility.slug]?.label ?? utility.name }));
}

/** Narrows lineups to the filters the server doesn't apply: the agent (Valorant only) and the zone. */
export function filterLineups(lineups: readonly Lineup[], filters: MapBoardFilters, isValorant: boolean): Lineup[] {
  return lineups.filter(
    (lineup) =>
      (!isValorant || !filters.agent || lineup.utility_type?.agent?.slug === filters.agent) &&
      (filters.zone === null || lineup.target_zone?.slug === filters.zone),
  );
}

export function withSide(filters: MapBoardFilters, side: MapBoardFilters["side"]): MapBoardFilters {
  return { ...filters, side };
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
