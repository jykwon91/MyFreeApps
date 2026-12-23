import { PRE_BIS_CHOICES_PER_SLOT } from "../../data/preBis/preBisConfig";
import { rankPreRaid } from "../../gear/rankGear";
import { loadPreBisSlots } from "../preBis/loadPreBisSlots";
import { fireResistance } from "./fireResistance";
import type { ClientItem } from "../../types/clientItem";
import type { GearData } from "../../types/gearData";
import type { GearSettings } from "../../types/gearSettings";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";

/** The plan per item list and class, spec and faction (all that change it): reopening the stage doesn't rank every item again. A failed load is forgotten so a retry runs it again. */
const plans = new WeakMap<readonly ClientItem[], Map<string, Promise<PreBisPlan>>>();

async function resistGear(items: readonly ClientItem[], gear: GearData, settings: GearSettings): Promise<PreBisPlan> {
  const ranking = rankPreRaid(items, gear, { ...settings, includePvp: false }, fireResistance, PRE_BIS_CHOICES_PER_SLOT);
  const { slots, clashes, chains, patterns, instances, world } = await loadPreBisSlots(ranking, settings);
  return { slots, clashes, chains, patterns, instances, world, enchants: [], oils: [] };
}

/**
 * Per slot, the pre-raid item with the most fire resistance the class can wear and get. Shaped as a
 * plan (without enchants) so the Pre-raid BiS page's "how to get it" lines can show it.
 */
export function loadResistGear(items: readonly ClientItem[], gear: GearData, settings: GearSettings): Promise<PreBisPlan> {
  const forItems = plans.get(items) ?? new Map<string, Promise<PreBisPlan>>();
  plans.set(items, forItems);
  const key = `${settings.classId}/${settings.specId}/${settings.faction}`;
  const cached = forItems.get(key);
  if (cached) return cached;
  const made = resistGear(items, gear, settings);
  forItems.set(key, made);
  made.catch(() => forItems.delete(key));
  return made;
}
