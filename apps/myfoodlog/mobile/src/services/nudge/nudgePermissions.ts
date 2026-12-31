import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { hasAskedAboutNudges, markAskedAboutNudges } from "../../lib/nudgeStore";
import type { NudgePermissions } from "../../types/NudgePermissions";
import { confirmNudgeUse } from "../../utils/confirmNudgeUse";

/** A permission call that can't be made (a missing module, a denied-for-good prompt) is a "no", not a crash. */
async function granted(check: () => Promise<{ granted: boolean }>): Promise<boolean> {
  try {
    return (await check()).granted;
  } catch {
    return false;
  }
}

async function currentPermissions(needsAlways: boolean): Promise<NudgePermissions> {
  return {
    notifications: await granted(() => Notifications.getPermissionsAsync()),
    always: needsAlways && (await granted(() => Location.getBackgroundPermissionsAsync())),
  };
}

async function requestAlways(): Promise<boolean> {
  const hasForeground = (await granted(() => Location.getForegroundPermissionsAsync())) || (await granted(() => Location.requestForegroundPermissionsAsync()));
  if (!hasForeground) return false;
  return (await granted(() => Location.getBackgroundPermissionsAsync())) || (await granted(() => Location.requestBackgroundPermissionsAsync()));
}

/**
 * What reminders have to work with. When something is missing, and the app has never asked, it explains first and then
 * asks once: notifications, then Always location when a geofence is wanted (When-In-Use alone is what Find places
 * needed). The Always question waits for the first visit with a saved position; a visit typed in by hand asks for
 * notifications only. Anything refused is a quiet fall back to a timed reminder, and it isn't asked for again.
 */
export async function ensureNudgePermissions(needsAlways: boolean): Promise<NudgePermissions> {
  const current = await currentPermissions(needsAlways);
  if (current.notifications && (current.always || !needsAlways)) return current;
  if (await hasAskedAboutNudges(needsAlways)) return current;
  await markAskedAboutNudges(needsAlways);
  if (!(await confirmNudgeUse(needsAlways))) return current;
  const notifications = current.notifications || (await granted(() => Notifications.requestPermissionsAsync()));
  const always = needsAlways && (current.always || (await requestAlways()));
  return { notifications, always };
}
