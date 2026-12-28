import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { useAnnouncement } from "@platform/mobile";
import { useState } from "react";
import { savingsFinishedWords } from "./savingsFinishedWords";

/** Has a screen reader say, politely and once, that a research run it saw going has ended. Opening the screen with no run going says nothing. */
export function useResearchFinishedAnnouncement(overview: SavingsOverview | undefined): void {
  const isRunning = overview?.run_in_progress === true;
  const [wasRunning, setWasRunning] = useState(isRunning);
  const [words, setWords] = useState<string | undefined>(undefined);
  if (isRunning !== wasRunning) {
    setWasRunning(isRunning);
    setWords(isRunning || !overview ? undefined : savingsFinishedWords(overview));
  }
  useAnnouncement(words, "polite");
}
