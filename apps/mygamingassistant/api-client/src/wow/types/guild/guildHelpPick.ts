import type { GuildMatch } from "./guildMatch";

/** The option shown for one slot, and what the best option it replaced cost (when a cost limit dropped it). */
export interface GuildHelpPick {
  match: GuildMatch;
  /** Set when a better option was passed over for the cost limit; its cost in copper, null when its price is unknown. */
  skippedBest: { cost: number | null } | null;
}
