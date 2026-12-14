import type { ItemSourceSection } from "../../types/itemPages/itemSourceSection";
import { PROVENANCE, type Provenance } from "../../types/provenance/provenance";

const SECTION_PROVENANCE: Readonly<Record<ItemSourceSection, Provenance>> = {
  crafted: PROVENANCE.client,
  vendor: PROVENANCE.noSource,
  dungeon: PROVENANCE.noSource,
  raid: PROVENANCE.noSource,
  quest: PROVENANCE.classic,
  drop: PROVENANCE.classic,
  container: PROVENANCE.classic,
};

/**
 * An item page's "How to get it" section: recipes come from the Forever game files. Vendors and dungeon or raid
 * boss loot have no Forever table (`foreverTableCheck.json`). Quests, world drops and containers stay Classic data:
 * a Forever source may exist and nobody has checked.
 */
export function itemSectionProvenance(section: ItemSourceSection): Provenance {
  return SECTION_PROVENANCE[section];
}
