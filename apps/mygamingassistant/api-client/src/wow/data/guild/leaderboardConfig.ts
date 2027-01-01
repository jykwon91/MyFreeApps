import type { GuildGainField } from "../../types/guild/guildGainField";
import type { GuildStatField } from "../../types/guild/guildStatField";
import type { LeaderboardBoard } from "../../types/guild/leaderboardBoard";

/** The guild page's leaderboard URL params: which board, and whose character to highlight. */
export const LEADERBOARD_PARAMS = { board: "board", me: "me", faction: "faction" } as const;

/** Rows shown before "Show all". Members tied with the last one are shown too… */
export const LEADERBOARD_TOP = 10;
/** …unless the tie is this big (most of the guild on one number): then just the first 10, and "Show all". */
export const LEADERBOARD_TIE_LIMIT = 20;
/** Rows under the skeleton podium (a top 10 is three cards and seven rows). */
export const LEADERBOARD_SKELETON_ROWS = 7;
/** The podium: members ranked this high or better, at most this many cards. */
export const LEADERBOARD_PODIUM_RANK = 3;
export const LEADERBOARD_PODIUM_SIZE = 3;
/** The shortest bar, so a small number still shows one. */
export const LEADERBOARD_BAR_MIN_PERCENT = 2;

export const LEADERBOARD_SOURCE_KIND = { stat: "stat", gain: "gain", faction: "faction" } as const;

/**
 * A standing as one number to rank by: tier first, then progress within it.
 * Bigger than any tier's ``max`` (Revered's is 21,000), so a higher tier always wins.
 */
export const STANDING_SCORE_TIER_SPAN = 1_000_000;

/** The member stats a leaderboard can rank. */
export const GUILD_STAT_FIELDS = {
  itemLevel: "item_level",
  totalDeaths: "total_deaths",
  honorableKills: "honorable_kills",
  killingBlows: "killing_blows",
  deathsFromPlayers: "deaths_from_players",
  totalKills: "total_kills",
  exaltedReputations: "exalted_reputations",
  dungeonKills: "dungeon_kills",
  topBossKills: "top_boss_kills",
} as const;

/** The member stats a gains board counts (the baseline carries these). */
export const GUILD_GAIN_FIELDS = {
  level: "level",
  honorableKills: "honorable_kills",
  killingBlows: "killing_blows",
  totalKills: "total_kills",
  dungeonsDone: "dungeons_done",
} as const;

/** The leaderboards' copy: a gains board's, and every other board's. */
export const LEADERBOARD_COPY = {
  tiles: {
    hint: "Pick a leaderboard",
    nobody: "Nobody yet",
    faction: "Pick a faction",
    tied: (others: number) => `+${others} tied`,
  },
  gains: {
    empty:
      "No gains to show yet. We compare each member's latest lookup with an earlier one, so gains appear once a character has been looked up on two different days.",
    viewerUnranked: "Your character has no gain here yet: it needs lookups on two different days, and a gain between them.",
  },
  other: {
    empty: (boardLabel: string) =>
      `Nobody in the guild has a number for ${boardLabel} yet. It fills in as members' characters are looked up.`,
    viewerUnranked: "Your character isn't on this board: we have no number for them here.",
  },
  list: {
    you: "You",
    yourRank: "Your rank",
    yourCharacter: "Your character",
    showTop: `Show top ${LEADERBOARD_TOP}`,
    showAll: (count: number) => `Show all ${count}`,
    boardLabel: (boardName: string) => `${boardName} leaderboard`,
    standingLabel: (factionName: string) => `${factionName} standing leaderboard`,
  },
  faction: {
    label: "Faction",
    empty: "No reputation data yet. It fills in as members' characters are looked up.",
    problem: "Couldn't load reputation standings. Check your connection and try again.",
    loadingFactions: "Loading factions…",
    viewerUnranked: (factionName: string) => `Your character has no standing with ${factionName} that we know of.`,
  },
} as const;

const GROUP_CHARACTER = "Character";
const GROUP_PVP = "PvP";
const GROUP_DUNGEONS = "Dungeons";
const GROUP_REPUTATION = "Reputation";
const GROUP_THIS_WEEK = "This week";

function stat(id: string, label: string, group: string, field: GuildStatField, extra?: Partial<LeaderboardBoard>): LeaderboardBoard {
  return {
    id, label, group, source: { kind: LEADERBOARD_SOURCE_KIND.stat, field }, ascending: false, maxLevelOnly: false,
    showBar: !extra?.ascending, ...extra,
  };
}

const STAT_BOARDS: readonly LeaderboardBoard[] = [
  // The default. Item level mostly sorts people by level below the cap. Boards everyone will eventually top out
  // (every dungeon cleared, a profession at 300, the level cap) are not ranked here: the first to get there
  // holds a milestone title for good (``guildMilestones.ts``).
  stat("item-level", "Item level (level 60)", GROUP_CHARACTER, GUILD_STAT_FIELDS.itemLevel, { maxLevelOnly: true }),
  // Every death counts (mobs, falls, players): a fresh alt would win below the cap.
  stat("fewest-deaths", "Fewest deaths (level 60)", GROUP_CHARACTER, GUILD_STAT_FIELDS.totalDeaths, {
    ascending: true, maxLevelOnly: true,
  }),
  stat("honorable-kills", "Honorable kills", GROUP_PVP, GUILD_STAT_FIELDS.honorableKills),
  stat("killing-blows", "Killing blows", GROUP_PVP, GUILD_STAT_FIELDS.killingBlows),
  stat("deaths-to-players", "Deaths to players", GROUP_PVP, GUILD_STAT_FIELDS.deathsFromPlayers),
  stat("total-kills", "Total kills", GROUP_PVP, GUILD_STAT_FIELDS.totalKills),
  // Final-boss kills, so an abandoned run never counts.
  stat("dungeons-completed", "Dungeons completed", GROUP_DUNGEONS, GUILD_STAT_FIELDS.dungeonKills),
  stat("most-farmed-boss", "Most farmed boss", GROUP_DUNGEONS, GUILD_STAT_FIELDS.topBossKills),
  stat("exalted", "Exalted reputations", GROUP_REPUTATION, GUILD_STAT_FIELDS.exaltedReputations),
  {
    id: "faction",
    label: "One faction's standing",
    group: GROUP_REPUTATION,
    source: { kind: LEADERBOARD_SOURCE_KIND.faction },
    ascending: false,
    maxLevelOnly: false,
    showBar: false,
  },
];

function gain(id: string, label: string, field: GuildGainField): LeaderboardBoard {
  return {
    id, label, group: GROUP_THIS_WEEK, source: { kind: LEADERBOARD_SOURCE_KIND.gain, field }, ascending: false, maxLevelOnly: false,
    showBar: true,
  };
}

const GAIN_BOARDS: readonly LeaderboardBoard[] = [
  gain("levels-gained", "Levels gained", GUILD_GAIN_FIELDS.level),
  gain("dungeons-gained", "New dungeon clears", GUILD_GAIN_FIELDS.dungeonsDone),
  gain("honorable-kills-gained", "Honorable kills gained", GUILD_GAIN_FIELDS.honorableKills),
  gain("killing-blows-gained", "Killing blows gained", GUILD_GAIN_FIELDS.killingBlows),
  gain("total-kills-gained", "Total kills gained", GUILD_GAIN_FIELDS.totalKills),
];

/** Every board, in picker order. The first is the default. */
export const LEADERBOARDS: readonly LeaderboardBoard[] = [...STAT_BOARDS, ...GAIN_BOARDS];
