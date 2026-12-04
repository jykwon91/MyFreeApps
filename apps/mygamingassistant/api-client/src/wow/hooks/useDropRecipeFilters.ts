import { useCallback, useMemo } from "react";
import { dropRecipeFiltersFromParams, dropRecipeParams } from "../lib/dropRecipes/dropRecipeParams";
import type { DropRecipeFilters } from "../types/dropRecipes/dropRecipeFilters";
import { useWowSearchParams } from "./useWowSearchParams";

/** The Drop-only recipes page's choices, read from and written to the URL (each change replaces history). */
export function useDropRecipeFilters(): [DropRecipeFilters, (patch: Partial<DropRecipeFilters>) => void] {
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => dropRecipeFiltersFromParams(params), [params]);
  const update = useCallback(
    (patch: Partial<DropRecipeFilters>) =>
      setParams((prev) => dropRecipeParams({ ...dropRecipeFiltersFromParams(prev), ...patch }), { replace: true }),
    [setParams],
  );
  return [filters, update];
}
