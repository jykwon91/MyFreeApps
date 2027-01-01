import { GUILD_TITLE_TIERS as T } from "./titleTiers";
import { LEADERBOARD_SOURCE_KIND } from "./leaderboardConfig";
import type { GuildTitleDef } from "../../types/guild/guildTitleDef";
import type { LeaderboardSource } from "../../types/guild/leaderboardSource";

/**
 * The title each board's leader holds, by board id. None for the faction board
 * (its standings are a separate fetch). None reuse a real in-game title or rank.
 */
export const GUILD_TITLES: Readonly<Record<string, GuildTitleDef>> = {
  "item-level": { title: "Hoardmaster", icon: "Gem", earnedFor: "best item level at 60", tier: T.legendary,
    flavor: "Dressed for the raid, even at the inn." },
  "fewest-deaths": { title: "Deathless", icon: "Shield", earnedFor: "fewest deaths at 60", tier: T.legendary,
    flavor: "Has never met the Spirit Healer." },
  "dungeons-completed": { title: "Crypt Crawler", icon: "DoorOpen", earnedFor: "most dungeons completed", tier: T.epic,
    flavor: "Knows every instance portal by its hum." },
  "most-farmed-boss": { title: "Loot Goblin", icon: "Gem", earnedFor: "most kills of one dungeon boss", tier: T.rare,
    flavor: "The boss recognises them and sighs." },
  "honorable-kills": { title: "Bloodletter", icon: "Swords", earnedFor: "most honorable kills", tier: T.legendary,
    flavor: "The battlemasters know this name by heart." },
  "killing-blows": { title: "Deathblow", icon: "Crosshair", earnedFor: "most killing blows", tier: T.epic,
    flavor: "Never leaves a kill to the healers." },
  "deaths-to-players": { title: "Gank Magnet", icon: "Ghost", earnedFor: "most deaths to players", tier: T.poor,
    flavor: "Corpse run veteran. The Spirit Healer knows your name." },
  "total-kills": { title: "Reaper", icon: "Skull", earnedFor: "most total kills", tier: T.epic,
    flavor: "Wolves, boars, murlocs: nothing is safe." },
  exalted: { title: "Silver Tongue", icon: "Heart", earnedFor: "most exalted reputations", tier: T.epic,
    flavor: "Reputation grinds don't scare them. Tabards do." },
  "levels-gained": { title: "Fast Climber", icon: "TrendingUp", earnedFor: "most levels gained", tier: T.rare,
    flavor: "Levelling so fast the flight path can't keep up." },
  "dungeons-gained": { title: "Dungeon Dasher", icon: "DoorOpen", earnedFor: "most new dungeon clears", tier: T.rare,
    flavor: "Stop for loot? Not on this run." },
  "honorable-kills-gained": { title: "Bloodthirsty", icon: "Flame", earnedFor: "most honorable kills gained", tier: T.rare,
    flavor: "The battleground queue popped and the other side regretted it." },
  "killing-blows-gained": { title: "Sharpshooter", icon: "Target", earnedFor: "most killing blows gained", tier: T.rare,
    flavor: "One shot, one kill, one fewer rival." },
  "total-kills-gained": { title: "Rampage", icon: "Zap", earnedFor: "most total kills gained", tier: T.rare,
    flavor: "The quest said ten boars. They brought twenty." },
};

/** A board hands out its title once this many members are on it. */
export const GUILD_TITLE_MIN_RANKED = 3;
/** More leaders tied than this share of the board (and at least the minimum) means nobody gets it: "everyone's 60" isn't a title. */
export const GUILD_TITLE_TIE_SHARE = 0.25;
export const GUILD_TITLE_TIE_MIN = 3;
/** A member's list shows their rarest titles, up to this many; the rest are behind "+N". */
export const GUILD_TITLE_SHOWN = 3;
/** Rows in the page skeleton's titles strip. */
export const GUILD_TITLE_SKELETON_ROWS = 3;

/** Which board titles come first on a member within a tier: all-time stats, then this week's. */
export const GUILD_TITLE_SOURCE_ORDER: Readonly<Record<LeaderboardSource["kind"], number>> = {
  [LEADERBOARD_SOURCE_KIND.stat]: 0,
  [LEADERBOARD_SOURCE_KIND.faction]: 0,
  [LEADERBOARD_SOURCE_KIND.gain]: 1,
};

export const GUILD_TITLE_COPY = {
  heading: "Hall of Titles",
  listLabel: "Titles and who holds them",
  tagline: "Every board has a champion. Come and take it.",
  note: "Given by this site: to each board's leader, from the guild's stats, and for keeps to whoever was first to reach a milestone. Not in-game titles.",
  empty: `Titles show up once a member is first to reach a milestone, or at least ${GUILD_TITLE_MIN_RANKED} members are on a leaderboard.`,
  /** What a screen reader hears before a title's words. */
  badgePrefix: "Guild title:",
  weekly: "This week",
  first: "First",
  firstSeen: (shortDay: string) => `first seen ${shortDay}`,
  showMore: (count: number) => `Show ${count} more guild ${count === 1 ? "title" : "titles"}`,
  showFewer: "Show fewer guild titles",
  skipped: (title: string, earnedFor: string) => `${title} (${earnedFor}): not given, too many members are tied.`,
} as const;
