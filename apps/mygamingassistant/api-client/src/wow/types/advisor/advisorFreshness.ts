/** How old each thing the advice was worked out from is. Null = not there. */
export interface AdvisorFreshness {
  /** ISO: when the character last logged out, as Blizzard says. */
  lastLogin: string | null;
  /** ISO: when Blizzard's auction data was taken. */
  pricesAt: string | null;
  /** ms: when the uploaded Syndicator file was written. */
  bagsAt: number | null;
  /** ms: when the uploaded MGA Professions file was written. */
  logAt: number | null;
  /** When the advice was worked out (ms). */
  now: number;
}
