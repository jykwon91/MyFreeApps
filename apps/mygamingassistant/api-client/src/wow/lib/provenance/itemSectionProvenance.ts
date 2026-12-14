import { ITEM_SOURCE_SECTION, type ItemSourceSection } from "../../types/itemPages/itemSourceSection";
import { PROVENANCE, type Provenance } from "../../types/provenance/provenance";

/**
 * An item page's "How to get it" section: recipes come from the Forever game files. Quest rewards stay
 * Classic data (Blizzard's Game Data API has quest rewards, but we haven't checked these items against it).
 * Vendors, drops, containers and dungeon or raid loot have no Forever source.
 */
export function itemSectionProvenance(section: ItemSourceSection): Provenance {
  if (section === ITEM_SOURCE_SECTION.crafted) return PROVENANCE.client;
  return section === ITEM_SOURCE_SECTION.quest ? PROVENANCE.classic : PROVENANCE.noSource;
}
