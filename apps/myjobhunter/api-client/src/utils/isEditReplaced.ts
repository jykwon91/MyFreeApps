/**
 * Whether `rebasedEdits(typed, base, current)` puts a value over something typed: a field edited here that was also
 * changed elsewhere, to something else. The editor then says so, since what was typed is no longer on screen.
 */
export function isEditReplaced<Values extends { [Key in keyof Values]: string }>(typed: Values, base: Values, current: Values): boolean {
  return (Object.keys(current) as (keyof Values)[]).some((key) => typed[key] !== base[key] && current[key] !== base[key] && typed[key] !== current[key]);
}
