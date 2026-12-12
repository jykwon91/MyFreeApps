import type { GuildMilestoneDef } from "../../types/guild/guildMilestoneDef";
import { GUILD_TITLE_TIERS } from "./titleTiers";

/** Milestones are rare finds: every title one gives is legendary. */
export const GUILD_MILESTONE_TIER = GUILD_TITLE_TIERS.legendary;

/** A milestone is "new" on the Firsts showcase for this many days after we first saw it. */
export const GUILD_FIRST_NEW_DAYS = 7;

/**
 * Things every member will get to in the end, so the Arena doesn't rank them: the first member we see reach one keeps
 * its title for good (the backend records it, `wow_guild_milestone`). Keys match the backend's `GUILD_MILESTONE_KEYS`
 * (a backend test checks). Titles never reuse a real in-game title or rank.
 */
export const GUILD_MILESTONES: readonly GuildMilestoneDef[] = [
  { key: "all-dungeons", title: "Dungeon Delver", icon: "Mountain", earnedFor: "first to clear every dungeon", goal: "Every dungeon cleared",
    flavor: "Knows the Deadmines like the back of a gnome's hand." },
];
