import type { PlaceKind } from "../../types/builds/placeKind";
import { PROVENANCE, type Provenance } from "../../types/provenance/provenance";

/** The order "Where to go" lists trips in, with each kind's chip and where its facts come from. */
export const PLACE_KINDS: readonly { id: PlaceKind; label: string; provenance: Provenance | null }[] = [
  { id: "dungeon", label: "Dungeon", provenance: PROVENANCE.noSource },
  { id: "quest", label: "Quests", provenance: PROVENANCE.noSource },
  { id: "vendor", label: "Vendor", provenance: PROVENANCE.noSource },
  { id: "crafted", label: "Crafted", provenance: PROVENANCE.client },
  { id: "drop", label: "World drop", provenance: PROVENANCE.noSource },
  { id: "container", label: "Container", provenance: PROVENANCE.noSource },
  { id: "raid", label: "Raid", provenance: PROVENANCE.noSource },
  { id: "closed", label: "Not open to you", provenance: PROVENANCE.noSource },
  { id: "unknown", label: "Source unknown", provenance: null },
];
