import type { PlaceKind } from "@/games/wow-forever/types/builds/placeKind";
import { PROVENANCE, type Provenance } from "@/games/wow-forever/types/provenance/provenance";

/** The order "Where to go" lists trips in, with each kind's chip and where its facts come from. */
export const PLACE_KINDS: readonly { id: PlaceKind; label: string; provenance: Provenance | null }[] = [
  { id: "dungeon", label: "Dungeon", provenance: PROVENANCE.classic },
  { id: "quest", label: "Quests", provenance: PROVENANCE.classic },
  { id: "vendor", label: "Vendor", provenance: PROVENANCE.classic },
  { id: "crafted", label: "Crafted", provenance: PROVENANCE.client },
  { id: "drop", label: "World drop", provenance: PROVENANCE.classic },
  { id: "container", label: "Container", provenance: PROVENANCE.classic },
  { id: "raid", label: "Raid", provenance: PROVENANCE.classic },
  { id: "closed", label: "Not open to you", provenance: PROVENANCE.classic },
  { id: "unknown", label: "Source unknown", provenance: null },
];
