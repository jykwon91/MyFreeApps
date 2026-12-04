import { useCallback, useMemo } from "react";
import { parseHistoryRange, writeHistoryRange } from "../lib/serverStatus/historyRangeParam";
import type { HistoryRange } from "../types/serverStatus/historyRange";
import { useWowSearchParams } from "./useWowSearchParams";

/** The timeline's span, kept in `?range=` (each change replaces history, so Back leaves the page). */
export function useHistoryRange(): [HistoryRange, (range: HistoryRange) => void] {
  const [params, setParams] = useWowSearchParams();
  const range = useMemo(() => parseHistoryRange(params), [params]);
  const setRange = useCallback(
    (next: HistoryRange) => setParams((prev) => writeHistoryRange(prev, next), { replace: true }),
    [setParams],
  );
  return [range, setRange];
}
