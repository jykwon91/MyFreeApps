import type { WeaponDraft } from "../../types/compare/weaponDraft";
import type { WeaponStats } from "../../types/compareItem";

export function toWeaponDraft(weapon: WeaponStats | null): WeaponDraft {
  return { minDamage: weapon?.minDamage ?? null, maxDamage: weapon?.maxDamage ?? null, speed: weapon?.speed ?? null };
}

/** The weapon a draft stands for, or null until all three numbers are valid. */
export function weaponFromDraft(d: WeaponDraft): WeaponStats | null {
  if (d.minDamage === null || d.maxDamage === null || d.speed === null) return null;
  if (d.speed <= 0 || d.maxDamage < d.minDamage || d.minDamage < 0) return null;
  return { minDamage: d.minDamage, maxDamage: d.maxDamage, speed: d.speed };
}

/** The draft to show once `weapon` arrives from outside: a null while the draft is complete is a reset, not a half-typed draft. */
export function draftAfterOutsideChange(weapon: WeaponStats | null, draft: WeaponDraft): WeaponDraft {
  if (weapon !== null || weaponFromDraft(draft) !== null) return toWeaponDraft(weapon);
  return draft;
}
