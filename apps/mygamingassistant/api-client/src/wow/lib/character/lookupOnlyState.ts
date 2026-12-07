function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Navigation state asking the bare lookup page to stay bare, rather than open the newest name looked up. */
export function withLookupOnly(state: unknown): Record<string, unknown> {
  return { ...(isRecord(state) ? state : {}), lookupOnly: true };
}

/** Whether `state` (a page's `location.state`) asks the lookup page to stay bare. */
export function isLookupOnly(state: unknown): boolean {
  return isRecord(state) && state.lookupOnly === true;
}
