/** Consumables a class makes itself, by item id: how to get one. */
export const CLASS_MADE_NOTES: Readonly<Record<number, string>> = {
  6265: "Warlocks make these by killing a level-appropriate target with Drain Soul on it.",
  9421: "A warlock conjures it: ask yours, or make your own if you are one.",
  8928: "A rogue makes it with Poisons.",
  20844: "A rogue makes it with Poisons.",
};

/** Soul Shards and Healthstones are conjured: there is no auction price to show. */
export const CONJURED_ITEMS: ReadonlySet<number> = new Set([6265, 9421]);
export const DRAKEFIRE_AMULET = 16309;
/** Level every open raid asks for. */
export const RAID_LEVEL = 60;
export const RAID_PREP_STORAGE_KEY = "mga.wowForever.raidPrep.v1";
export const DEFAULT_RAID = "barrow_deeps";
export const RAID_PREP_PATH = "/wow-forever/raid-prep";
/** The raid last picked on the phone, so the page opens on it. */
export const RAID_PREP_LAST_RAID_STORAGE_KEY = "mga.wowForever.raidPrep.lastRaid.v1";
