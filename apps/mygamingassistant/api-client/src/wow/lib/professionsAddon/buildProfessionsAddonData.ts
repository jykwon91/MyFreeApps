import { loadCraftingData } from "../../crafting/loadCraftingData";
import { PROFESSION_GROUPS, type GuideProfession } from "../../data/professions/professionPicker";
import { isCraftingProfession, isGatheringProfession } from "../guideProfession";
import { buildCraftingProfession } from "./buildCraftingProfession";
import { buildGatheringProfession } from "./buildGatheringProfession";
import { buildSecondaryProfession } from "./buildSecondaryProfession";
import type { AddonProfession } from "../../types/professionsAddon/addonProfession";
import type { SecondaryProfession } from "../../types/secondaryProfession";

async function buildOne(key: GuideProfession): Promise<AddonProfession> {
  if (isCraftingProfession(key)) return buildCraftingProfession(key, await loadCraftingData(key));
  if (isGatheringProfession(key)) return buildGatheringProfession(key);
  return buildSecondaryProfession(key as SecondaryProfession);
}

/** Every profession the Professions page has a guide for, in the picker's order, built from the site's own data. */
export async function buildProfessionsAddonData(): Promise<AddonProfession[]> {
  const keys = PROFESSION_GROUPS.flatMap((group) => group.options.map((option) => option.id as GuideProfession));
  return Promise.all(keys.map(buildOne));
}
