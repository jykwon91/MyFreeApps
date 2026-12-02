import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import type { FilterRouteParams } from "../types/FilterRouteParams";
import type { MapBoardFilters } from "../types/MapBoardFilters";
import { parseFilterParams, toRouteParams } from "../utils/filterParams";

interface MapBoardFiltersState {
  filters: MapBoardFilters;
  setFilters: (filters: MapBoardFilters) => void;
}

/**
 * A map's filters, held in the screen's address params as on the website (side, util, zone, agent), so they survive
 * going to another screen and back. The agent only counts in Valorant, the one game with agents.
 */
export function useMapBoardFilters(isValorant: boolean): MapBoardFiltersState {
  const router = useRouter();
  const { side, util, zone, agent } = useLocalSearchParams<Partial<Record<keyof FilterRouteParams, string | string[]>>>();
  const filters = useMemo(() => {
    const parsed = parseFilterParams({ side, util, zone, agent });
    return isValorant ? parsed : { ...parsed, agent: "" };
  }, [side, util, zone, agent, isValorant]);
  return { filters, setFilters: (next) => router.setParams(toRouteParams(next)) };
}
