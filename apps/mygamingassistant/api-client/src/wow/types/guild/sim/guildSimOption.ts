import type { SimMetric } from "./simMetric";
import type { SimNotCounted } from "./simNotCounted";
import type { SimVerdict } from "./simVerdict";

/** One change for a member: an upgrade, a trade-off, or an enchant judged no upgrade. */
export interface GuildSimOption {
  kind: "item" | "enchant";
  /** The item id, or the enchanting recipe's spell id. */
  candidate_id: number;
  /** The item's name; an enchant's recipe name. */
  name: string;
  crafters: string[];
  needs: string | null;
  verdict: SimVerdict;
  metrics: SimMetric[];
  not_counted: SimNotCounted;
  /** In a resistance fight: the member's resistance to its school with this change. */
  resistance: number | null;
  computed_at: string;
}
