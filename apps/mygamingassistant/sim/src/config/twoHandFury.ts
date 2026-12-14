/**
 * A Fury warrior with a two-handed weapon, which the engine has no preset for.
 *
 * Source: Method.gg, "WoW Forever Fury Warrior Rotation & Playstyle Guide" (patch 1.60.1, updated
 * 14 Dec 2026). Its priority, for Fury with either weapon setup: Battle Shout, Execute under 20%,
 * Bloodthirst, Whirlwind, Overpower, Sunder Armor if tasked, Heroic Strike above 60 rage. That is
 * the engine's dual-wield Berserker list with a higher Heroic Strike threshold (the engine's 42 was
 * measured on a dual-wielder). Overpower is left out as that list leaves it out: it needs Battle
 * Stance, and the Berserker lists never change stance.
 */
export const TWO_HAND_FURY_PRESET_ID = 'two_hand_fury';
export const TWO_HAND_FURY_LABEL = '2H Fury';
export const TWO_HAND_FURY_ROTATION_NAME = 'Warrior (Two-Hander, Berserker)';
export const TWO_HAND_FURY_HEROIC_STRIKE_RAGE = 60;
