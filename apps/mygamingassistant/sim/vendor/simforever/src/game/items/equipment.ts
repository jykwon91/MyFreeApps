import type {
  AttackTableKind,
  DamageSchool,
  PartialStats,
  WeaponProfile,
  WeaponSlot,
  WeaponType,
} from '../../engine';
import type { ThreatModifier } from '../../engine';
import { AttackTableModifiers } from '../../engine';
import type { CombatStyleId } from '../character';
import { getCombatStyle } from '../character';
import { attackPowerCoefficientFor, normalizedPowerCoefficientFor } from '../combat/weaponDamage';
import { rageFromSwing } from '../combat/resourceRules';
import { OFF_HAND_DAMAGE_MULTIPLIER } from '../actors/weapons';
import type { Equipment, EquipmentSlot, Item, ItemSet, SetBonus, UnmodelledEffect } from './Item';
import { weaponSlotFor } from './Item';
import { ENCHANTS_BY_ID, ITEMS_BY_ID, ITEM_SETS } from './itemData';
import type { SetBonusId } from './setBonuses';

/**
 * Turning equipment into what the simulation needs.
 *
 * Two things come out of a set of equipped items: the stats they add, and the
 * weapons that swing. Everything else an item does is unmodelled and is
 * reported rather than applied.
 */

/** Every stat the equipped items and their enchants add together. */
export function statsFromEquipment(equipment: Equipment): PartialStats {
  const total: Record<string, number> = {};

  const add = (stats: PartialStats) => {
    for (const [name, value] of Object.entries(stats)) {
      if (typeof value !== 'number') continue;
      total[name] = (total[name] ?? 0) + value;
    }
  };

  for (const [slot, equipped] of Object.entries(equipment)) {
    if (!equipped) continue;

    // A two-hander and a one-hander cannot both be swinging. The style decides
    // which slot is live, and `weaponsForEquipment` honours that; stats follow
    // the same rule so a character cannot wear both and bank both sets.
    const item = ITEMS_BY_ID.get(equipped.itemId);
    if (item) add(item.stats);

    if (equipped.enchantId !== undefined) {
      const enchant = ENCHANTS_BY_ID.get(equipped.enchantId);
      if (enchant) add(enchant.stats);
    }

    void slot;
  }

  return total as PartialStats;
}

/** MGA: a set the live equipment wears, and the bonuses its piece count reaches. */
export interface WornSet {
  readonly set: ItemSet;
  readonly pieces: number;
  readonly bonuses: readonly SetBonus[];
}

/**
 * MGA: the set bonuses the LIVE equipment reaches.
 *
 * A piece counts once per item id, so two copies of one set ring are one
 * piece: the server counts a set's items by id (MaNGOS's
 * `Player::AddItemsSetItem` returns early on an id it has already counted).
 * Off `liveEquipment`, so a two-hander a shield build can't hold is not a piece.
 */
export function wornSets(equipment: Equipment, style: CombatStyleId): readonly WornSet[] {
  const itemsBySet = new Map<number, Set<number>>();
  for (const equipped of Object.values(liveEquipment(equipment, style))) {
    if (!equipped) continue;
    const setId = ITEMS_BY_ID.get(equipped.itemId)?.setId;
    if (setId === undefined) continue;
    itemsBySet.set(setId, (itemsBySet.get(setId) ?? new Set()).add(equipped.itemId));
  }
  return [...itemsBySet].flatMap(([setId, items]) => {
    const set = ITEM_SETS.get(setId);
    if (!set) throw new Error(`No item set ${setId}`);
    const bonuses = set.bonuses.filter((bonus) => bonus.pieces <= items.size);
    return bonuses.length > 0 ? [{ set, pieces: items.size, bonuses }] : [];
  });
}

/** MGA: every active set bonus, flattened. */
function activeSetBonuses(equipment: Equipment, style: CombatStyleId): readonly SetBonus[] {
  return wornSets(equipment, style).flatMap((worn) => worn.bonuses);
}

