import { useCallback, useState } from "react";
import { useWowSearchParams } from "./useWowSearchParams";
import { findClass } from "../data/classes";
import {
  ALL_MACRO_CLASSES,
  MACRO_CLASS_PARAM,
  MACRO_CLASS_STORAGE_KEY,
} from "../data/macros/macroClassFilter";
import { readStored, writeStored } from "../lib/platform/deviceStorage";
import type { MacroClassFilter } from "../types/macros/macroClassFilter";

/** A valid filter from a URL or stored value, else null. */
export function parseMacroClassFilter(raw: unknown): MacroClassFilter | null {
  if (raw === ALL_MACRO_CLASSES) return ALL_MACRO_CLASSES;
  return typeof raw === "string" ? (findClass(raw)?.id ?? null) : null;
}

/**
 * The Macros page's class picker. `?class=` wins (a link shares the exact
 * list, and the old Warlock page redirects with `?class=warlock`); otherwise
 * the last class picked here; otherwise every class. A change replaces the URL
 * and is remembered for the next visit.
 */
export function useMacroClassFilter(): [MacroClassFilter, (next: MacroClassFilter) => void] {
  const [params, setParams] = useWowSearchParams();
  // In state, not just storage: picking "All classes" when the class came from storage leaves the URL as it was.
  const [remembered, setRemembered] = useState<MacroClassFilter>(() =>
    readStored(MACRO_CLASS_STORAGE_KEY, parseMacroClassFilter, ALL_MACRO_CLASSES),
  );
  const filter = parseMacroClassFilter(params.get(MACRO_CLASS_PARAM)) ?? remembered;

  const update = useCallback(
    (next: MacroClassFilter) => {
      writeStored(MACRO_CLASS_STORAGE_KEY, next);
      setRemembered(next);
      setParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === ALL_MACRO_CLASSES) params.delete(MACRO_CLASS_PARAM);
          else params.set(MACRO_CLASS_PARAM, next);
          return params;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return [filter, update];
}
