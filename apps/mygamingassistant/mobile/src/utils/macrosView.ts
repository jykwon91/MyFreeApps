import { DEFAULT_MACROS_VIEW, MACROS_VIEW_PARAM, MACROS_VIEWS } from "../constants/wowMacros";
import type { MacrosView } from "../types/MacrosView";

/** The list the address asks for; the macros by class when it names none, or one the app doesn't have. */
export function macrosView(params: URLSearchParams): MacrosView {
  return MACROS_VIEWS.find((view) => view === params.get(MACROS_VIEW_PARAM)) ?? DEFAULT_MACROS_VIEW;
}
