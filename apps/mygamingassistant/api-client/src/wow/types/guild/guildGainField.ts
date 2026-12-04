import type { GUILD_GAIN_FIELDS } from "../../data/guild/leaderboardConfig";

/** A member stat a gains board counts. */
export type GuildGainField = (typeof GUILD_GAIN_FIELDS)[keyof typeof GUILD_GAIN_FIELDS];
