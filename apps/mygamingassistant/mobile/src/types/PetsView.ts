import type { PETS_VIEWS } from "../constants/wowHunterPets";

/** Which of the Hunter pets lists is showing. */
export type PetsView = (typeof PETS_VIEWS)[number];
