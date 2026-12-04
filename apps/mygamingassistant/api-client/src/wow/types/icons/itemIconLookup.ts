import type { WowIcon } from "./wowIcon";

/** An item's icon, or null when there is none. */
export type ItemIconLookup = (itemId: number) => WowIcon | null;
