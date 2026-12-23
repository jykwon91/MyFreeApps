import type { ClientItem } from "../../types/clientItem";

/** The fire resistance an item gives: its own and what "all resistances" adds. */
export const fireResistance = (item: ClientItem): number => (item.stats.fire_resistance ?? 0) + (item.stats.all_resistance ?? 0);
