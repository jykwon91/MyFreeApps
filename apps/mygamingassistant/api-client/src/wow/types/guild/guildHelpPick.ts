import type { GuildMatch } from "./guildMatch";
import type { GuildSkippedBest } from "./guildSkippedBest";

/** The option shown for one slot, and the best option it replaced (when a cost limit dropped it). */
export interface GuildHelpPick {
  match: GuildMatch;
  /** Set when a better option was passed over for the cost limit. */
  skippedBest: GuildSkippedBest | null;
}
