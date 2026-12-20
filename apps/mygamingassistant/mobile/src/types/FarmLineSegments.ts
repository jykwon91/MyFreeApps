import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";

/** A farm line cut at its item, so the item can stand on its own with its icon: the words before it, the item, the words after. */
export interface FarmLineSegments {
  before: readonly FarmPart[];
  item: Extract<FarmPart, { kind: "item" }> | null;
  after: readonly FarmPart[];
}
