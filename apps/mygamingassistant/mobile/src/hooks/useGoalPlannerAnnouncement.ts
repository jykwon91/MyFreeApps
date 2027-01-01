import { useEffect, useRef } from "react";
import { AccessibilityInfo } from "react-native";
import { GOAL_PLANNER_ANNOUNCE_DELAY_MS } from "../constants/wowGoalPlanner";
import type { GoalPlannerChange } from "./useGoalPlannerChanges";

/**
 * Reads out the latest edit with the route's new totals, once the plan has settled and the taps have stopped (one message, so
 * the edit isn't cut off by the totals). Nothing when the screen opens, and nothing (null) while the plan is still being worked out; an empty summary (no goals left) reads the edit alone.
 * While the plan is in an error state there is no summary, so an edit made then waits and is read once a retry gets a plan on screen. An edit is read once: totals that change later for another reason (the other faction's prices, a price refresh) don't read it again,
 * which `useAnnouncement` can't tell (it reads again whenever its message changes), so this speaks itself, politely and queued as it does.
 */
export function useGoalPlannerAnnouncement(change: GoalPlannerChange, summary: string | null): void {
  const spoken = useRef(0);
  useEffect(() => {
    if (!change.text || summary === null || spoken.current === change.count) return;
    const message = summary ? `${change.text}. ${summary}` : change.text;
    const waiting = setTimeout(() => {
      spoken.current = change.count;
      AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
    }, GOAL_PLANNER_ANNOUNCE_DELAY_MS);
    return () => clearTimeout(waiting);
  }, [change.count, change.text, summary]);
}
