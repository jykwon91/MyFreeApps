import { errorName } from "@platform/mobile";
import { useEffect } from "react";
import { session } from "../lib/session";
import { clearNudgeForSignOut } from "../services/nudge/nudgeService";
import { watchAccountForReminder } from "../utils/watchAccountForReminder";

/** Takes the geofence and the notification down whenever the signed-in account goes, however it goes. Mount once, at the root. */
export function useClearReminderWhenAccountLeft(): void {
  useEffect(
    () =>
      watchAccountForReminder(session, () => {
        clearNudgeForSignOut().catch((error: unknown) => console.warn("Couldn't clear the reminder", errorName(error)));
      }),
    [],
  );
}
