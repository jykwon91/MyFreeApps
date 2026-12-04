import type { HunterFamily } from "./hunterFamily";
import type { PetAbility } from "./petAbility";
import type { TamableBeast } from "./tamableBeast";

/** The Hunter pets guide's decoded data. */
export interface HunterPetsData {
  families: readonly HunterFamily[];
  abilities: readonly PetAbility[];
  beasts: readonly TamableBeast[];
}
