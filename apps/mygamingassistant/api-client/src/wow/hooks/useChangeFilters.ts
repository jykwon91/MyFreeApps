import { useCallback, useMemo } from "react";
import { parseChangeFilters, writeChangeFilters } from "../lib/changes/changeFilterParams";
import type { ChangeFilters } from "../types/changes/changeFilters";
import { useWowSearchParams } from "./useWowSearchParams";

/** The page's filters, read from and written to the URL (each change replaces history). */
export function useChangeFilters(): [ChangeFilters, (patch: Partial<ChangeFilters>) => void] {
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => parseChangeFilters(params), [params]);
  const update = useCallback(
    (patch: Partial<ChangeFilters>) =>
      setParams((prev) => writeChangeFilters(prev, { ...parseChangeFilters(prev), ...patch }), { replace: true }),
    [setParams],
  );
  return [filters, update];
}
