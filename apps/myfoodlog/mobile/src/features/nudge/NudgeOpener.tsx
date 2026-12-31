import { errorName } from "@platform/mobile";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { reconcileNudge } from "../../services/nudge/nudgeService";
import { showNudgesInForeground, visitClientIdOf } from "../../services/nudge/nudgeNotifications";

showNudgesInForeground();

/**
 * Renders nothing. On opening the app it takes down a reminder that is past its time or turned off, and it opens the
 * finish-this-visit screen for a reminder the owner tapped (including the one that launched the app), once each.
 */
export default function NudgeOpener() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const opened = useRef<string | null>(null);

  useEffect(() => {
    reconcileNudge(new Date()).catch((error: unknown) => console.warn("Couldn't tidy reminders", errorName(error)));
  }, []);

  useEffect(() => {
    const visitClientId = visitClientIdOf(response);
    if (visitClientId === null || opened.current === response?.notification.request.identifier) return;
    opened.current = response?.notification.request.identifier ?? null;
    router.push({ pathname: "/finish-visit", params: { clientId: visitClientId } });
  }, [response, router]);

  return null;
}
