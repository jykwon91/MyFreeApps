/** What the character wears, by the gear list's slot groups, and what would beat it. Pure. */
import { GEAR_SLOT_GROUPS } from "../../data/gear/gearSlotGroups";
import { findClass } from "../../data/classes";
import { canEquip, groupUsable } from "../../gear/gearFilters";
import { withEquipStats } from "../../gear/withEquipStats";
import { offHandClosedTo, wieldsTwoHander } from "../character/handsHeld";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import { characterSkills, lacksProfession, lacksSkill } from "../professions/skillRequirement";
import { missesWeightedStats } from "../../scoring/missesWeightedStats";
import type { WornPiece } from "../../types/advisor/wornPiece";
import type { GearUpgrade } from "../../types/advisor/gearUpgrade";
import type { ClientItem } from "../../types/clientItem";

/** Gear slot group → the character sheet's slots it compares against. */
export const GROUP_SLOTS: Readonly<Record<string, readonly string[]>> = {
  head: ["HEAD"],
  neck: ["NECK"],
  shoulder: ["SHOULDER"],
  back: ["BACK"],
  chest: ["CHEST"],
  wrist: ["WRIST"],
  hands: ["HANDS"],
  waist: ["WAIST"],
  legs: ["LEGS"],
  feet: ["FEET"],
  finger: ["FINGER_1", "FINGER_2"],
  trinket: ["TRINKET_1", "TRINKET_2"],
  two_hand: ["MAIN_HAND"],
  main_hand: ["MAIN_HAND"],
  off_hand: ["OFF_HAND"],
  ranged: ["RANGED"],
};

type Scoring = Pick<AdvisorInput, "character" | "items" | "score" | "gear" | "weights">;

/** An item's score with its Equip spell's stats, as the gear lists count it. */
function scoreOf({ gear, score }: Scoring, item: ClientItem): number {
  return score(withEquipStats(item, gear.equipStats));
}

export function wornPiece(input: Scoring, slot: string): WornPiece {
  const worn = input.character.items.find((item) => item.slot === slot);
  if (!worn) return { slot, worn: null, item: null, score: 0 };
  const item = input.items.get(worn.item_id) ?? null;
  // A random-suffix piece's stats aren't in the item list, and a weapon's unlisted damage or spell power
  // would be scored as nothing: neither can be scored.
  const scorable = item && !item.randomSuffix && !missesWeightedStats(item, input.weights);
  return { slot, worn, item, score: scorable ? scoreOf(input, item) : null };
}

/** True when the character is known not to be able to equip the item with their professions as they are. */
export function lacksSkillFor({ character, gear }: Pick<AdvisorInput, "character" | "gear">, itemId: number): boolean {
  return lacksSkill(gear.facts.get(itemId)?.requires, characterSkills(character));
}

/** True when this group doesn't apply to the weapons in hand (two-hander vs main hand + off hand). */
export function weaponGroupSkipped(input: Scoring, groupId: string): boolean {
  const { items } = input.character;
  if (!items.some((i) => i.slot === "MAIN_HAND")) return false;
  const twoHanded = wieldsTwoHander(items);
  if (groupId === "two_hand") return !twoHanded;
  return twoHanded && (groupId === "main_hand" || groupId === "off_hand");
}

/** True when the item can't be weighed for this group with what's in hand now. */
export function groupSkipped(input: Scoring, groupId: string, item: ClientItem): boolean {
  return weaponGroupSkipped(input, groupId) || (groupId === "off_hand" && offHandClosedTo(input.character.items, item));
}

/** The group's worn pieces, weakest first (an empty slot before anything worn); a piece that can't be scored goes last. */
export function wornIn(input: Scoring, groupId: string): WornPiece[] {
  return (GROUP_SLOTS[groupId] ?? [])
    .map((slot) => wornPiece(input, slot))
    .sort((a, b) => (a.score ?? Infinity) - (b.score ?? Infinity) || Number(a.worn !== null) - Number(b.worn !== null));
}

/** Every item id on the pre-raid plan (picks and next-best). */
export function planItemIds({ plan }: Pick<AdvisorInput, "plan">): ReadonlySet<number> {
  return new Set(plan.slots.flatMap((s) => [s.pick, s.fallback].flatMap((c) => (c ? [c.ranked.item.id] : []))));
}

