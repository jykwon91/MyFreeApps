import { RECIPE_QUERY_MAX_LENGTH } from "../../data/guild/recipeSearchConfig";
import { RESIST_SCHOOLS } from "../../data/guild/guildResistConfig";
import type { ResistRoute } from "../../types/guild/sim/resistRoute";
import type { SimResistSchool } from "../../types/guild/sim/simResistSchool";

/** URL params for the Help tab's Resistance fights view: `?help_view=resist&help_school=nature`. */
export const HELP_VIEW_PARAM = "help_view";
export const HELP_SCHOOL_PARAM = "help_school";
export const HELP_VIEW_RESIST = "resist";

function isSchool(value: string): value is SimResistSchool {
  return RESIST_SCHOOLS.some((school) => school === value);
}

/** The view and school a link names. Anything but `resist` is the usual cards; a school (any case) with no fight falls back to the first and is reported, as typed and cut to 60 characters. Pure. */
export function resistRouteFromParams(params: URLSearchParams): ResistRoute {
  const isResist = params.get(HELP_VIEW_PARAM) === HELP_VIEW_RESIST;
  const named = params.get(HELP_SCHOOL_PARAM);
  if (!isResist || named === null || named === "") return { isResist, school: RESIST_SCHOOLS[0], unknownSchool: null };
  const school = named.toLowerCase();
  // What a link names is echoed back in a note, so a long one is cut (the crafting search's limit).
  return isSchool(school) ? { isResist, school, unknownSchool: null } : { isResist, school: RESIST_SCHOOLS[0], unknownSchool: named.slice(0, RECIPE_QUERY_MAX_LENGTH) };
}

/** `base` with the view written in, everything else kept: the Resistance view always names its school, the usual cards name neither. Pure. */
export function withResistRoute(base: URLSearchParams, route: Pick<ResistRoute, "isResist" | "school">): URLSearchParams {
  const next = new URLSearchParams(base);
  if (route.isResist) {
    next.set(HELP_VIEW_PARAM, HELP_VIEW_RESIST);
    next.set(HELP_SCHOOL_PARAM, route.school);
  } else {
    next.delete(HELP_VIEW_PARAM);
    next.delete(HELP_SCHOOL_PARAM);
  }
  return next;
}