/** MGA: the set procs (`setBonuses.ts`) the worn sets switch on. */
export function setBonusIdsForEquipment(equipment: Equipment, style: CombatStyleId): readonly SetBonusId[] {
  return activeSetBonuses(equipment, style).flatMap((bonus) => bonus.procs);
}

/**
 * The same, but honouring which weapon slots a style actually uses.
 *
 * A dual-wielder wearing a two-hander should not get the two-hander's strength,
 * so the weapon slots the style does not use contribute nothing.
 */
export function statsForStyle(equipment: Equipment, style: CombatStyleId): PartialStats {
  const live = liveEquipment(equipment, style);
  const total: Record<string, number> = { ...statsFromEquipment(live) };

  /*
   * AND THE STATS THAT ONLY THIS STYLE READS.
   *
   * "+172 Attack Power in Cat, Bear, and Dire Bear forms only" -- the Glaive of
   * Obsidian Fury, held by both feral Druid profiles, and listed in HANDOVER.md
   * as a known understatement of those two figures for as long as the item has
   * existed. This is the one function that has both halves of the answer: which
   * slots the style fills, and which style it is.
   *
   * OFF `live` LIKE EVERYTHING ELSE, so a two-hander's conditional stat cannot
   * count on a build holding a one-hander any more than its strength can.
   */
  for (const equipped of Object.values(live)) {
    if (!equipped) continue;
    const item = ITEMS_BY_ID.get(equipped.itemId);
    const scoped = item?.styleStats[style];
    if (!scoped) continue;
    for (const [name, value] of Object.entries(scoped)) {
      if (typeof value !== 'number') continue;
      total[name] = (total[name] ?? 0) + value;
    }
  }

  // MGA: and what the worn sets add.
  for (const bonus of activeSetBonuses(equipment, style)) {
    for (const [name, value] of Object.entries(bonus.stats)) {
      if (typeof value !== 'number') continue;
      total[name] = (total[name] ?? 0) + value;
    }
  }

  return total as PartialStats;
}

/**
 * The equipment's HASTE, one source per item and one per enchant (round 63).
 *
 * The owner's ruling is that every haste effect is its own source and they
 * multiply, so three "+1% Haste" enchants are 1.01 cubed rather than 1.03 --
 * which only works if they reach the stat block apart. `statsForStyle` still
 * counts them in its total; `createPlayer` takes them back out and adds each
 * one as a modifier of its own. Off `live`, like the stats.
 */
export function hasteSourcesForStyle(
  equipment: Equipment,
  style: CombatStyleId,
): readonly { readonly id: string; readonly rating: number }[] {
  const sources: { id: string; rating: number }[] = [];
  for (const [slot, equipped] of Object.entries(liveEquipment(equipment, style))) {
    if (!equipped) continue;
    const item = ITEMS_BY_ID.get(equipped.itemId);
    const fromItem = (item?.stats.hasteRating ?? 0) + (item?.styleStats[style]?.hasteRating ?? 0);
    if (fromItem !== 0) sources.push({ id: `item:${slot}`, rating: fromItem });
    const enchant = equipped.enchantId !== undefined ? ENCHANTS_BY_ID.get(equipped.enchantId) : undefined;
    const fromEnchant = enchant?.stats.hasteRating ?? 0;
    if (fromEnchant !== 0) sources.push({ id: `enchant:${slot}`, rating: fromEnchant });
  }
  for (const worn of wornSets(equipment, style)) {
    for (const bonus of worn.bonuses) {
      const rating = bonus.stats.hasteRating ?? 0;
      if (rating !== 0) sources.push({ id: `set:${worn.set.id}:${bonus.pieces}`, rating });
    }
  }
  return sources;
}

