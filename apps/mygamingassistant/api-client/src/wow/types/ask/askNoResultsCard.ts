import type { ASK_CARD } from "../../data/ask/askCardKinds";
import type { AskToolName } from "./askToolName";

/** A tool found nothing for what was asked. */
export interface AskNoResultsCard {
  kind: typeof ASK_CARD.noResults;
  tool: AskToolName;
  query: string;
}
