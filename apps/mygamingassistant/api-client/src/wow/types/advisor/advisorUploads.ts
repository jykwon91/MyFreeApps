import type { AdvisorBags } from "./advisorBags";
import type { AdvisorCraftingLog } from "./advisorCraftingLog";

export interface AdvisorUploads {
  /** By the character's full name, lower-cased. */
  bags: Record<string, AdvisorBags>;
  log: AdvisorCraftingLog | null;
}
