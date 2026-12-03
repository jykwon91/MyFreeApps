import { isStatKey } from "@/games/wow-forever/data/statKeys";
import type { SearchStat } from "@/games/wow-forever/lib/builds/statSearchWeights";

const DEFAULT_STAT: SearchStat = "stamina";

/** A `?stat=` value, or Stamina. */
export function parseSearchStat(raw: string | null): SearchStat {
  if (raw === "armor") return raw;
  return raw !== null && isStatKey(raw) ? raw : DEFAULT_STAT;
}
