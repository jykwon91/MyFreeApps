import { NO_SOURCE_LOOT_TAG, NO_SOURCE_VENDOR_TAG } from "../../data/provenance/noSourceTags";
import { CLASSIC_TAG } from "../../data/provenance/provenanceTags";
import type { ItemSourceSection } from "../../types/itemPages/itemSourceSection";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

const SECTION_TAG: Readonly<Record<ItemSourceSection, ProvenanceTag>> = {
  crafted: { provenance: PROVENANCE.client },
  vendor: NO_SOURCE_VENDOR_TAG,
  dungeon: NO_SOURCE_LOOT_TAG,
  raid: NO_SOURCE_LOOT_TAG,
  quest: CLASSIC_TAG,
  drop: CLASSIC_TAG,
  container: CLASSIC_TAG,
};

/**
 * An item page's "How to get it" section tag: recipes come from the Forever game files. Vendors and dungeon or raid
 * boss loot have no Forever table (`foreverTableCheck.json`). Quests, world drops and containers stay Classic data:
 * a Forever source may exist and nobody has checked.
 */
export function itemSectionProvenance(section: ItemSourceSection): ProvenanceTag {
  return SECTION_TAG[section];
}
