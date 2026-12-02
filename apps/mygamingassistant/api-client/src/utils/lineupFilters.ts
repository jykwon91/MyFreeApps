import { ROLE_ORDER } from "../constants/agentRoles";
import type { ChipOption } from "../types/chipOption";
import type { Agent, Lineup, MapDetail } from "../types/game";
import { utilityLabel } from "./lineupLabels";
import { utilitySortOrder } from "./lineupOrdering";

function roleRank(role: string | null): number {
  const index = role === null ? -1 : ROLE_ORDER.indexOf(role);
  return index === -1 ? ROLE_ORDER.length : index;
}

/** The agents that own a lineup in what's loaded, by role in Valorant's usual order and then by name. */
export function presentAgents<T extends Agent>(agents: readonly T[], lineups: readonly Lineup[]): T[] {
  const present = new Set(lineups.flatMap((lineup) => (lineup.utility_type?.agent ? [lineup.utility_type.agent.slug] : [])));
  return agents
    .filter((agent) => present.has(agent.slug))
    .sort((a, b) => roleRank(a.role) - roleRank(b.role) || a.name.localeCompare(b.name));
}

/**
 * The utility chips for a map. Valorant: the selected agent's abilities, none until an agent is picked
 * (the whole catalog would be about ninety chips). Elsewhere: only the utilities that have lineups on the map,
 * in the order the board sorts them.
 */
export function utilityOptions(
  detail: Pick<MapDetail, "utility_types" | "present_utility_type_slugs">,
  isValorant: boolean,
  agent: string,
): ChipOption[] {
  if (isValorant) {
    if (!agent) return [];
    return detail.utility_types.filter((utility) => utility.agent_slug === agent).map((utility) => ({ value: utility.slug, label: utility.name }));
  }
  const present = new Set(detail.present_utility_type_slugs);
  return detail.utility_types
    .filter((utility) => present.has(utility.slug))
    .sort((a, b) => utilitySortOrder(a.slug) - utilitySortOrder(b.slug))
    .map((utility) => ({ value: utility.slug, label: utilityLabel(utility) }));
}

/** Narrows lineups to the agent's abilities. Valorant only: elsewhere, and with no agent picked, every lineup stays. */
export function filterByAgent(lineups: readonly Lineup[], agent: string, isValorant: boolean): Lineup[] {
  if (!isValorant || !agent) return [...lineups];
  return lineups.filter((lineup) => lineup.utility_type?.agent?.slug === agent);
}

/** Narrows lineups to those landing in a zone. A lineup with no target zone never matches one. */
export function filterByZone(lineups: readonly Lineup[], zone: string | null): Lineup[] {
  if (zone === null) return [...lineups];
  return lineups.filter((lineup) => lineup.target_zone?.slug === zone);
}
