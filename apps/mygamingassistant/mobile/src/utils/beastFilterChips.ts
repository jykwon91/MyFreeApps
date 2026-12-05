import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { BEAST_SORT, BEAST_SORT_LABEL, DEFAULT_BEAST_SORT } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import type { BeastSort } from "@mygamingassistant/api-client/wow/types/hunterPets/beastSort";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import { BEAST_FILTER_KIND, EVERY_FAMILY_VALUE } from "../constants/wowHunterPets";
import type { BeastFilterChip } from "../types/BeastFilterChip";

export function beastFamilyOptions(families: readonly HunterFamily[]): ChipOption[] {
  return [{ value: EVERY_FAMILY_VALUE, label: HUNTER_PETS_COPY.everyFamily }, ...families.map((family) => ({ value: family.slug, label: family.name }))];
}

export const BEAST_SORT_OPTIONS: readonly ChipOption[] = Object.values(BEAST_SORT).map((sort) => ({ value: sort, label: BEAST_SORT_LABEL[sort] }));

/** The sheet's filters that aren't at their usual setting. */
export function beastFilterChips(family: HunterFamily | null, sort: BeastSort): BeastFilterChip[] {
  const chips: BeastFilterChip[] = [];
  if (family) chips.push({ kind: BEAST_FILTER_KIND.family, value: family.slug, label: family.name });
  if (sort !== DEFAULT_BEAST_SORT) chips.push({ kind: BEAST_FILTER_KIND.sort, value: sort, label: BEAST_SORT_LABEL[sort] });
  return chips;
}

/** What turns a chip's filter off. */
export function withoutBeastFilter(kind: BeastFilterChip["kind"]): Partial<BeastFilters> {
  return kind === BEAST_FILTER_KIND.family ? { family: null } : { sort: DEFAULT_BEAST_SORT };
}