/**
 * Spell power scoped to ONE SCHOOL, totalled across the equipped set.
 *
 * ----------------------------------------------------------------------------
 * The other half of `statsForStyle`, for the item lines that name a school:
 * "Increases damage done by Shadow spells and effects by up to 39". It is not
 * a flat stat and cannot be one -- `STAT_NAMES` is a closed set -- so it takes
 * its own route out of the equipment and lands on `SchoolModifiers` in
 * `createPlayer`.
 *
 * OFF THE SAME `liveEquipment` AS EVERYTHING ELSE, which is the whole reason
 * it is here rather than summed at the call site: a two-hander's Shadow power
 * must not count on a build holding a one-hander, exactly as its strength must
 * not. Reading the equipment map directly is the mistake this function exists
 * to make impossible.
 *
 * MGA: a client enchant or a set bonus that names a school adds here too.
 * ----------------------------------------------------------------------------
 */
export function schoolPowerForStyle(
  equipment: Equipment,
  style: CombatStyleId,
): Readonly<Partial<Record<DamageSchool, number>>> {
  const total: Partial<Record<DamageSchool, number>> = {};
  const add = (schoolPower: Readonly<Partial<Record<DamageSchool, number>>> | undefined) => {
    for (const [school, value] of Object.entries(schoolPower ?? {})) {
      const key = school as DamageSchool;
      total[key] = (total[key] ?? 0) + value;
    }
  };
  for (const equipped of Object.values(liveEquipment(equipment, style))) {
    if (!equipped) continue;
    add(ITEMS_BY_ID.get(equipped.itemId)?.schoolPower);
    if (equipped.enchantId !== undefined) add(ENCHANTS_BY_ID.get(equipped.enchantId)?.schoolPower);
  }
  for (const bonus of activeSetBonuses(equipment, style)) add(bonus.schoolPower);
  return total;
}

/**
 * Armor contributed BY EQUIPPED ITEMS, on its own.
 *
 * Toughness raises "your Armor value from items", and a character's armor is
 * items plus everything else -- the class base, and in time buffs and consumables
 * that are not worn. One combined number cannot express the talent: a
 * percentage of it would scale the base too and overstate what Toughness does.
 *
 * Derived from the same `liveEquipment` the stats are, so the two can never
 * disagree about which slots this style actually fills. Reading the equipment
 * map directly would count a two-hander's armor on a shield build.
 */
/**
 * Resistance by school across the equipped set, FOR DISPLAY ONLY.
 *
 * Nothing in the engine reads this. There is no resistance stat and Forever
 * states no formula for magic mitigation, so a resistance cannot change a
 * fight -- the ruleset owner asked for a total to look at, and that is all
 * this is. The Gear panel still lists every one under "Equipped but not
 * simulated", which is what stops a number on screen from implying a
 * mechanic behind it.
 *
 * Off the same `liveEquipment` as everything else, so a two-hander's
 * resistance is not counted on a shield build.
 */
export function resistancesFromItems(
  equipment: Equipment,
  style: CombatStyleId,
): Readonly<Record<string, number>> {
  const total: Record<string, number> = {};
  for (const equipped of Object.values(liveEquipment(equipment, style))) {
    if (!equipped) continue;
    const item = ITEMS_BY_ID.get(equipped.itemId);
    if (!item) continue;
    for (const [school, value] of Object.entries(item.resistances)) {
      total[school] = (total[school] ?? 0) + value;
    }
  }
  return total;
}

export function armorFromItems(equipment: Equipment, style: CombatStyleId): number {
  /*
   * ITEMS ONLY, WHICH IS WHY THIS NO LONGER GOES THROUGH `statsFromEquipment`.
   *
   * The ruleset owner's ruling on the cloak's "+60 Armor": an enchant's armor
   * does NOT count as armor from items. So Toughness and Thick Hide scale what
   * the plate supplies and not what was enchanted onto it, and the sixty points
   * reach the character once, flat.
   *
   * Worth nothing on the day it was written -- no enchant granted armor before
   * that one -- and wrong the day one does, in the direction that reads as a
   * slightly better tank rather than as an error.
   */
  let total = 0;
  for (const equipped of Object.values(liveEquipment(equipment, style))) {
    if (!equipped) continue;
    total += ITEMS_BY_ID.get(equipped.itemId)?.stats.armor ?? 0;
  }
  return total;
}

