import type { MapDetail } from "@mygamingassistant/api-client/types/game";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import type { FilterRouteParams } from "../types/FilterRouteParams";
import type { MapBoardFilters } from "../types/MapBoardFilters";
import { parseFilterParams, toRouteParams } from "../utils/filterParams";
import { knownFilters } from "../utils/mapFilters";

interface MapBoardFiltersState {
  filters: MapBoardFilters;
  setFilters: (filters: MapBoardFilters) => void;
}

/**
 * A map's filters, held in the screen's address params as on the website (side, util, zone, agent), so they survive
 * going to another screen and back. Once the map has loaded, a value it doesn't have (an agent on a map of a game
 * without agents, a mangled slug) is left out; until then the address is taken as it stands.
 */
export function useMapBoardFilters(detail: MapDetail | undefined): MapBoardFiltersState {
  const router = useRouter();
  const { side, util, zone, agent } = useLocalSearchParams<Partial<Record<keyof FilterRouteParams, string | string[]>>>();
  const filters = useMemo(() => {
    const parsed = parseFilterParams({ side, util, zone, agent });
    return detail ? knownFilters(parsed, detail) : parsed;
  }, [side, util, zone, agent, detail]);
  return { filters, setFilters: (next) => router.setParams(toRouteParams(next)) };
}
