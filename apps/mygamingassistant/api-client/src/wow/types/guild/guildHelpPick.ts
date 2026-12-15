import type { GuildMatch } from "./guildMatch";

/** The top two options shown for one slot. */
export interface GuildHelpPick {
  best: GuildMatch;
  /** A different recipe from `best`; null when there is no other option. */
  second: GuildMatch | null;
  /** `second` is worth exactly as much to the wearer as `best`. */
  sameGain: boolean;
}
