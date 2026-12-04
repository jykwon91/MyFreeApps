import { useCallback, useMemo } from "react";
import { parseBeastFilters, writeBeastFilters } from "../lib/hunterPets/beastFilterParams";
import type { BeastFilters } from "../types/hunterPets/beastFilters";
import { useWowSearchParams } from "./useWowSearchParams";

/** The Hunter pets page's family, search and sort, read from and written to the URL (each change replaces history). */
export function useBeastFilters(): { filters: BeastFilters; update: (patch: Partial<BeastFilters>) => void } {
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => parseBeastFilters(params), [params]);
  const update = useCallback(
    (patch: Partial<BeastFilters>) =>
      setParams((prev) => writeBeastFilters({ ...parseBeastFilters(prev), ...patch }, prev), { replace: true }),
    [setParams],
  );
  return { filters, update };
}
