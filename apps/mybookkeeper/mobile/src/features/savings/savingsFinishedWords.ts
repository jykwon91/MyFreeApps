import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../../constants/savings";

/** What a screen reader says when a research run ends, or nothing when it failed: the failure notice says that itself. */
export function savingsFinishedWords(overview: Pick<SavingsOverview, "latest_run" | "ideas">): string | undefined {
  if (overview.latest_run?.status === "failed") return undefined;
  return MESSAGES.finished(overview.ideas.length);
}