/**
 * Crit, crit damage, hit and damage that the equipped items and enchants scope
 * to some attack tables.
 *
 * ----------------------------------------------------------------------------
 * The third thing to come out of a set of equipment, after the stats and the
 * weapons: the ranged weapon enchant's "+2% Crit Chance", and item lines such
 * as "chance to hit with ranged weapons". Neither can be a stat: `critChance`
 * is every attack a character makes, and these reach some and nothing else.
 *
 * OFF THE SAME `liveEquipment` AS EVERYTHING ELSE, for the reason
 * `schoolPowerForStyle` spells out: a slot the style cannot fill contributes
 * nothing, and reading the equipment map directly is the mistake these
 * functions exist to make impossible.
 * ----------------------------------------------------------------------------
 */
export function attackTableModifiersForStyle(
  equipment: Equipment,
  style: CombatStyleId,
): AttackTableModifiers {
  const modifiers = new AttackTableModifiers();
  for (const equipped of Object.values(liveEquipment(equipment, style))) {
    if (!equipped) continue;
    const enchant = equipped.enchantId === undefined ? undefined : ENCHANTS_BY_ID.get(equipped.enchantId);
    for (const scoped of [ITEMS_BY_ID.get(equipped.itemId)?.tableModifiers, enchant?.attackTableModifiers]) {
      for (const [table, modifier] of Object.entries(scoped ?? {})) {
        modifiers.add(table as AttackTableKind, modifier);
      }
    }
  }
  for (const bonus of activeSetBonuses(equipment, style)) {
    for (const [table, modifier] of Object.entries(bonus.tableModifiers)) {
      modifiers.add(table as AttackTableKind, modifier);
    }
  }
  return modifiers;
}

/** Every equipped enchant's threat factor, one per enchant: they multiply. */
export function threatModifiersForStyle(
  equipment: Equipment,
  style: CombatStyleId,
): readonly ThreatModifier[] {
  const out: ThreatModifier[] = [];
  for (const equipped of Object.values(liveEquipment(equipment, style))) {
    if (!equipped?.enchantId) continue;
    const multiplier = ENCHANTS_BY_ID.get(equipped.enchantId)?.threatMultiplier;
    if (multiplier !== undefined) out.push({ multiplier });
  }
  return out;
}

/**
 * The equipped set with the slots this style cannot physically fill removed.
 *
 * Only genuine conflicts are dropped, and there are two:
 *
 *   - A two-hander and a one-hander both want the main hand, so a style takes
 *     one or the other and the loser contributes nothing.
 *   - A style with no off-hand weapon cannot hold one.
 *
 * THE RANGED SLOT IS NOT A CONFLICT. A bow sits alongside a sword; it simply
 * does not swing while the character is meleeing. Stripping it here discarded
 * Striker's Mark's +22 attack power and +1% hit from every melee warrior, which
 * is the kind of missing stat that looks like nothing at all. Whether the bow
 * SWINGS is decided separately, in `weaponsForEquipment`, off the style's own
 * ranged rule.
 */
