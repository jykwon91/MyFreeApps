import type { ASK_CARD } from "../../data/ask/askCardKinds";
import type { AskGoldTipRow } from "./askGoldTipRow";
import type { AskSpotRow } from "./askSpotRow";

/** `gold_farming`: the top tips for the level, and the best farm spots on a small map. */
export interface AskGoldCard {
  kind: typeof ASK_CARD.gold;
  level: number;
  tips: AskGoldTipRow[];
  rows: AskSpotRow[];
  pageHref: string;
}
