/** The guild screen's Home tab: its test ids, sizes and colours. Its words are `api-client`'s (`LEADERBOARD_COPY`, `HEROES_COPY`, `QUESTS_COPY`, `HOT_RACES_COPY`). */

export const GUILD_HOME_TEST_IDS = {
  home: "wow-guild-home",
  shoutout: "wow-guild-shoutout",
  arena: "wow-guild-arena",
  tiles: "wow-guild-tiles",
  tile: "wow-guild-tile",
  tileRow: "wow-guild-tile-row",
  results: "wow-guild-results",
  resultsHeading: "wow-guild-results-heading",
  changeBoard: "wow-guild-change-board",
  status: "wow-guild-board-status",
  list: "wow-guild-board-list",
  row: "wow-guild-board-row",
  pinned: "wow-guild-board-pinned",
  pinnedRow: "wow-guild-board-pinned-row",
  more: "wow-guild-board-more",
  less: "wow-guild-board-less",
  factionSkeleton: "wow-guild-faction-skeleton",
  factionError: "wow-guild-faction-error",
  heroes: "wow-guild-heroes",
  hero: "wow-guild-hero",
  quests: "wow-guild-quests",
  quest: "wow-guild-quest",
  questsNudge: "wow-guild-quests-nudge",
  hotRaces: "wow-guild-hot-races",
  race: "wow-guild-race",
  skeleton: "wow-guild-home-skeleton",
  shoutoutSkeleton: "wow-guild-shoutout-skeleton",
  arenaSkeleton: "wow-guild-arena-skeleton",
  tileSkeleton: "wow-guild-tile-skeleton",
  rowSkeleton: "wow-guild-row-skeleton",
  heroesSkeleton: "wow-guild-heroes-skeleton",
  changeBoardSkeleton: "wow-guild-change-board-skeleton",
  questsSkeleton: "wow-guild-quests-skeleton",
  questSkeleton: "wow-guild-quest-skeleton",
  heroSkeleton: "wow-guild-hero-skeleton",
  racesSkeleton: "wow-guild-races-skeleton",
  raceSkeleton: "wow-guild-race-skeleton",
} as const;

export const GUILD_HOME_MESSAGES = {
  loadingFaction: "Loading standings",
  changeBoard: "Change board",
} as const;

/** Rows shown per tap of "Show more" under a board's top ten. */
export const GUILD_BOARD_STEP = 25;

/** What the Home tab's loading outline draws, matching the loaded tab: tiles per group row, board rows, hero and race cards. */
export const GUILD_HOME_SKELETON = { tilesPerGroup: 2, rows: 4, heroCards: 3, questRows: 3, raceCards: 2, factionRows: 4 } as const;

/** A tile is this share of the screen's width, so the next one peeks and the row reads as scrolling sideways. */
export const GUILD_TILE_WIDTH_SHARE = 0.72;
export const GUILD_TILE_GAP = 8;
/** What sits either side of a tile row: the screen's padding and the Arena card's padding (each a `spacing.lg`), and the card's two 1pt borders. */
export const GUILD_TILE_INSET = { paddings: 4, borders: 2 } as const;

/** A rank's number scales with the user's text size up to this, so a medal stays a medal rather than a number with a ring around it. */
export const GUILD_MEDAL_MAX_FONT_SCALE = 1.3;

export const GUILD_HOME_ICON_SIZES = { heading: 20, badge: 16, trophy: 14, crown: 16, chevron: 16, medal: 32 } as const;

/** A bar against the leader's number: how thick it is. */
export const GUILD_BAR = { height: 4 } as const;

/** Gold, silver and bronze for ranks 1-3, with a dark text on the first two and white on bronze, as on the website. */
export const GUILD_MEDAL_COLORS: Readonly<Record<number, { fill: string; ring: string; text: string }>> = {
  1: { fill: "#F2C94C", ring: "#B8902A", text: "#0f172a" },
  2: { fill: "#C9CED6", ring: "#8E959F", text: "#0f172a" },
  3: { fill: "#9A5B1F", ring: "#6E3F12", text: "#ffffff" },
};

/** The Home tab's accents: the picked tile and the champion's border (gold), the heroes (ember), the shout-out (pink) and the hot races (red). */
export const GUILD_HOME_COLORS = {
  gold: "#F2C94C",
  goldDeep: "#B8902A",
  hero: "#ff8000",
  race: "#ef4444",
  raceText: { light: "#b91c1c", dark: "#f87171" },
  shoutout: "#f472b6",
  shoutoutBadge: { light: "#be185d", dark: "#f9a8d4" },
  heart: "#ec4899",
} as const;

/** How strong an accent is when used as a border (`edge`, `border`) or a tint behind content (`soft`, `faint`), as a hex alpha. */
export const GUILD_TINT = { border: "80", edge: "66", soft: "26", faint: "1a" } as const;
