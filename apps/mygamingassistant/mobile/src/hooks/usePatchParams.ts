import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useCallback } from "react";

/** Sets and clears several address parameters in one change that replaces the current entry (`null` clears). */
export function usePatchParams(): (changes: Record<string, string | null>) => void {
  const [, setParams] = useWowSearchParams();
  return useCallback(
    (changes) =>
      setParams(
        (prev) => {
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) prev.delete(key);
            else prev.set(key, value);
          }
          return prev;
        },
        { replace: true },
      ),
    [setParams],
  );
}
