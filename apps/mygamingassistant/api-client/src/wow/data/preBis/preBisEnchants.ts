import type { PreBisEnchantPick } from "../../types/preBis/preBisEnchantPick";

export const ENCHANT_SLOTS = ["Neck", "Back", "Chest", "Wrist", "Hands", "Feet", "Shield", "One-hand weapon", "Two-hand weapon"] as const;

const all = (n: number) => ({ strength: n, agility: n, stamina: n, intellect: n, spirit: n });

/**
 * The Forever client's permanent enchants that add a scored stat, by the spell
 * in `professions/crafting/enchanting.json`. The numbers are the enchant's own
 * effect text (a test holds them to it). Procs, resistances, weapon damage and
 * movement speed aren't scored.
 */
export const ENCHANT_PICKS: readonly PreBisEnchantPick[] = [
  { slot: "Neck", spell: 1249057, stats: { spell_power: 6 } },
  { slot: "Neck", spell: 1249058, stats: { healing: 11, spell_damage: 4 } },
  { slot: "Neck", spell: 1249059, stats: { agility: 5 } },
  { slot: "Neck", spell: 1249019, stats: { strength: 5 } },
  { slot: "Back", spell: 13882, stats: { agility: 3 } },
  { slot: "Back", spell: 25086, stats: { dodge_pct: 1 } },
  { slot: "Chest", spell: 20025, stats: all(4) },
  { slot: "Chest", spell: 13941, stats: all(3) },
  { slot: "Chest", spell: 20028, stats: { intellect: 10 } },
  { slot: "Chest", spell: 13917, stats: { intellect: 8 } },
  { slot: "Chest", spell: 20026, stats: { stamina: 10 } },
  { slot: "Wrist", spell: 1248661, stats: { intellect: 9 } },
  { slot: "Wrist", spell: 20008, stats: { intellect: 7 } },
  { slot: "Wrist", spell: 20011, stats: { stamina: 9 } },
  { slot: "Wrist", spell: 13945, stats: { stamina: 7 } },
  { slot: "Wrist", spell: 20010, stats: { strength: 9 } },
  { slot: "Wrist", spell: 13939, stats: { strength: 7 } },
  { slot: "Wrist", spell: 1248599, stats: { agility: 9 } },
  { slot: "Wrist", spell: 1248500, stats: { agility: 7 } },
  { slot: "Wrist", spell: 23802, stats: { healing: 24, spell_damage: 8 } },
  { slot: "Wrist", spell: 23801, stats: { mp5: 4 } },
  { slot: "Wrist", spell: 20009, stats: { spirit: 9 } },
  { slot: "Hands", spell: 25073, stats: { shadow_spell_damage: 20 } },
  { slot: "Hands", spell: 25078, stats: { fire_spell_damage: 20 } },
  { slot: "Hands", spell: 25074, stats: { frost_spell_damage: 20 } },
  { slot: "Hands", spell: 1248645, stats: { nature_spell_damage: 20 } },
  { slot: "Hands", spell: 25079, stats: { healing: 35, spell_damage: 12 } },
  { slot: "Hands", spell: 25080, stats: { agility: 15 } },
  { slot: "Hands", spell: 20012, stats: { agility: 10 } },
  { slot: "Hands", spell: 1248640, stats: { strength: 15 } },
  { slot: "Hands", spell: 20013, stats: { strength: 10 } },
  { slot: "Hands", spell: 13948, stats: { haste_pct: 1, spell_haste_pct: 1 } },
  { slot: "Feet", spell: 20020, stats: { stamina: 7 } },
  { slot: "Feet", spell: 13836, stats: { stamina: 5 } },
  { slot: "Feet", spell: 20023, stats: { agility: 7 } },
  { slot: "Feet", spell: 13935, stats: { agility: 5 } },
  { slot: "Feet", spell: 20024, stats: { spirit: 5 } },
  { slot: "Shield", spell: 20017, stats: { stamina: 9 } },
  { slot: "Shield", spell: 20016, stats: { spirit: 9 } },
  { slot: "Shield", spell: 13905, stats: { spirit: 7 } },
  { slot: "One-hand weapon", spell: 22749, stats: { spell_damage: 30 } },
  { slot: "One-hand weapon", spell: 22750, stats: { healing: 55, spell_damage: 19 } },
  { slot: "One-hand weapon", spell: 23804, stats: { intellect: 22 } },
  { slot: "One-hand weapon", spell: 23803, stats: { spirit: 22 } },
  { slot: "One-hand weapon", spell: 23800, stats: { agility: 15 } },
  { slot: "One-hand weapon", spell: 23799, stats: { strength: 15 } },
  { slot: "Two-hand weapon", spell: 1248607, stats: { spell_power: 55 } },
  { slot: "Two-hand weapon", spell: 1248636, stats: { healing: 100, spell_damage: 34 } },
  { slot: "Two-hand weapon", spell: 20036, stats: { intellect: 9 } },
  { slot: "Two-hand weapon", spell: 27837, stats: { agility: 25 } },
  { slot: "Two-hand weapon", spell: 1248668, stats: { strength: 25 } },
  { slot: "Two-hand weapon", spell: 20035, stats: { spirit: 9 } },
];

/** Weapon oils, best first: consumables (30 minutes), not enchants. */
export const WIZARD_OIL_SPELLS = [25129, 25128, 25126] as const;
