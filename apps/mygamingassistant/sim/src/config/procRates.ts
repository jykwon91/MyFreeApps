/**
 * Proc rates the item text doesn't state, each with where it comes from. A rate from the item's
 * own text needs none of these; one from here is an assumption and every result says so.
 */

/**
 * The Classic server's chance for a chance-on-hit item spell with no rate of its own: 1.8% of a
 * swing per second of weapon speed (cmangos `Unit::GetWeaponProcChance`), which is 1.08 a minute.
 */
export const CLASSIC_SERVER_ITEM_PPM = 1.08;
export const CLASSIC_SERVER_ITEM_RULE =
  'assumed rate: 1.08 procs a minute (no source states one; the Classic server rule for an item proc ' +
  'with no rate, cmangos GetWeaponProcChance)';

/** cmangos classic-db item_template spellppmRate for The Lobotomizer (19324). */
export const LOBOTOMIZER_PPM = 1;
export const LOBOTOMIZER_RULE = 'assumed rate: 1 proc a minute (Classic rate, cmangos item_template for item 19324)';

/** cmangos classic-db spell_proc_event ppmRate for Heart of Wyrmthalak's aura. */
export const WYRMTHALAK_PPM = 3;
export const WYRMTHALAK_RULE =
  'assumed rate: 3 procs a minute (Classic rate, cmangos spell_proc_event for Heart of Wyrmthalak)';

/** The Classic Era client's ProcChance for Force of Will's aura (spell 15594). */
export const FORCE_OF_WILL_CHANCE = 0.01;
/** The Forever client's ProcCategoryRecovery for the same aura. */
export const FORCE_OF_WILL_COOLDOWN_MS = 30_000;
export const FORCE_OF_WILL_RULE =
  'assumed rate: 1% a melee hit taken (Classic Era client, spell 15594); once every 30 sec (Forever client)';

/**
 * Feralheart Raiment (4) casts the spells Classic's Wildheart Raiment (4) does, whose trigger
 * (spell 27781) the Classic Era client gives ProcChance 2.
 */
export const FERALHEART_CHANCE = 0.02;
export const FERALHEART_RULE =
  'assumed rate: 2% a spellcast, melee attack or melee hit taken (Classic Era client, Wildheart spell 27781)';
