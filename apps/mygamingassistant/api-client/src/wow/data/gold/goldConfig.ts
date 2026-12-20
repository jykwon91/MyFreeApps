import { FARM_SORT, type FarmSort } from "../../gold/goldFarms";

/** Where the "Things not to do" ticks are kept. Stored: never rename. */
export const GOLD_CHECKLIST_STORAGE_KEY = "mga.wowForever.gold.checklist.v1";

export const GOLD_SORT_OPTIONS: readonly { id: FarmSort; label: string }[] = [
  { id: FARM_SORT.gold, label: "Most gold" },
  { id: FARM_SORT.cloth, label: "Most cloth" },
];
