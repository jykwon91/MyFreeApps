import type { WowSymbolName } from "../../types/wowSymbolName";
import type { Provenance } from "../../types/provenance/provenance";

/** Badges differ by icon and word, never by colour (WoW's greens/blues/purples already mean item quality). */
export const PROVENANCE_ICON: Readonly<Record<Provenance, WowSymbolName>> = {
  seen: "Eye",
  published: "Megaphone",
  client: "Database",
  classic: "History",
  noSource: "Ban",
  advice: "Lightbulb",
  unconfirmed: "CircleQuestionMark",
};
