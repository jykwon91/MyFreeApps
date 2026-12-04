import type { HunterFamily } from "../../types/hunterPets/hunterFamily";
import type { PetAbility } from "../../types/hunterPets/petAbility";

/** The abilities this family learns that not every family does: what sets it apart. */
export function familyOwnAbilities(
  familyId: number,
  abilities: readonly PetAbility[],
  families: readonly HunterFamily[],
): PetAbility[] {
  return abilities.filter(
    (ability) => ability.familyIds.includes(familyId) && !families.every((f) => ability.familyIds.includes(f.id)),
  );
}
