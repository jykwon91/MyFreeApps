import type { BackLinkState } from "../../types/shared/backLinkState";
import type { PaperDollSlot } from "../../types/character/paperDollSlot";

/** Names this browser looked up, most recent first. Names only — never the answers. */
export const RECENT_CHARACTERS_STORAGE_KEY = "mga.wowForever.character.v1";
export const RECENT_CHARACTERS_MAX = 5;

/** The character page: /wow-forever/character/:slug. */
export const CHARACTER_PAGE_PATH = "/wow-forever/character";

/** Where the character page's back arrow goes unless the visitor arrived from somewhere that said otherwise. */
export const CHARACTER_DEFAULT_BACK: BackLinkState = { backTo: "/wow-forever", backLabel: "Back to WoW Forever" };

export const CHARACTER_API_PATH = "/wow/characters";
/** The website's address for it (the render is a plain <img>). The phone app puts its API's base URL before `CHARACTER_API_PATH` instead. */
export const CHARACTER_API_BASE = `/api${CHARACTER_API_PATH}`;

/** Blizzard's faction key as the game names it. */
export const FACTION_LABELS: Readonly<Record<string, string>> = { alliance: "Alliance", horde: "Horde" };

/** The game's character pane: left column, right column, then the weapons along the bottom. */
export const PAPER_DOLL_LEFT: readonly PaperDollSlot[] = [
  { slot: "HEAD", label: "Head" },
  { slot: "NECK", label: "Neck" },
  { slot: "SHOULDER", label: "Shoulder" },
  { slot: "BACK", label: "Back" },
  { slot: "CHEST", label: "Chest" },
  { slot: "SHIRT", label: "Shirt" },
  { slot: "TABARD", label: "Tabard" },
  { slot: "WRIST", label: "Wrist" },
];

export const PAPER_DOLL_RIGHT: readonly PaperDollSlot[] = [
  { slot: "HANDS", label: "Hands" },
  { slot: "WAIST", label: "Waist" },
  { slot: "LEGS", label: "Legs" },
  { slot: "FEET", label: "Feet" },
  { slot: "FINGER_1", label: "Ring" },
  { slot: "FINGER_2", label: "Ring" },
  { slot: "TRINKET_1", label: "Trinket" },
  { slot: "TRINKET_2", label: "Trinket" },
];

export const PAPER_DOLL_WEAPONS: readonly PaperDollSlot[] = [
  { slot: "MAIN_HAND", label: "Main hand" },
  { slot: "OFF_HAND", label: "Off hand" },
  { slot: "RANGED", label: "Ranged" },
  { slot: "AMMO", label: "Ammo" },
];

/** Shown only when something is in it: an empty ammo pouch isn't a gap in a caster's gear. */
export const OPTIONAL_SLOTS: ReadonlySet<string> = new Set(["AMMO"]);

/** A main hand of this type fills the off hand too. */
export const TWO_HAND_INVENTORY_TYPE = "TWOHWEAPON";
export const SHIELD_INVENTORY_TYPE = "SHIELD";
export const OFF_HAND_SLOT = "OFF_HAND";
export const MAIN_HAND_SLOT = "MAIN_HAND";

/** Green for what gear adds — the game's equip-bonus colour, readable in both themes. */
export const CHARACTER_BONUS_TEXT = "text-green-700 dark:text-green-400";

/** The lookup form's small print on the character page. */
export const CHARACTER_GEAR_NOTE = "US characters. Blizzard updates a character when they log out, so gear changed since then shows after your next log out.";