export function liveEquipment(equipment: Equipment, style: CombatStyleId): Equipment {
  const definition = getCombatStyle(style);
  const next: Record<string, Equipment[EquipmentSlot]> = { ...equipment };

  const usesTwoHand = definition?.mainHand === 'two-hand';
  const usesOffHandWeapon = definition?.offHand === 'weapon';
  const usesShield = definition?.offHand === 'shield';

  /*
   * A STAT-STICK MAIN HAND IS NOT A CHOICE BETWEEN THE TWO, it is "whatever
   * is held, held".
   *
   * `mainHand: 'stat-stick'` says in as many words that melee weapons may be
   * equipped and never swing, and both the Ranged and Caster styles use it --
   * but this read "not two-hand" as "one-hand" and deleted the two-hander, so
   * a Hunter holding Dreadforge Retaliator as a stat stick lost its 12
   * agility and 30 attack power, and a caster holding a STAFF would lose the
   * lot. That is the same mistake the ranged-slot comment above records, in
   * the other direction: stripping a slot the style can actually fill.
   *
   * A character still cannot hold a one-hander and a two-hander at once, so
   * when both are equipped the two-hander yields -- the same loser the
   * swinging styles pick.
   */
  if (usesTwoHand) delete next.mainHand;
  else if (definition?.mainHand === 'one-hand' || next.mainHand) delete next.twoHand;

  /*
   * AND THE SAME THING IN THE OFF HAND, which is where it was still wrong.
   *
   * `offHand: 'stat-stick'` says exactly what the main hand's version says:
   * held, contributing stats, never swinging. Five styles use it -- ranged,
   * caster, moonkin, bear and cat -- and this deleted both off-hand slots for
   * every one of them, so an Elemental shaman holding Earth and Fire, a CASTER
   * shield with 26 spell power and 9 stamina, got nothing at all from it. The
   * swing side is already right: `weaponsForEquipment` refuses to build a
   * weapon for a stat-stick hand, so keeping the slot here cannot make one
   * swing.
   *
   * A SHIELD IS AN OFF-HAND ITEM, so the stat-stick rule reaches both slots. It
   * is also the one that yields if somehow both are filled, since nothing can
   * hold a shield and a weapon in the same hand and no preset tries.
   */
  const offHandIsStatStick = definition?.offHand === 'stat-stick';
  if (!usesOffHandWeapon && !offHandIsStatStick) delete next.offHand;
  if (!usesShield && !(offHandIsStatStick && next.offHand === undefined)) delete next.shield;

  return next as Equipment;
}

/**
 * Weapon profiles from the equipped weapons, for a style.
 *
 * The damage a swing rolls comes from the item's own range rather than from a
 * base value and a variance fraction: the engine rolls `baseDamage * roll`
 * within `damageVariance`, so the midpoint and the half-spread reproduce the
 * item's stated range exactly.
 *
 * The attack power coefficient is derived from the weapon's speed by Forever's
 * universal formula, exactly as the placeholder weapons were.
 */
export function weaponsForEquipment(
  equipment: Equipment,
  style: CombatStyleId,
  options: { readonly offHandDamageMultiplier?: number } = {},
): Partial<Record<WeaponSlot, WeaponProfile>> {
  const live = liveEquipment(equipment, style);
  const weapons: Partial<Record<WeaponSlot, WeaponProfile>> = {};

  // A bow contributes its stats whatever the style, but only SWINGS when the
  // style says the ranged slot is in use.
  const definition = getCombatStyle(style);
  const rangedSwings = definition?.rangedSlot === 'required';

  /*
   * A STAT STICK IS HELD AND NEVER SWUNG, which is the whole meaning of the
   * rule and has to be enforced HERE rather than by not equipping it.
   *
   * `createPlayer` merges these over the style's own weapons -- for a Cat that
   * is `{ mainHand: catPaw(held) }` -- so anything returned for a stat-stick hand
   * REPLACES the form's natural weapon. A Druid in Cat form was swinging an
   * Obsidian Edged Blade: base 234 every 3.6 seconds instead of a paw's 50
   * every 1.0, which read as a 62% damage increase and as a working feature.
   *
   * The stats are unaffected and still apply -- `statsForStyle` reads
   * `liveEquipment`, not this -- so a stat stick goes on doing exactly what
   * its name says.
   */
  /*
   * EXCEPT A CASTER'S AND A RANGED BUILD'S, WHICH CAN BE SWUNG NOW (round 65).
   * The owner's Start Auto-attack lets a caster weave melee swings between
   * spells and a Hunter weave melee between shots, so their held melee weapon
   * is a real weapon -- it simply does not swing until an action starts it.
   * A Druid FORM is still a stat stick: its paw is the weapon, as above.
   */
  const heldSwings = style === 'caster' || style === 'ranged';
  const handIsStatStick = {
    mainHand: definition?.mainHand === 'stat-stick' && !heldSwings,
    offHand: definition?.offHand === 'stat-stick' && !heldSwings,
  };

  // MGA: an item's "+N Weapon Damage" (Darkmantle Bracers) adds to every weapon, as Classic's flat physical damage does.
  const itemWeaponDamage = Object.values(live).reduce(
    (sum, equipped) => sum + (equipped ? (ITEMS_BY_ID.get(equipped.itemId)?.weaponDamage ?? 0) : 0),
    0,
  );

  for (const [slotName, equipped] of Object.entries(live)) {
    if (!equipped) continue;
    const slot = slotName as EquipmentSlot;
    if (slot === 'ranged' && !rangedSwings) continue;

    const weaponSlot = weaponSlotFor(slot);
    if (!weaponSlot) continue;
    if (weaponSlot !== 'ranged' && handIsStatStick[weaponSlot]) continue;

    const item = ITEMS_BY_ID.get(equipped.itemId);
    if (!item?.weapon) continue;

    const profile = toWeaponProfile(item, weaponSlot, options.offHandDamageMultiplier);
    // MGA: an enchant's weapon damage ("Scope (+7 Damage)") is base damage, as a sharpening stone's is.
    const enchantDamage =
      equipped.enchantId === undefined ? 0 : (ENCHANTS_BY_ID.get(equipped.enchantId)?.weaponDamage ?? 0);
    weapons[weaponSlot] = { ...profile, baseDamage: profile.baseDamage + enchantDamage + itemWeaponDamage };
  }

  return weapons;
}

