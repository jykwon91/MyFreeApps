import { parseBeastFilters } from "@mygamingassistant/api-client/wow/lib/hunterPets/beastFilterParams";
import { PETS_VIEW_PARAM, PETS_VIEWS } from "../constants/wowHunterPets";
import type { PetsView } from "../types/PetsView";

/** The list the address asks for. With no (or an unknown) `view`, a website link's search or family picks it. */
export function petsView(params: URLSearchParams): PetsView {
  const asked = PETS_VIEWS.find((view) => view === params.get(PETS_VIEW_PARAM));
  if (asked) return asked;
  const { query, family } = parseBeastFilters(params);
  if (query.trim()) return "beasts";
  return family ? "abilities" : "families";
}
