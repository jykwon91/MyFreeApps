import type { PetAbility } from "../../types/hunterPets/petAbility";
import type { PetAbilityRank } from "../../types/hunterPets/petAbilityRank";
import type { TamableBeast } from "../../types/hunterPets/tamableBeast";

/** No beast is listed for a rank Classic doesn't have, so who teaches it isn't known (rather than "no beast does"). */
export function areTeachersUnknown(
  ability: Pick<PetAbility, "isNew">,
  rank: Pick<PetAbilityRank, "isNew">,
  teachers: readonly TamableBeast[],
): boolean {
  return teachers.length === 0 && (ability.isNew || rank.isNew);
}
