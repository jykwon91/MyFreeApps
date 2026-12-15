import type { GuildMatch, GuildMatchCrafter } from "./guildMatch";

/** A match a guild member makes (every gear match). */
export type GuildCraftedMatch = GuildMatch & { crafter: GuildMatchCrafter };
