import { useCallback } from "react";
import { useDelayedSearchText } from "./useDelayedSearchText";
import { useWowSearchParams } from "./useWowSearchParams";
import type { DebouncedSearchParam } from "../types/debouncedSearchParam";

/**
 * A search box kept in `?{param}=`: the trimmed text is written once typing pauses for
 * `delayMs`, replacing the history entry (so Back isn't a keystroke) and keeping the other params.
 */
export function useDebouncedSearchParam(param: string, delayMs: number): DebouncedSearchParam {
  const [params, setParams] = useWowSearchParams();
  const value = params.get(param) ?? "";
  const save = useCallback(
    (next: string) =>
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          if (next) updated.set(param, next);
          else updated.delete(param);
          return updated;
        },
        { replace: true },
      ),
    [param, setParams],
  );
  const [text, setText] = useDelayedSearchText(value, delayMs, save);
  return { text, setText, value };
}
