import type { StatWeights } from "../weights/statWeights";

/**
 * Armor's worth in Stamina, from the Classic armor formula: reduction =
 * armor / (armor + 400 + 85 × attacker level). For a level 60 cloth wearer
 * with about 4,000 health and 2,000 armor, one armor adds as much effective
 * health as about 0.05 Stamina.
 */
export const SURVIVE_ARMOR_WEIGHT = 0.05;
/**
 * Health as a flat pool: 15 health = 1 Stamina. Forever gives 15 health per
 * point of Stamina above 20 (Blizzard's hotfixes, December 1, 2026; was 10).
 */
export const SURVIVE_HEALTH_WEIGHT = 1 / 15;
/** How much of the class's leveling weights "Tankiest" keeps, so it never fills a slot with a do-nothing item. */
export const SURVIVE_DAMAGE_SHARE = 0.15;

export const DRAIN_TANK_WEIGHTS: StatWeights = {
  armor: 0.01,
  meleeWeaponDps: 0,
  rangedWeaponDps: 1,
  stats: { stamina: 1, health: SURVIVE_HEALTH_WEIGHT, shadow_spell_damage: 0.9, spell_damage: 0.9, spell_power: 0.9, spirit: 0.6, intellect: 0.3 },
};

export const WARLOCK_PVP_WEIGHTS: StatWeights = {
  armor: 0.02,
  meleeWeaponDps: 0,
  rangedWeaponDps: 0,
  stats: {
    stamina: 1,
    health: SURVIVE_HEALTH_WEIGHT,
    spell_power: 0.8,
    spell_damage: 0.8,
    shadow_spell_damage: 0.7,
    fire_spell_damage: 0.3,
    intellect: 0.3,
    spell_hit_pct: 6,
    spell_crit_pct: 2,
    spell_penetration: 0.3,
    all_resistance: 0.4,
    shadow_resistance: 0.15,
    fire_resistance: 0.15,
    frost_resistance: 0.15,
  },
};
