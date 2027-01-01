import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_TAB_LABELS, GUILD_TABS } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import type { SimDirection } from "@mygamingassistant/api-client/wow/types/guild/sim/simDirection";
import type { ChipTone } from "@platform/mobile";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";

export const GUILD_TITLE = "Guild";
/** The route file in the WoW stack: the website's path is named for the guild, and so is the file. */
export const GUILD_ROUTE = GUILD_SLUG;

/** The guild page's tabs: the phone has every one of them, in the website's order. The strip scrolls sideways, so the sixth needs no layout change. */
export const GUILD_PHONE_SEGMENTS = GUILD_TABS.map((value) => ({ value, label: GUILD_TAB_LABELS[value] }));

/** The tone of a simulated gain's chip: the words say it too. */
export const GUILD_HELP_GAIN_TONE = { better: "success", worse: "danger", same: "neutral" } as const satisfies Record<SimDirection, ChipTone>;

export const GUILD_MESSAGES = {
  loading: "Loading the guild",
  searchLabel: "Search members by name",
  openCharacter: "Opens their character",
  more: (count: number) => `Show ${count} more`,
  less: "Show fewer",
  openProfession: "Opens its guide",
  /** One crafter's row as a screen reader says it: name, class, then the skill when there is one. */
  crafterLabel: (name: string, className: string | null, skill: string | null) => [name, className, skill === null ? null : `skill ${skill}`].filter(Boolean).join(", "),
} as const;

export const GUILD_TEST_IDS = {
  screen: "wow-guild",
  banner: "wow-guild-banner",
  bannerSkeleton: "wow-guild-banner-skeleton",
  tabs: "wow-guild-tabs",
  tabsSkeleton: "wow-guild-tabs-skeleton",
  loadProblem: "wow-guild-load-problem",
  refresh: "wow-guild-refresh",
  refreshNote: "wow-guild-refresh-note",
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
  crafting: "wow-guild-crafting",
  craftingSkeleton: "wow-guild-crafting-skeleton",
  recipeSearch: "wow-guild-recipe-search",
  recipeCut: "wow-guild-recipe-cut",
  recipeStatus: "wow-guild-recipe-status",
  recipeHeld: "wow-guild-recipe-held",
  recipeBookProblem: "wow-guild-recipe-book-problem",
  recipe: "wow-guild-recipe",
  recipeSkeleton: "wow-guild-recipe-skeleton",
  crafter: "wow-guild-crafter",
  help: "wow-guild-help",
  helpSkeleton: "wow-guild-help-skeleton",
  helpCardSkeleton: "wow-guild-help-card-skeleton",
  helpFilters: "wow-guild-help-filters",
  helpSummary: "wow-guild-help-summary",
  helpHeld: "wow-guild-help-held",
  helpProblem: "wow-guild-help-problem",
  helpSimProblem: "wow-guild-help-sim-problem",
  helpNotes: "wow-guild-help-notes",
  helpMadeBy: "wow-guild-help-made-by",
  helpEmpty: "wow-guild-help-empty",
  helpCard: "wow-guild-help-card",
  helpOption: "wow-guild-help-option",
  helpGain: "wow-guild-help-gain",
  helpEmptySlots: "wow-guild-help-empty-slots",
  helpViews: "wow-guild-help-views",
  resistSchools: "wow-guild-resist-schools",
  resistFight: "wow-guild-resist-fight",
  resistFightSkeleton: "wow-guild-resist-fight-skeleton",
  resistProblem: "wow-guild-resist-problem",
  resistNote: "wow-guild-resist-note",
  resistAbout: "wow-guild-resist-about",
  resistResistance: "wow-guild-resist-resistance",
} as const;

/** What the loading outline draws, matching the loaded screen: the banner's height, the roster's rows and chips, the cards. */
export const GUILD_SKELETON = { resistFightLines: 4, resistFolds: 3, helpCards: 3, chips: 4, chipWidth: 96, rows: 6, firstCards: 2, titleCards: 4, bannerChips: 3, bannerChipWidth: 110 } as const;

/** The one picture size that is a game icon's; the rest are line icons and medallions. */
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

/** A recipe card whose search is being replaced by a newer one: still readable, plainly on its way out. */
export const GUILD_STALE_OPACITY = 0.5;