/** Base weapon skill: five times level, which a level 60 has maxed at 300. */
export const BASE_WEAPON_SKILL = 300;

/**
 * The item data's `subclass` string, as the engine's weapon type.
 *
 * Wowhead's wording, lowercased. An unrecognised subclass becomes `unknown`
 * rather than throwing: a weapon whose type nothing keys off still swings
 * perfectly well, and failing to load a whole item over a naming change would
 * be worse than the talent that cares about it not applying.
 */
const WEAPON_TYPES: Readonly<Record<string, WeaponType>> = {
  sword: 'sword',
  axe: 'axe',
  mace: 'mace',
  polearm: 'polearm',
  staff: 'staff',
  dagger: 'dagger',
  'fist weapon': 'fist',
  bow: 'bow',
  gun: 'gun',
  crossbow: 'crossbow',
  thrown: 'thrown',
  wand: 'wand',
};

export function weaponTypeFor(subclass: string | undefined): WeaponType {
  return WEAPON_TYPES[(subclass ?? '').toLowerCase()] ?? 'unknown';
}

function toWeaponProfile(
  item: Item,
  slot: WeaponSlot,
  offHandDamageMultiplier?: number,
): WeaponProfile {
  const weapon = item.weapon;
  if (!weapon) throw new Error(`${item.name} is not a weapon`);

  const swingTimerMs = Math.round(weapon.speed * 1000);
  // A two-hander is the item that can go in the two-hand slot.
  const twoHanded = item.slots.includes('twoHand');
  const midpoint = (weapon.minDamage + weapon.maxDamage) / 2;
  // Half the spread, as a fraction of the midpoint. 100-187 around 143.5 is
  // +/-30.3%, which the engine rolls uniformly to reproduce the same range.
  const variance = midpoint > 0 ? (weapon.maxDamage - midpoint) / midpoint : 0;

  const weaponType = weaponTypeFor(weapon.subclass);

  return {
    name: item.name,
    weaponType,
    twoHanded,
    swingTimerMs,
    baseDamage: midpoint,
    damageVariance: variance,
    powerCoefficient: attackPowerCoefficientFor(swingTimerMs),
    /*
     * What a NORMALISED ability's attack power term uses instead. Computed
     * from the weapon's KIND rather than its speed, which is the whole point:
     * every one-handed sword normalises to 2.4 whatever it actually swings at.
     */
    normalizedPowerCoefficient: normalizedPowerCoefficientFor({ weaponType, twoHanded }),
    school: 'physical',
    skill: BASE_WEAPON_SKILL + weapon.bonusSkill,
    // The dual-wield penalty DEFAULTS rather than only applying when a caller
    // passes one. Leaving it off unless overridden silently gave an equipped
    // off-hand full damage, which the placeholder off-hand never did.
    ...(slot === 'offHand'
      ? { damageMultiplier: offHandDamageMultiplier ?? OFF_HAND_DAMAGE_MULTIPLIER }
      : {}),
    /*
     * Only melee weapons build rage. A bow never does.
     *
     * `weapon.speed` is the ITEM's base speed, which is exactly the S in
     * Forever's `rage = R x S` -- not `swingTimerMs`, which is the same number
     * until haste shortens it. Handing over the hasted timer would make haste
     * generate rage, which this formula specifically stopped doing.
     */
    ...(slot === 'ranged' ? {} : { generates: rageFromSwing(weapon.speed, twoHanded) }),
  };
}

