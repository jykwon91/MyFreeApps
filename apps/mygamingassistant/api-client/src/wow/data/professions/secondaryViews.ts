import type { SecondaryProfession } from "../../types/secondaryProfession";
import { COOKING_ROUTE, COOKING_STEPS } from "./cooking";
import { FISHING_ROUTE, FISHING_STEPS } from "./fishing";

/** What the Cooking and Fishing guides show: the how-to, the route, and the words over it. */
export const SECONDARY_VIEWS = {
  cooking: {
    steps: COOKING_STEPS,
    route: COOKING_ROUTE,
    columns: { name: "Recipe", materials: "Materials", source: "Recipe from" },
    routeIntro: "Cook each recipe until it turns green, then move to the next row.",
  },
  fishing: {
    steps: FISHING_STEPS,
    route: FISHING_ROUTE,
    columns: { name: "Step", materials: "Where", source: "Spot" },
    routeIntro: "Fish in the zones for your skill. If most casts say \"fish got away\", go back a row.",
  },
} as const satisfies Record<SecondaryProfession, unknown>;
