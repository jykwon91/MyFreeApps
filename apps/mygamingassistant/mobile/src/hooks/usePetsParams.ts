import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { parseBeastFilters, writeBeastFilters } from "@mygamingassistant/api-client/wow/lib/hunterPets/beastFilterParams";
import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import { useCallback, useMemo } from "react";
import { PETS_VIEW_PARAM } from "../constants/wowHunterPets";
import type { PetsView } from "../types/PetsView";
import { petsView } from "../utils/petsView";

/**
 * The Hunter pets screen's list, family, sort and linked search, kept in the route's parameters (replaced, so Back
 * leaves the screen). Every change writes the list too: clearing a family mustn't send the reader to another one.
 */
export function usePetsParams(): { filters: BeastFilters; view: PetsView; change: (patch: Partial<BeastFilters>, view?: PetsView) => void } {
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => parseBeastFilters(params), [params]);
  const change = useCallback(
    (patch: Partial<BeastFilters>, view?: PetsView) =>
      setParams(
        (prev) => {
          const next = writeBeastFilters({ ...parseBeastFilters(prev), ...patch }, prev);
          next.set(PETS_VIEW_PARAM, view ?? petsView(prev));
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { filters, view: petsView(params), change };
}