/** Everything the equipped set does that the simulation does not model. */
export function unmodelledEffects(
  equipment: Equipment,
  style: CombatStyleId,
): readonly (UnmodelledEffect & { readonly itemName: string })[] {
  const live = liveEquipment(equipment, style);
  const out: (UnmodelledEffect & { itemName: string })[] = [];
  // Crusader on both hands is two enchants but one gap; listing it twice reads
  // as two different things being missing.
  const seen = new Set<string>();
  const push = (effect: UnmodelledEffect, itemName: string) => {
    const key = `${itemName}::${effect.text}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ...effect, itemName });
  };

  for (const equipped of Object.values(live)) {
    if (!equipped) continue;

    const item = ITEMS_BY_ID.get(equipped.itemId);
    if (item) {
      for (const effect of item.unmodelled) push(effect, item.name);
    }

    if (equipped.enchantId !== undefined) {
      const enchant = ENCHANTS_BY_ID.get(equipped.enchantId);
      if (enchant) {
        for (const effect of enchant.unmodelled) push(effect, enchant.name);
      }
    }
  }

  for (const worn of wornSets(equipment, style)) {
    for (const bonus of worn.bonuses) {
      for (const effect of bonus.unmodelled) push(effect, `${worn.set.name} (${bonus.pieces})`);
    }
  }

  return out;
}

/**
 * The weapon a shapeshifted Druid is HOLDING, for the paw formula.
 *
 * ----------------------------------------------------------------------------
 * A FORM'S PAW READS THE HELD WEAPON, which is new and is the ruleset owner's
 * formula:
 *
 *   Cat  = (BaseCatPaw  + weaponDPS x 1   + AP x 1   / 14) x rand
 *   Bear = (BaseBearPaw + weaponDPS x 2.5 + AP x 2.5 / 14) x rand
 *
 * So a stat stick is no longer only stats. It never SWINGS -- the paw does --
 * but its DPS feeds what the paw hits for, which is what `weaponsForEquipment`
 * above deliberately refuses to let it do as a weapon. Its SPEED does not: the
 * form's own cadence supplies every time term in the formula.
 * The two rules are not in conflict: the item is still not scheduled and still
 * triggers nothing. It is an input to the paw's damage, and this function is
 * the only place that reads it.
 *
 * ----------------------------------------------------------------------------
 */
export function heldWeaponForForm(
  equipment: Equipment,
  style: CombatStyleId,
): { readonly dps: number } | undefined {
  const live = liveEquipment(equipment, style);
  // A form holds one thing, in whichever hand slot survived resolution.
  const equipped = live.mainHand ?? live.twoHand ?? live.offHand;
  if (!equipped) return undefined;

  const item = ITEMS_BY_ID.get(equipped.itemId);
  if (!item?.weapon) return undefined;
  return { dps: item.weapon.dps };
}