/**
 * The best slot an item would improve now, or null: the character must be able to wear it at this level,
 * and it must score higher than the weaker piece there. Being on the pre-raid plan doesn't change that.
 */
export function upgradeFrom(input: AdvisorInput, item: ClientItem, planIds: ReadonlySet<number>): (GearUpgrade & { over: WornPiece }) | null {
  const cls = findClass(input.settings.classId)?.id;
  const { level, items } = input.character;
  if (!cls || item.randomSuffix || item.requiredLevel > level || items.some((i) => i.item_id === item.id)) return null;
  if (lacksSkillFor(input, item.id)) return null;
  const preBis = planIds.has(item.id);
  let best: (GearUpgrade & { over: WornPiece }) | null = null;
  for (const group of GEAR_SLOT_GROUPS) {
    if (!groupUsable(group, cls) || groupSkipped(input, group.id, item) || !canEquip(item, group, cls, level)) continue;
    const over = wornIn(input, group.id)[0];
    if (!over || over.score === null) continue;
    const gain = Math.round((scoreOf(input, item) - over.score) * 10) / 10;
    if (gain <= 0) continue;
    if (!best || gain > best.gain) best = { item, slotLabel: group.label, gain, preBis, over };
  }
  return best;
}

/**
 * True when every slot the item could go in holds something scoring as high or higher. False when it can't
 * be told (nothing scored to compare with), and for items that aren't gear. Level isn't asked: a plan item
 * the character can't wear yet is judged against what's worn today.
 */
export function noBetterThanWorn(input: AdvisorInput, item: ClientItem): boolean {
  const cls = findClass(input.settings.classId)?.id;
  // An item with an unlisted number scores low, so it can't be told apart from a worse one.
  if (!cls || missesWeightedStats(item, input.weights)) return false;
  const level = Math.max(input.character.level, item.requiredLevel);
  const score = scoreOf(input, item);
  const fits = GEAR_SLOT_GROUPS.filter(
    (group) => groupUsable(group, cls) && !weaponGroupSkipped(input, group.id) && canEquip(item, group, cls, level),
  );
  const open = fits.filter((group) => !groupSkipped(input, group.id, item));
  // Its only place holds a shield: a weapon there is never the better choice.
  if (fits.length > 0 && open.length === 0) return true;
  const over = open.map((group) => wornIn(input, group.id)[0]);
  return over.length > 0 && over.every((piece) => piece?.worn && piece.score !== null && score <= piece.score);
}

/**
 * The plan items still worth getting something for: not known to be no better than what's worn, and not
 * needing a profession the character doesn't have.
 */
export function upgradePlanIds(input: AdvisorInput): ReadonlySet<number> {
  return new Set(
    [...planItemIds(input)].filter((id) => {
      const item = input.items.get(id);
      if (lacksProfession(input.gear.facts.get(id)?.requires, characterSkills(input.character))) return false;
      return !item || !noBetterThanWorn(input, item);
    }),
  );
}

/** The group an item the character can wear and isn't wearing would go in, or null. */
export function usableGroup(input: AdvisorInput, item: ClientItem): { label: string; over: WornPiece } | null {
  const cls = findClass(input.settings.classId)?.id;
  const { level, items } = input.character;
  if (!cls || item.requiredLevel > level || items.some((i) => i.item_id === item.id) || lacksSkillFor(input, item.id)) return null;
  for (const group of GEAR_SLOT_GROUPS) {
    if (!groupUsable(group, cls) || groupSkipped(input, group.id, item) || !canEquip(item, group, cls, level)) continue;
    const over = wornIn(input, group.id).find((piece) => piece.worn);
    if (over) return { label: group.label, over };
  }
  return null;
}

/** Set bonuses that are on now and would go if `over` were swapped for `incoming`. */
export function lostSetBonuses({ character }: Pick<AdvisorInput, "character">, over: WornPiece, incoming: number): string[] {
  const set = over.worn?.item_set;
  if (!set || set.pieces.includes(incoming)) return [];
  const wearing = character.items.filter((i) => set.pieces.includes(i.item_id)).length;
  return set.bonuses
    .filter((bonus) => bonus.active && bonus.needs > wearing - 1)
    .map((bonus) => `Swapping out ${over.worn?.name} turns off a ${set.name} bonus: ${bonus.text}`);
}
