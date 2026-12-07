import { ITEM_CHANGE_LABELS } from "./itemBrowserConfig";
import type { NoteSegment } from "../../types/shared/noteSegment";
import { PROVENANCE } from "../../types/provenance/provenance";

/** The words the item browser says that the website and the phone share. */
export const ITEM_BROWSER_COPY = {
  title: "Items",
  noteTitle: "Where this list comes from",
  fuzzyNote: " · no exact match, showing close spellings",
  qualityLegend: "Quality",
  groupLegend: "Item class",
  slotLegend: "Slot",
  typeLegend: "Armor or weapon type",
  changeLegend: "Forever",
  requiredLevelLegend: "Required level",
  itemLevelLegend: "Item level",
  rangeFrom: "From",
  rangeTo: "To",
  rangeFromLabel: (legend: string) => `${legend} from`,
  rangeToLabel: (legend: string) => `${legend} to`,
  sortLabel: "Sort by",
  openItemHint: "Open an item to see its full tooltip and how to get it.",
} as const;

/** The note's first two paragraphs: where the list comes from, and what the two marks mean. */
export function itemBrowserNoteParagraphs(clientBuild: string | null): NoteSegment[][] {
  return [
    [
      "These are the uncommon and better items with stats that the Forever game files have shown so far ",
      { provenance: PROVENANCE.client },
      `${clientBuild ? ` (build ${clientBuild})` : ""}. Most Forever items reach the game only from its servers, so more appear each time the game data is refreshed. An item missing here hasn't been seen yet; it hasn't necessarily been removed.`,
    ],
    [
      `“${ITEM_CHANGE_LABELS.new}” means the item isn't in the Classic Era game files. “${ITEM_CHANGE_LABELS.changed}” compares the name, quality, item level, required level, armor, weapon damage and speed, and main stats with Classic Era. Equip effects aren't compared, so an item with no mark may still have changed.`,
    ],
  ];
}
