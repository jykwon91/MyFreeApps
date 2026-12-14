/**
 * Finds gear upgrade opportunities: member A knows a recipe that creates an
 * item whose score is meaningfully higher than what member B wears in that slot.
 *
 * Scoring uses each beneficiary's real spec (resolved from their talent tree
 * points) when available, falling back to class leveling weights when talents
 * are missing or the dominant tree isn't recognised.  The scorer is built once
 * per (classId, specId) pair and cached across all beneficiaries.
 *
 * The gain is told in points of the beneficiary's best main stat ("+4 Intellect"):
 * a percentage blows up whenever the worn item has stats the spec doesn't use.
 *
 * Deduplication: for each (beneficiary_slug, blizzard_slot), only the best
 * upgrade is returned (biggest gain); on a tie, one the member can make
 * themselves wins, then the crafter's slug (alphabetical). A member's own
 * recipes count for their own gear. `rankGearOptions` keeps every option per
 * slot in that order, so a cost limit can fall back to the next best.
 *
 * A craft that binds when picked up can't change hands, so it's only an option
 * for the member who makes it. A craft that needs a profession to equip is only
 * offered to a member whose skill reaches it (or whose professions aren't known,
 * with what it needs). Nothing is offered over a worn item with an unlisted
 * number (weapon damage, spell power) that the member's weights count.
 */
import { blizzardSlotLabel } from "./blizzardSlotLabel";
import type { WowClassId } from "../../data/classes";
import { LEVELING_SPEC_ID, roleFor } from "../../data/classes";
import { UPGRADE_THRESHOLD_PCT } from "../../data/guild/guildHelpConfig";
import { GEAR_SLOT_GROUPS } from "../../data/gear/gearSlotGroups";
import { BLIZZARD_SLOT_FOR, PAIRED_BLIZZARD_SLOTS } from "../../data/itemCompare/blizzardSlots";
import type { ItemSlot } from "../../data/itemSlots";
import { canEquip, canWear } from "../../gear/gearFilters";
import { weightsScorer } from "../../gear/rankGear";
import { withEquipStats } from "../../gear/withEquipStats";
import { recipeSpell } from "../character/recipeSpell";
import { characterClassId } from "../character/characterClassId";
import { resolveHelpSpecId } from "./guildHelpSpec";
import { lacksSkill, unknownNeeds } from "../professions/skillRequirement";
import { missesWeightedStats } from "../../scoring/missesWeightedStats";
import { guildHelpWeights } from "./guildHelpWeights";
import { isLikeForLike } from "./isLikeForLike";
import { bestMainStat, mainStatPoint } from "./mainStatPoint";
import { slotOptionsFrom } from "./slotOptionsFrom";
import type { ClientItem } from "../../types/clientItem";
import type { ClientItemList } from "../../types/clientItemList";
import type { GearData } from "../../types/gearData";
import type { CraftRecipe, CraftingFile } from "../../types/crafting";
import type { GuildHelpEquippedItem } from "../../types/guild/guildHelpEquippedItem";
import type { GuildHelpMode } from "../../types/guild/guildHelpMode";
import type { GuildHelpMember } from "../../types/guild/guildHelpMember";
import type { MemberScorer } from "../../types/guild/memberScorer";
import type { GuildMatch, GuildMatchBeneficiary, GuildMatchCrafter } from "../../types/guild/guildMatch";
import type { GuildSlotOptions } from "../../types/guild/guildSlotOptions";
import type { UpgradeGain } from "../../types/guild/upgradeGain";

const PERCENT = 100;

// Gear slot group references used for slot-specific equip checks (dual-wield, 2H proficiency).
const TWO_HAND_GROUP = GEAR_SLOT_GROUPS.find((g) => g.id === "two_hand")!;
const MAIN_HAND_GROUP = GEAR_SLOT_GROUPS.find((g) => g.id === "main_hand")!;
const OFF_HAND_GROUP = GEAR_SLOT_GROUPS.find((g) => g.id === "off_hand")!;

