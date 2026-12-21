import { FACTION, type PlayerFaction } from "../../types/worldMap";

/** The four parts of the plan, in the order the website lists them. */
export const PRE_BIS_SECTIONS = ["slots", "runs", "route", "enchants"] as const;

export const PRE_BIS_PATH = "/wow-forever/pre-bis";

/** Ranked items looked at per slot, so a slot still has a next best when the first ones have no known way. */
export const PRE_BIS_CHOICES_PER_SLOT = 8;

/** An auction price from here up counts as very expensive: the next best is called out (50 gold). */
export const PRE_BIS_PRICEY_COPPER = 500_000;

/** Ids of the items and enchants ticked "I have it". */
export const PRE_BIS_HAVE_STORAGE_KEY = "mga.wowForever.preBis.have.v1";

/** Where the route starts: the capital most players keep their hearthstone in. */
export const PRE_BIS_ROUTE_START: Readonly<Record<PlayerFaction, { zoneId: number; name: string; x: number; y: number }>> = {
  [FACTION.alliance]: { zoneId: 1453, name: "Stormwind City", x: 62, y: 75 },
  [FACTION.horde]: { zoneId: 1454, name: "Orgrimmar", x: 54, y: 68 },
};

/** Slots you fill twice. */
export const PRE_BIS_DOUBLE_SLOTS: ReadonlySet<string> = new Set(["finger", "trinket"]);

/** Keys and attunements by dungeon (instance map id). Classic data: Forever's aren't published. */
export const PRE_BIS_DUNGEON_ACCESS: Readonly<Record<number, string>> = {
  229: "Upper Blackrock Spire needs one group member with the Seal of Ascension.",
  230: "A Shadowforge Key is a shortcut, not required.",
  289: "One group member needs the Skeleton Key (or a rogue can pick the gate).",
  329: "The Key to the City opens the service entrance; it isn't required for the main gate.",
  429: "The West and North wings need the Crescent Key, from Pusillin in the East wing.",
};

/** Slots with no pre-raid enchant or augment to get. */
export const PRE_BIS_NO_AUGMENT_NOTES: readonly { slot: string; note: string }[] = [
  {
    slot: "Head and legs",
    note: "No way known before raiding. Classic's Dire Maul libram quests (Arcanum of Focus and others) and the lesser arcanum quests aren't in the Forever client's quest list.",
  },
  { slot: "Shoulder", note: "No pre-raid damage enchant known. Classic's are Zul'Gurub (raid) or resistance only." },
];

/** Open-world bosses that take a raid: their loot isn't pre-raid. */
export const PRE_BIS_WORLD_BOSSES: ReadonlySet<string> = new Set(["Azuregos", "Lord Kazzak", "Emeriss", "Lethon", "Taerar", "Ysondre"]);

/**
 * Quest items the Classic data can't place, by item id -> dungeon map id. The voodoo feathers of the level 50
 * Warlock and Warrior class quests drop from trolls in Sunken Temple that cmangos spawns by script.
 */
export const PRE_BIS_OBJECTIVE_DUNGEONS: ReadonlyMap<number, number> = new Map([
  [20606, 109],
  [20607, 109],
  [20608, 109],
]);
