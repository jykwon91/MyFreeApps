import { COOKING_ROUTE } from "./cooking";
import { FISHING_ROUTE } from "./fishing";
import { HERBALISM_ROUTE } from "./gathering/herbalism";
import { MINING_ROUTE } from "./gathering/mining";
import { SKINNING_ROUTE } from "./gathering/skinning";
import type { Profession, RouteStep } from "./professionTypes";

/** The hand-written routes of the guides that aren't crafting guides, by profession. */
export const GUIDE_ROUTES: Readonly<Record<Profession, readonly RouteStep[]>> = {
  cooking: COOKING_ROUTE,
  fishing: FISHING_ROUTE,
  herbalism: HERBALISM_ROUTE,
  mining: MINING_ROUTE,
  skinning: SKINNING_ROUTE,
};
