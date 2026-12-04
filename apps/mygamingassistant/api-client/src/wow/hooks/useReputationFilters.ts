import { useCallback, useMemo } from "react";
import { parseReputationFilters, writeReputationFilters } from "../lib/reputation/reputationFilterParams";
import type { ReputationFilters } from "../types/reputation/reputationFilters";
import { useWowSearchParams } from "./useWowSearchParams";

/** The reputation page's filters, read from and written to the URL (each change replaces history). */
export function useReputationFilters(): { filters: ReputationFilters; update: (patch: Partial<ReputationFilters>) => void } {
  const [params, setParams] = useWowSearchParams();
  const filters = useMemo(() => parseReputationFilters(params), [params]);
  const update = useCallback(
    (patch: Partial<ReputationFilters>) =>
      setParams((prev) => writeReputationFilters(prev, { ...parseReputationFilters(prev), ...patch }), { replace: true }),
    [setParams],
  );
  return { filters, update };
}
