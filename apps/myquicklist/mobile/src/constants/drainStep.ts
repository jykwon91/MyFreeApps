/** What one of the drainer's sends leaves it to do: go on to the next note, or stop and wait. */
export const DRAIN_STEP = {
  NEXT: "next",
  WAIT: "wait",
} as const;
