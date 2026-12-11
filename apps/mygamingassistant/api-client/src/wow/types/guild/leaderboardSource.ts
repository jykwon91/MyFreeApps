import type { LEADERBOARD_SOURCE_KIND } from "../../data/guild/leaderboardConfig";
import type { GuildGainField } from "./guildGainField";
import type { GuildStatField } from "./guildStatField";

/**
 * Where a leaderboard reads each member's number: one of their stats, how much one grew, or their
 * standing with a faction (fetched for the faction picked, not on the member).
 */
export type LeaderboardSource =
  | { kind: typeof LEADERBOARD_SOURCE_KIND.stat; field: GuildStatField }
  | { kind: typeof LEADERBOARD_SOURCE_KIND.gain; field: GuildGainField }
  | { kind: typeof LEADERBOARD_SOURCE_KIND.faction };
