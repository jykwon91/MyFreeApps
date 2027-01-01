import type { Advice } from "@mygamingassistant/api-client/wow/types/advisor/advice";
import type { AdvisorState } from "@mygamingassistant/api-client/wow/types/advisor/advisorState";
import { useAnnouncement } from "@platform/mobile";
import { useState } from "react";
import { ADVISOR_ANNOUNCE_DELAY_MS, ADVISOR_MESSAGES } from "../constants/wowAdvisor";

interface Armed {
  /** The advice on screen when the change was made: the new advice is the one that is read out. */
  before: Advice | null;
  changes: number;
}

/**
 * Says how many things to do once a change (a setting, a file) has made the advice be worked out again and it has arrived; never when the screen
 * opens, and never the old advice. Returns what to call when something that changes the advice has been changed.
 */
export function useAdvisorAnnouncement(state: AdvisorState): () => void {
  const [armed, setArmed] = useState<Armed | null>(null);
  const advice = state.status === "ready" ? state.advice : null;
  const message = armed && advice && advice !== armed.before ? ADVISOR_MESSAGES.summary(advice.flags.length) : undefined;
  useAnnouncement(message, "polite", { delayMs: ADVISOR_ANNOUNCE_DELAY_MS, repeatKey: armed?.changes });
  return () => setArmed({ before: advice, changes: (armed?.changes ?? 0) + 1 });
}
