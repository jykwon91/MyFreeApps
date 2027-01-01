import type { CharacterCounters } from "../types/character-counters";
import type { CounterVisibility } from "../types/counter-visibility";
import type { FieldLimits } from "../types/field-limits";
import { characterCount } from "@platform/core/utils/characterCount";
import { characterCounter } from "@platform/core/utils/characterCounter";

/**
 * The counters of the fields over or near their limit (every field, with "always"), counted on what is sent (trimmed).
 * The website waits for a field to be near its limit; the phone shows every count from the first keystroke.
 */
export function countersFor<Values extends object>(
  values: Values,
  limits: FieldLimits<Values>,
  show: CounterVisibility = "near-limit",
): CharacterCounters<Extract<keyof Values, string>> {
  const counters: CharacterCounters<Extract<keyof Values, string>> = {};
  for (const field of Object.keys(limits) as Extract<keyof Values, string>[]) {
    const limit = limits[field];
    const value = values[field];
    if (limit === undefined || typeof value !== "string") continue;
    const counter = show === "always" ? characterCount(value.trim(), limit) : characterCounter(value.trim(), limit);
    if (counter) counters[field] = counter;
  }
  return counters;
}