/**
 * All Blizzard equipped-item slots a crafted ClientItem's slot could target.
 *
 * Weapon slots that BLIZZARD_SLOT_FOR doesn't cover:
 * - `two_hand` → MAIN_HAND only (can't go in an off hand)
 * - `one_hand`  → MAIN_HAND or OFF_HAND (dual-wield classes); per-slot check below
 */
function blizzardSlotsFor(slot: ItemSlot): readonly string[] {
  if (slot === "two_hand") return ["MAIN_HAND"];
  if (slot === "one_hand") return ["MAIN_HAND", "OFF_HAND"];
  const single = BLIZZARD_SLOT_FOR[slot];
  if (single) return [single];
  const paired = PAIRED_BLIZZARD_SLOTS[slot];
  return paired ?? [];
}

/**
 * Verifies a crafted item can actually go in this specific Blizzard slot for
 * the beneficiary.  `canWear()` already guarantees the item is wearable
 * *somewhere* — this adds the per-slot check for cases that require it:
 *
 * - `one_hand` in `OFF_HAND` requires dual-wield proficiency and level ≥ threshold.
 * - `two_hand` in `MAIN_HAND` re-checks 2H proficiency (canWear covers it, but
 *   we also want the right group for `canEquip` correctness).
 */
function canEquipInBlizzardSlot(
  item: ClientItem,
  blizzardSlot: string,
  classId: WowClassId,
  level: number,
): boolean {
  if (item.slot === "one_hand" && blizzardSlot === "OFF_HAND") {
    return canEquip(item, OFF_HAND_GROUP, classId, level);
  }
  if (item.slot === "two_hand" && blizzardSlot === "MAIN_HAND") {
    return canEquip(item, TWO_HAND_GROUP, classId, level);
  }
  if (item.slot === "main_hand" && blizzardSlot === "MAIN_HAND") {
    return canEquip(item, MAIN_HAND_GROUP, classId, level);
  }
  // Armor slots, rings, trinkets, ranged: canWear() above is sufficient.
  return true;
}

/** Build the crafter descriptor for a match. */
function crafterFor(member: GuildHelpMember, professionId: number): GuildMatchCrafter | null {
  const prof = member.professions.find((p) => p.profession_id === professionId);
  if (!prof) return null;
  return {
    slug: member.slug,
    name: member.name,
    surname: member.surname,
    class_name: member.class_name,
    profession_id: prof.profession_id,
    profession_name: prof.name,
    skill: prof.skill,
    max_skill: prof.max_skill,
  };
}

/** Build the beneficiary descriptor for a match. */
function beneficiaryFor(member: GuildHelpMember): GuildMatchBeneficiary {
  return { slug: member.slug, name: member.name, surname: member.surname, class_name: member.class_name, level: member.level };
}

/**
 * Orders two options for the same slot, best first: a bigger upgrade; on a tie, one the member can make
 * themselves; then the alphabetically first crafter, so the pick never depends on roster order.
 */
function compareOptions(a: GuildMatch, b: GuildMatch): number {
  const gain = (b.upgrade?.points ?? 0) - (a.upgrade?.points ?? 0);
  if (gain !== 0) return gain;
  const aSelf = a.crafter.slug === a.beneficiary.slug;
  const bSelf = b.crafter.slug === b.beneficiary.slug;
  if (aSelf !== bSelf) return aSelf ? -1 : 1;
  if (a.crafter.slug === b.crafter.slug) return 0;
  return a.crafter.slug < b.crafter.slug ? -1 : 1;
}

/** Biggest gain first, so the upgrades worth most lead the list; ties by member, then slot, never roster order. */
export function compareGearMatches(a: GuildMatch, b: GuildMatch): number {
  return (
    (b.upgrade?.points ?? 0) - (a.upgrade?.points ?? 0) ||
    a.beneficiary.slug.localeCompare(b.beneficiary.slug) ||
    a.slot.blizzard_slot.localeCompare(b.slot.blizzard_slot)
  );
}

