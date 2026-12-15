import type { CraftReagent } from "../crafting";
import type { EnchantApplier } from "./enchantApplier";
import type { GuildMatchSim } from "./sim/guildMatchSim";
import type { UpgradeGain } from "./upgradeGain";

/** Enchant-missing or gear-upgrade match between a crafter and a beneficiary. */
export type GuildMatchType = "enchant" | "gear";

/** The guild member who can make the item or enchant. */
export interface GuildMatchCrafter {
  slug: string;
  name: string;
  surname: string;
  class_name: string | null;
  profession_id: number;
  profession_name: string;
  skill: number;
  max_skill: number;
}

/** The guild member who would benefit. */
export interface GuildMatchBeneficiary {
  slug: string;
  name: string;
  surname: string;
  class_name: string | null;
  level: number;
}

/** The item slot this match covers (Blizzard's slot name + friendly label). */
export interface GuildMatchSlot {
  blizzard_slot: string;
  slot_label: string;
}

/** What the beneficiary currently wears in this slot. */
export interface GuildMatchWorn {
  item_id: number;
  name: string;
  item_level: number;
}

/** The crafted item or enchant being proposed. */
export interface GuildMatchProposed {
  /** The crafting-file spell id; for a quest or vendor enchant, the spell its item casts. */
  spell: number;
  name: string;
  /** Null for an Enchanting enchant (it produces no item). */
  item_id: number | null;
  /** Null for enchants or when the item level is unknown. */
  item_level: number | null;
  reagents: CraftReagent[];
  /** What an enchant does, from the Forever client ("... 6 additional points of damage."); null for gear or when unknown. */
  effect: string | null;
  /** "Needs Engineering 225" when the item needs a profession and we don't know the beneficiary's; else null. */
  needs: string | null;
}

/**
 * One help opportunity: member A can make something that member B needs.
 *
 * A slot keeps one match per recipe, from the best crafter of it, so the list
 * stays readable even in a large guild.
 */
export interface GuildMatch {
  type: GuildMatchType;
  /** Null for a quest or vendor enchant, and for a kit nobody in the guild makes. */
  crafter: GuildMatchCrafter | null;
  /** The kit or quest / vendor item proposed; null for a recipe craft. */
  applier: EnchantApplier | null;
  beneficiary: GuildMatchBeneficiary;
  slot: GuildMatchSlot;
  /** Null when the slot is empty (only a simulated match offers something for one). */
  worn: GuildMatchWorn | null;
  proposed: GuildMatchProposed;
  /**
   * How much better the proposed item or enchant is vs what the beneficiary wears, in points of their best
   * main stat (an enchant's may be under one: small). Null for simulated matches and when no main stat counts.
   */
  upgrade: UpgradeGain | null;
  /**
   * What a slot's options are ranked by: a gear upgrade's points, or an enchant's worth to the wearer on
   * their stat weights, or a simulated match's gains added up. Only comparable between options for the same
   * beneficiary and slot, ranked the same way.
   */
  score: number;
  /** Null for a quick pick (scored on stat weights). */
  sim: GuildMatchSim | null;
}
