import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import type { MacrosView } from "../types/MacrosView";

/** The heading over the list that's showing. */
export function macrosViewHeading(view: MacrosView): string {
  if (view === "hover") return MACROS_COPY.hoverHeading;
  if (view === "tag") return MACROS_COPY.tagHeading;
  return MACROS_COPY.classListHeading;
}
