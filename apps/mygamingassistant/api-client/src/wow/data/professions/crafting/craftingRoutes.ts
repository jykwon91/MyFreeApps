import { ALCHEMY_ROUTE } from "./alchemyRoute";
import { BLACKSMITHING_ROUTE } from "./blacksmithingRoute";
import { ENCHANTING_ROUTE } from "./enchantingRoute";
import { ENGINEERING_ROUTE } from "./engineeringRoute";
import { FIRST_AID_ROUTE } from "./firstAidRoute";
import { LEATHERWORKING_ROUTE } from "./leatherworkingRoute";
import { TAILORING_ROUTE } from "./tailoringRoute";
import type { CraftingProfession, CraftRouteEntry } from "../../../types/crafting";

export const CRAFTING_ROUTES: Readonly<Record<CraftingProfession, readonly CraftRouteEntry[]>> = {
  tailoring: TAILORING_ROUTE,
  enchanting: ENCHANTING_ROUTE,
  alchemy: ALCHEMY_ROUTE,
  blacksmithing: BLACKSMITHING_ROUTE,
  leatherworking: LEATHERWORKING_ROUTE,
  engineering: ENGINEERING_ROUTE,
  firstaid: FIRST_AID_ROUTE,
};
