/**
 * What an editor shows after its save was refused because the record changed elsewhere: each field changed elsewhere
 * (`current` differs from the `base` the edit started from) shows its new value, to review; every other field keeps what
 * was typed.
 */
export function rebasedEdits<Values extends { [Key in keyof Values]: string }>(typed: Values, base: Values, current: Values): Values {
  const rebased = { ...typed };
  for (const key of Object.keys(current) as (keyof Values)[]) {
    if (current[key] !== base[key]) rebased[key] = current[key];
  }
  return rebased;
}
