import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import type { PetsView } from "../types/PetsView";

/** The heading over the list that's showing; `familyName` is the family it's narrowed to. */
export function petsViewHeading(view: PetsView, familyName: string | null): string {
  if (view === "families") return HUNTER_PETS_COPY.familiesTitle;
  if (view === "beasts") return HUNTER_PETS_COPY.beastsTitle;
  return familyName ? HUNTER_PETS_COPY.familyAbilitiesTitle(familyName) : HUNTER_PETS_COPY.abilitiesTitle;
}
