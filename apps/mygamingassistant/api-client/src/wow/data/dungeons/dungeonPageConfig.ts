/** The dungeon index; each dungeon's page is under it. */
export const DUNGEONS_PAGE_PATH = "/wow-forever/dungeons";

/** Rows the index skeleton draws while the data loads (19 Classic dungeons Forever has + 9 it added). */
export const DUNGEON_LIST_SKELETON_ROWS = 28;

/** Boss sections, and loot rows in each, the dungeon page's skeleton draws. */
export const DUNGEON_SKELETON_BOSSES = 3;
export const DUNGEON_SKELETON_LOOT_ROWS = 2;
/** Fact rows in the skeleton's "When you can go" section (level, lowest level, group size, key). */
export const DUNGEON_SKELETON_FACTS = 4;

/** What a boss's Drops shows when there's nothing to list, and a dungeon with no boss list. */
export const DUNGEON_LOOT_EMPTY = {
  noList: "No loot list for this boss yet.",
  notInForever: "None of this boss's Classic loot is in the Forever game files yet.",
  noBosses: "The boss list for this dungeon isn't in our data yet.",
} as const;

/** What a dungeon run in parts (Lower / Upper Blackrock Spire, Dire Maul's wings) says over its parts' boss lists. */
export const DUNGEON_SECTIONS_COPY = {
  note: "Grouped by the part of the dungeon each boss is in, as in Classic. Forever gives the whole dungeon one level.",
} as const;

/** What a new Forever dungeon's page says where the client gives us nothing. */
export const FOREVER_DUNGEON_COPY = {
  tag: "New in Forever",
  notKnown: "Not known yet",
  areaOnly: "The game lists it in this area. The exact door isn't known yet.",
  noPlace: "We don't know where the entrance is yet.",
  loot: "What the bosses drop isn't known yet for Forever's new dungeons.",
  legend: "Where Forever's new dungeons are",
  entranceLink: "Show entrance on the World Map",
  areaLink: (zoneName: string) => `Show ${zoneName} on the World Map`,
} as const;

/**
 * What the Ask chat's `dungeon_info` tells the model it doesn't know about a
 * dungeon Forever added, so a missing fact never reads as "there's no rule".
 */
export const FOREVER_DUNGEON_UNKNOWN = {
  value: "not known yet",
  facts: ["lowest_level_to_enter", "entrance_door", "keys_or_attunement", "boss_loot"],
} as const;

/** Quest lines, and steps in each, the dungeon page's skeleton draws in its "Before you go" section. */
export const DUNGEON_SKELETON_QUEST_LINES = 2;
export const DUNGEON_SKELETON_LINE_STEPS = 3;

/** Quest rows the dungeon page's skeleton draws in its Quests section. */
export const DUNGEON_SKELETON_QUESTS = 4;

/** What the Quests section shows when there's nothing to list. */
export const DUNGEON_QUESTS_EMPTY = {
  none: "No quests for this dungeon in our data yet.",
  noneForFaction: "No quests for this dungeon for your faction in our data yet.",
} as const;

/** What a new Forever dungeon's Quests section (Blizzard's Game Data API) says. */
export const FOREVER_DUNGEON_QUESTS_COPY = {
  source: "From Blizzard's own game data",
  notInData: "Blizzard's data has no quest levels, givers or objectives.",
  none: "Blizzard's data lists no quests for this dungeon.",
  noneForFaction: "Blizzard's data lists no quests in this dungeon for your faction.",
  zoneQuests: "Quests filed under the surrounding zone aren't shown here.",
  repeatable: "Repeatable",
  needs: "Needs",
  rewards: "Rewards",
  spell: "Spell",
  heading: "Quests",
  factionLabel: "Quests for",
  bothFactions: "Both factions",
} as const;

/** An opened quest's "Quest chain" lists this many of the quests after it, then says how many more. */
export const QUEST_CHAIN_AFTER_SHOWN = 3;

/** Whether a quest can be shared: the row's badge, and the sentence an opened quest gives. */
export const QUEST_SHARING_COPY = {
  shareable: { badge: "Shareable", detail: "Share it from your quest log with party members who meet its level." },
  /** A shareable quest with quests before it: party members can only take it once they've done those. */
  afterChain: {
    badge: (count: number) => `Shareable only if they've done the ${count === 1 ? "quest" : `${count} quests`} before it`,
    detail: (titles: string) =>
      `Share it from your quest log, but a party member can only accept it once they've done the quests before it (${titles}) and meet its level. Anyone who hasn't has to do those first.`,
  },
  notShareable: { badge: "Can't share", detail: "Everyone in your group has to get it themselves, from its quest giver or the item that starts it." },
} as const;

/** How far the World Map zooms in on a quest giver its link marks (1 = the whole zone). */
export const QUEST_GIVER_MAP_SCALE = 2;
/** The id of the one mark a quest giver's World Map link carries. */
export const QUEST_GIVER_MARK_ID = "quest-giver";

/** The dungeon page's "Before you go" list: each dungeon quest's line, the quests before it included. */
export const BEFORE_YOU_GO_COPY = {
  heading: "Before you go",
  intro: "Each dungeon quest and the quests you need to do first, in order, with who gives them and where.",
  showAll: (count: number, mapName: string) =>
    `Show ${count === 1 ? "the quest giver" : `all ${count} quest givers`} in ${mapName} on the World Map`,
  showLine: (count: number, mapName: string) =>
    `Show ${count === 1 ? "its quest giver" : `its ${count} quest givers`} in ${mapName} on the World Map`,
  steps: (count: number) => `${count} quests`,
  classOnly: (classes: string) => `${classes} only`,
  skillOnly: (skill: string) => `Needs ${skill}`,
  noGiver: "Who gives it isn't in our data",
  dungeonQuest: "Dungeon quest",
  itemStarts: "an item starts it",
  ticksHint: "Tick each quest as you finish it to see where you are. Ticks are saved in this browser and show on every dungeon page.",
  pickCharacter: "Pick your character to tick the quests you've done automatically",
  battleNetReady: (name: string) =>
    `Quests ${name} completed are ticked from Battle.net. It updates after you log out, so tick a new one yourself meanwhile.`,
  battleNetNotFound: (name: string) => `We can't find ${name} on Battle.net. Tick quests yourself, or pick another character.`,
  battleNetLoading: "Checking Battle.net for quests you've done",
  battleNetError: "Couldn't check Battle.net for quests you've done. You can still tick them yourself.",
  changeCharacter: "Change character",
  addon: "See these quests in game with the MGA Dungeon Quests addon",
  battleNetChip: "Battle.net",
  doneLabel: (step: number, title: string) => `Step ${step}, ${title}: done`,
  battleNetDoneLabel: (step: number, title: string) => `Step ${step}, ${title}: done on Battle.net, can't be unticked here`,
  notStarted: "Not started —",
  next: "Next:",
  allDone: "All done",
  stepOf: (step: number, of: number) => `step ${step} of ${of}`,
  from: (giver: string, zone: string | null) => (zone ? ` from ${giver} in ${zone}` : ` from ${giver}`),
  clear: "Clear my manual ticks for this dungeon",
  cleared: (count: number): string => `Cleared ${count === 1 ? "1 manual tick" : `${count} manual ticks`}`,
  unticked: (count: number): string => `Unticked ${count} quests`,
} as const;
