import { BUILDS_COPY } from "../../data/builds/buildsCopy";
import { STAT_KEYS, STAT_LABELS } from "../../data/statKeys";
import type { SearchStat } from "./statSearchWeights";

/** The stats "By stat" can rank: armor first, then every item stat. */
export const SEARCH_STAT_OPTIONS: readonly { value: SearchStat; label: string }[] = [
  { value: "armor", label: BUILDS_COPY.armorOption },
  ...STAT_KEYS.map((key) => ({ value: key, label: STAT_LABELS[key] })),
];
