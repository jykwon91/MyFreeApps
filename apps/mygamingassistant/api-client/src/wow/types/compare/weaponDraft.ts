/** A weapon's damage range and speed as typed: each may still be empty. */
export interface WeaponDraft {
  minDamage: number | null;
  maxDamage: number | null;
  speed: number | null;
}
