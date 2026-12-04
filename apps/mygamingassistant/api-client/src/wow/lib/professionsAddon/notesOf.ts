import type { ForeverChange } from "../../data/professions/professionTypes";
import type { AddonNote } from "../../types/professionsAddon/addonNote";

/** The site's "what's different in Forever" lines; `confirmed` keeps Classic facts labelled as such. */
export function notesOf(changes: readonly ForeverChange[]): AddonNote[] {
  return changes.map((change) => ({ text: change.text, confirmed: change.confidence === "confirmed" }));
}
