/** An item's stat lines as the armory printed them, in the item file's terms. */
export interface ArmoryStats {
  /** Its "N Armor" line plus any "+N Bonus Armor"; null when it has neither. */
  readonly armor: number | null;
  /** Primary stats: strength, agility, stamina, intellect, spirit. */
  readonly stats: Readonly<Record<string, number>>;
  readonly resistances: Readonly<Record<string, number>>;
  /** Every other stat, in the client's words ("+22 Shadow Spell Damage"). */
  readonly lines: readonly string[];
  /** Lines in no wording the sim reads. */
  readonly unread: readonly string[];
}