/** Upgrade percent: how much better the crafted item is vs the worn one (> 0 means better). */
function upgradePct(craftedScore: number, wornScore: number): number {
  if (wornScore <= 0) return craftedScore > 0 ? PERCENT : 0;
  return Math.round(((craftedScore - wornScore) / wornScore) * PERCENT);
}

/**
 * Compute all gear upgrade matches from the members' stored sheets and each
 * crafting profession's file.
 *
 * Returns, per (beneficiary_slug, blizzard_slot), every crafted item that is an upgrade, best first; the
 * slots lead with the biggest gain. Items not in items.json are skipped.
 * `crafters` (default: every member) limits whose recipes count, so one
 * member's best offer per slot shows even when a guild mate's is better.
 * `mode` picks PvE or PvP weights (`guildHelpWeights`).
 */
export function rankGearOptions(
  members: readonly GuildHelpMember[],
  craftingFiles: ReadonlyMap<number, Pick<CraftingFile, "recipes">>,
  itemList: ClientItemList,
  gear: Pick<GearData, "equipStats" | "facts">,
  crafters: readonly GuildHelpMember[] = members,
  mode: GuildHelpMode = "pve",
): GuildSlotOptions[] {
  const { byId, clientBuild } = itemList;

  // Build a spell → { recipe, professionId } map for all gear-creating recipes.
  const gearBySpell = new Map<number, { recipe: CraftRecipe; professionId: number }>();
  for (const [professionId, file] of craftingFiles) {
    for (const recipe of file.recipes) {
      if (recipe.creates && !recipe.enchant && recipe.creates.id) {
        gearBySpell.set(recipe.spell, { recipe, professionId });
      }
    }
  }
  if (gearBySpell.size === 0) return [];

  // Per-beneficiary scorer, keyed by "{classId}|{specId}" to handle guild mates
  // of the same class who specced differently. Uses the beneficiary's real spec
  // when it can be resolved from their talent trees, else leveling weights (guildHelpWeights).
  const scorerCache = new Map<string, MemberScorer>();
  function scorerFor(member: GuildHelpMember): MemberScorer | null {
    const classId = member.class_name ? characterClassId(member.class_name) : null;
    if (!classId) return null;
    const specId = resolveHelpSpecId(member.talents) ?? LEVELING_SPEC_ID;
    const cacheKey = `${classId}|${specId}`;
    const cached = scorerCache.get(cacheKey);
    if (cached) return cached;
    const weights = guildHelpWeights(member, mode);
    const stat = weights ? bestMainStat(weights) : null;
    if (!weights || !stat) return null;
    const fn = weightsScorer(weights, roleFor(classId, specId));
    const scorer: MemberScorer = {
      score: (item) => fn(withEquipStats(item, gear.equipStats), clientBuild),
      point: mainStatPoint(weights),
      stat,
      misses: (item) => missesWeightedStats(item, weights),
    };
    scorerCache.set(cacheKey, scorer);
    return scorer;
  }

  // Key: "beneficiary_slug|blizzard_slot" → every upgrade option found for it.
  const options = new Map<string, GuildMatch[]>();

  for (const crafter of crafters) {
    // Build a lookup of which professions this crafter has.
    const crafterProfIds = new Set(crafter.professions.map((p) => p.profession_id));

    // Map this crafter's ability ids to gear recipes.
    const knownGear: { recipe: CraftRecipe; professionId: number }[] = [];
    for (const abilityId of crafter.recipe_ability_ids) {
      const spell = recipeSpell(abilityId);
      if (spell === null) continue;
      const entry = gearBySpell.get(spell);
      if (!entry) continue;
      if (!crafterProfIds.has(entry.professionId)) continue;
      knownGear.push(entry);
    }
    if (knownGear.length === 0) continue;

    for (const beneficiary of members) {
      const scorer = scorerFor(beneficiary);
      const beneficiaryClassId = beneficiary.class_name ? characterClassId(beneficiary.class_name) : null;
      if (!scorer || !beneficiaryClassId) continue; // unknown class — skip scoring

      // Index the beneficiary's equipped items by Blizzard slot for fast lookup.
      const equippedBySlot = new Map<string, GuildHelpEquippedItem>();
      for (const item of beneficiary.equipped) {
        equippedBySlot.set(item.slot, item);
      }

      for (const { recipe, professionId } of knownGear) {
        if (recipe.creates!.bop && beneficiary.slug !== crafter.slug) continue;
        const createsId = recipe.creates!.id;
        const craftedClientItem = byId.get(createsId);
        if (!craftedClientItem) continue; // not in items.json — skip
        if (craftedClientItem.randomSuffix) continue; // random stats — skip

        // Class restriction and armor/weapon proficiency at the beneficiary's level.
        if (!canWear(craftedClientItem, beneficiaryClassId, beneficiary.level)) continue;
        if (craftedClientItem.requiredLevel > beneficiary.level) continue;
        const requires = gear.facts.get(createsId)?.requires;
        const skills = beneficiary.professions_known
          ? beneficiary.professions.map((p) => ({ id: p.profession_id, skill: p.skill }))
          : null;
        if (lacksSkill(requires, skills)) continue;

        const candidateScore = scorer.score(craftedClientItem);
        if (candidateScore <= 0) continue; // useless for this class

        const blizzardSlots = blizzardSlotsFor(craftedClientItem.slot);
        for (const blizzardSlot of blizzardSlots) {
          // Per-slot check: one_hand in OFF_HAND requires dual-wield; two_hand re-checks 2H proficiency.
          if (!canEquipInBlizzardSlot(craftedClientItem, blizzardSlot, beneficiaryClassId, beneficiary.level)) continue;

          const worn = equippedBySlot.get(blizzardSlot);
          if (!worn) continue; // not wearing anything in this slot — skip

          const wornClientItem = byId.get(worn.item_id);
          // A worn item we can't score (not in items.json, random stats, or a counted number unlisted) would read
          // as a bogus upgrade.
          if (!wornClientItem || wornClientItem.randomSuffix || scorer.misses(wornClientItem)) continue;
          if (!isLikeForLike(wornClientItem, craftedClientItem)) continue; // shield <-> weapon, 1H <-> 2H change the loadout
          const wornScore = scorer.score(wornClientItem);

          if (upgradePct(candidateScore, wornScore) < UPGRADE_THRESHOLD_PCT) continue; // not meaningfully better
          const upgrade: UpgradeGain = { points: Math.round((candidateScore - wornScore) / scorer.point), stat: scorer.stat };
          if (upgrade.points < 1) continue; // under one main stat point: nothing to show

          const key = `${beneficiary.slug}|${blizzardSlot}`;
          const matchCrafter = crafterFor(crafter, professionId);
          if (!matchCrafter) continue;

          const slotOptions = options.get(key) ?? [];
          options.set(key, slotOptions);
          slotOptions.push({
            type: "gear",
            crafter: matchCrafter,
            beneficiary: beneficiaryFor(beneficiary),
            slot: { blizzard_slot: blizzardSlot, slot_label: blizzardSlotLabel(blizzardSlot) },
            worn: { item_id: worn.item_id, name: worn.name, item_level: worn.item_level },
            proposed: {
              spell: recipe.spell,
              name: recipe.creates!.name,
              item_id: createsId,
              item_level: craftedClientItem.itemLevel,
              reagents: recipe.reagents,
              effect: null,
              needs: unknownNeeds(requires, skills),
            },
            upgrade,
            score: upgrade.points,
          });
        }
      }
    }
  }

  const slots: GuildSlotOptions[] = [];
  for (const slotOptions of options.values()) {
    // Array.sort is stable: options that tie completely keep the order they were found in.
    slots.push(slotOptionsFrom(slotOptions.sort(compareOptions)));
  }
  return slots.sort((a, b) => compareGearMatches(a.options[0], b.options[0]));
}

/** The best upgrade for each (beneficiary, slot), biggest gain first. */
export function computeGearMatches(...args: Parameters<typeof rankGearOptions>): GuildMatch[] {
  return rankGearOptions(...args).map((slot) => slot.options[0]);
}
