import type { GuildMatch } from "./guildMatch";
import type { GuildSkippedBest } from "./guildSkippedBest";

/** The top two options shown for one slot (within the cost limit, when there is one). */
export interface GuildHelpPick {
  best: GuildMatch;
  /** A different recipe from `best`; null when there is no other option (or none within the limit). */
  second: GuildMatch | null;
  /** `second` is worth exactly as much to the wearer as `best`. */
  sameGain: boolean;
  /** Set when the slot's top option was passed over for the cost limit. */
  skippedBest: GuildSkippedBest | null;
}
