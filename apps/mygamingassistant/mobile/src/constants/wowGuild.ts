import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_TAB_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import type { GuildTab } from "@mygamingassistant/api-client/wow/types/guild/guildTab";

export const GUILD_TITLE = "Guild";
/** The route file in the WoW stack: the website's path is named for the guild, and so is the file. */
export const GUILD_ROUTE = GUILD_SLUG;

/** The website's tabs the phone has, in the website's order. The others (Home, Who can craft?, Help each other) are not built yet. */
export const GUILD_PHONE_TABS = ["firsts", "titles", "roster"] as const satisfies readonly GuildTab[];
export type GuildPhoneTab = (typeof GUILD_PHONE_TABS)[number];
/** What a link that names no tab, or one the phone doesn't have, opens: the website's first tab (Home) isn't built. */
export const GUILD_PHONE_DEFAULT_TAB: GuildPhoneTab = "roster";
export const GUILD_PHONE_SEGMENTS = GUILD_PHONE_TABS.map((value) => ({ value, label: GUILD_TAB_LABELS[value] }));

export const GUILD_MESSAGES = {
  loading: "Loading the guild",
  tabsLabel: "Guild sections",
  searchLabel: "Search members by name",
  openCharacter: "Opens their character",
  more: (count: number) => `Show ${count} more`,
  less: "Show fewer",
  /** What a screen reader says for a title's badge: the colour is never the only signal. */
  titleLabel: (title: string, earnedFor: string) => `Guild title: ${title} (${earnedFor})`,
} as const;

export const GUILD_TEST_IDS = {
  screen: "wow-guild",
  banner: "wow-guild-banner",
  bannerSkeleton: "wow-guild-banner-skeleton",
  tabs: "wow-guild-tabs",
  tabsSkeleton: "wow-guild-tabs-skeleton",
  notice: "wow-guild-notice",
  state: "wow-guild-state",
  roster: "wow-guild-roster",
  rosterSkeleton: "wow-guild-roster-skeleton",
  rosterRowSkeleton: "wow-guild-roster-row-skeleton",
  controls: "wow-guild-controls",
  search: "wow-guild-search",
  count: "wow-guild-count",
  member: "wow-guild-member",
  memberName: "wow-guild-member-name",
  memberProfessions: "wow-guild-member-professions",
  memberSpec: "wow-guild-member-spec",
  memberTitles: "wow-guild-member-titles",
  firsts: "wow-guild-firsts",
  first: "wow-guild-first",
  firstsSkeleton: "wow-guild-firsts-skeleton",
  firstSkeleton: "wow-guild-first-skeleton",
  titles: "wow-guild-titles",
  title: "wow-guild-title",
  titlesSkeleton: "wow-guild-titles-skeleton",
  titleSkeleton: "wow-guild-title-skeleton",
  unlisted: "wow-guild-unlisted",
} as const;

/** What the loading outline draws, matching the loaded screen: the banner's height, the roster's rows and chips, the cards. */
export const GUILD_SKELETON = { chips: 4, chipWidth: 96, rows: 6, firstCards: 2, titleCards: 4, bannerChips: 3, bannerChipWidth: 110 } as const;

/** The two picture sizes that are a game icon's; the rest are line icons and medallions. */
export const GUILD_GAME_ICON_SIZE = 24 satisfies GameIconSize;

export const GUILD_ICON_SIZES = {
  profession: GUILD_GAME_ICON_SIZE,
  spec: GUILD_GAME_ICON_SIZE,
  firstMedallion: 56,
  titleMedallion: 40,
  badgeMedallion: 24,
  chip: 16,
  clock: 12,
  direction: 20,
} as const;

/** A title's medallion: its rim, the white icon and how much of the disc the icon fills. */
export const GUILD_MEDALLION = { rim: 2, iconColor: "#ffffff", iconShare: 0.55 } as const;

/** The banner's text and chips sit on the faction's colour, which is dark in both themes. */
export const GUILD_BANNER = { textColor: "#ffffff", chipBackground: "rgba(255,255,255,0.18)" } as const;

/** The class and level pickers sit side by side until a field would be narrower than this. */
export const GUILD_FIELD_BASIS = 140;

/** Members listed per screenful of the roster. */
export const GUILD_LIST_WINDOW = { initialNumToRender: 10, maxToRenderPerBatch: 8, windowSize: 7 } as const;
export const GUILD_COUNT_ANNOUNCE_DELAY_MS = 600;
