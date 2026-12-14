import type { PlaceKind } from "../../types/builds/placeKind";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";
import { NO_SOURCE_LOOT_TAG, NO_SOURCE_VENDOR_TAG } from "../provenance/noSourceTags";
import { CLASSIC_TAG } from "../provenance/provenanceTags";

/** The order "Where to go" lists trips in, with each kind's chip and where its facts come from. */
export const PLACE_KINDS: readonly { id: PlaceKind; label: string; tag: ProvenanceTag | null }[] = [
  { id: "dungeon", label: "Dungeon", tag: NO_SOURCE_LOOT_TAG },
  { id: "quest", label: "Quests", tag: CLASSIC_TAG },
  { id: "vendor", label: "Vendor", tag: NO_SOURCE_VENDOR_TAG },
  { id: "crafted", label: "Crafted", tag: { provenance: PROVENANCE.client } },
  { id: "drop", label: "World drop", tag: CLASSIC_TAG },
  { id: "container", label: "Container", tag: CLASSIC_TAG },
  { id: "raid", label: "Raid", tag: NO_SOURCE_LOOT_TAG },
  { id: "closed", label: "Not open to you", tag: CLASSIC_TAG },
  { id: "unknown", label: "Source unknown", tag: null },
];
