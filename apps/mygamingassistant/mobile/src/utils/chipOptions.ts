import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import type { Lineup, MapDetail } from "@mygamingassistant/api-client/types/game";
import { filterByAgent, presentAgents, utilityOptions } from "@mygamingassistant/api-client/utils/lineupFilters";
import { utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { groupAgentsByRole } from "@mygamingassistant/api-client/utils/groupAgentsByRole";
import { groupByZone } from "@mygamingassistant/api-client/utils/groupByZone";
import { LOADOUT_MESSAGES } from "../constants/boardPins";
import type { ActiveFilterChip } from "../types/ActiveFilterChip";
import type { BoardChipOptions } from "../types/BoardChipOptions";
import type { MapBoardFilters } from "../types/MapBoardFilters";

/** The options, plus any selected value they lack, so what's on can always be turned off. */
function withSelected(options: readonly ChipOption[], selected: readonly string[], labelFor: (value: string) => string): ChipOption[] {
  const missing = selected.filter((value) => !options.some((option) => option.value === value));
  return [...options, ...missing.map((value) => ({ value, label: labelFor(value) }))];
}

/**
 * The chips for a map's filters. They come from the last lineups the server sent, not the ones for the filter now
 * loading, so they stay put while a choice loads. A chip that's selected is always among them, with a count of 0
 * if the last answer had none of it.
 */
export function boardChipOptions(
  detail: MapDetail,
  lineups: readonly Lineup[] | undefined,
  filters: MapBoardFilters,
  isValorant: boolean,
  loadout: readonly string[],
): BoardChipOptions {
  const loaded = lineups ?? [];
  const agentScoped = filterByAgent(loaded, filters.agent, isValorant);
  const catalogAgents = isValorant ? detail.agents : [];
  const presented = presentAgents(catalogAgents, loaded);
  const selectedMissing = catalogAgents.filter((agent) => agent.slug === filters.agent && !presented.some((each) => each.slug === agent.slug));
  const agents = presented.map((agent) => ({ value: agent.slug, label: agent.name }));
  const utilities = utilityOptions(detail, isValorant, filters.agent);
  const utilityName = (slug: string) => {
    const known = detail.utility_types.find((utility) => utility.slug === slug);
    return known ? utilityLabel(known) : slug;
  };
  const zones = groupByZone(agentScoped).flatMap((group) =>
    group.lineups[0]?.target_zone ? [{ value: group.zoneSlug, label: `${group.zoneName} (${group.lineups.length})` }] : [],
  );
  return {
    agentGroups: groupAgentsByRole([...presented, ...selectedMissing]),
    agents: withSelected(agents, filters.agent ? [filters.agent] : [], (slug) => catalogAgents.find((agent) => agent.slug === slug)?.name ?? slug),
    utilities: withSelected(utilities, filters.utilities, utilityName),
    loadout: withSelected(utilities, loadout, utilityName),
    zones: withSelected(zones, filters.zone ? [filters.zone] : [], (slug) => `${zoneNameOf(detail, slug)} (0)`),
  };
}

/** A zone's name from the map, or its slug where the map doesn't list it. */
export function zoneNameOf(detail: Pick<MapDetail, "zones">, slug: string): string {
  return detail.zones.find((zone) => zone.slug === slug)?.name ?? slug;
}

function labelOf(options: readonly ChipOption[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

/** The filters that are on, as chips: the agent, then each utility, then the area, then each utility in the loadout. */
export function activeFilterChips(filters: MapBoardFilters, options: BoardChipOptions, zoneName: string | null, loadout: readonly string[]): ActiveFilterChip[] {
  return [
    ...(filters.agent ? [{ kind: "agent" as const, value: filters.agent, label: labelOf(options.agents, filters.agent) }] : []),
    ...filters.utilities.map((value) => ({ kind: "utility" as const, value, label: labelOf(options.utilities, value) })),
    ...(filters.zone ? [{ kind: "zone" as const, value: filters.zone, label: zoneName ?? filters.zone }] : []),
    ...loadout.map((value) => ({ kind: "loadout" as const, value, label: LOADOUT_MESSAGES.chip(labelOf(options.loadout, value)) })),
  ];
}
