import type { StandingToneName } from "../../types/character/standingToneName";
import { TONE_NAME } from "../../types/shared/toneName";

/** The game's standing tiers (Blizzard's `standing.tier`). */
export const STANDING_TIER = {
  hated: 0,
  hostile: 1,
  unfriendly: 2,
  neutral: 3,
  friendly: 4,
  honored: 5,
  revered: 6,
  exalted: 7,
} as const;

/** Each tier's name, indexed by tier. */
export const STANDING_NAMES: readonly string[] = [
  "Hated",
  "Hostile",
  "Unfriendly",
  "Neutral",
  "Friendly",
  "Honored",
  "Revered",
  "Exalted",
];

/** The pane's colours: red, orange, yellow, then green from Friendly up. Indexed by tier. */
export const STANDING_TONE_KEYS: readonly StandingToneName[] = [
  TONE_NAME.danger,
  TONE_NAME.danger,
  TONE_NAME.warning,
  TONE_NAME.caution,
  TONE_NAME.success,
  TONE_NAME.success,
  TONE_NAME.success,
  TONE_NAME.success,
];

/** Booty Bay, Gadgetzan, Ratchet, Everlook…: at Hostile or worse their guards attack you. */
export const STEAMWHEEDLE_GROUP_ID = 169;
export const GUARDS_ATTACK_NOTE = "Its guards attack you on sight";

/** The group for factions under no header. */
export const OTHER_GROUP_ID = 0;
export const OTHER_GROUP_NAME = "Other";

export const REPUTATIONS_FAILED_NOTE =
  "Blizzard didn't send this character's reputations. Log in and out once, then look again.";
export const NO_REPUTATIONS_NOTE = "This character hasn't met any faction yet.";
export const REPUTATIONS_FAILED_SUMMARY = "Couldn't load";
export const NO_REPUTATIONS_SUMMARY = "None met yet";
