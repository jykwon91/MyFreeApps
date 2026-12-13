import type { ConsumableTier } from "./consumableTier";

/** `[item id, tier, why]`. */
export type ConsumableRow = readonly [number, ConsumableTier, string];
