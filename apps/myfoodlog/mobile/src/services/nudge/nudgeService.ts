import { Platform } from "react-native";
import { NUDGE_GEOFENCE_LIFETIME_MS, NUDGE_RECORD_KEEP_AFTER_NOTIFICATION_MS } from "../../constants/nudge";
import {
  clearNudgeRecord,
  forgetAskedAboutNudges,
  isNudgeEnabled,
  readNudgeRecord,
  setNudgeEnabled,
  writeNudgeRecord,
} from "../../lib/nudgeStore";
import type { NudgeInput } from "../../types/NudgeInput";
import type { NudgeOutcome } from "../../types/NudgeOutcome";
import type { NudgeRecord } from "../../types/NudgeRecord";
import { fallbackNudgeTime, nudgeTimeAfterExit } from "../../utils/nudgeTime";
import { startVisitGeofence, stopVisitGeofence } from "./nudgeGeofence";
import { cancelNudgeNotification, scheduleNudgeNotification } from "./nudgeNotifications";
import { ensureNudgePermissions } from "./nudgePermissions";

/** Reminders that watch a geofence work on the iPhone only: Android has no background location in this build. */
export function canWatchForLeaving(): boolean {
  return Platform.OS === "ios";
}

/** Takes down whatever a record set up (the geofence, the scheduled notification) and forgets it. */
async function dropRecord(record: NudgeRecord | null): Promise<void> {
  await stopVisitGeofence();
  if (record?.notificationId) await cancelNudgeNotification(record.notificationId);
  await clearNudgeRecord();
}

async function startsGeofence(input: NudgeInput): Promise<boolean> {
  if (input.placeCoordinates === null) return false;
  try {
    await startVisitGeofence(input.visitClientId, input.placeCoordinates);
    return true;
  } catch {
    // Not allowed, or the phone is out of regions: the timed reminder covers it.
    return false;
  }
}

/**
 * Sets up the reminder for a visit just logged: one geofence round the restaurant, or a timed reminder when that isn't
 * possible. One reminder at a time (a new visit replaces the last), once per visit, none for a place the owner said
 * never to remind about or when reminders are off. Never touches the phone's position, and never throws into the save.
 */
export async function registerVisitNudge(input: NudgeInput): Promise<NudgeOutcome> {
  if (input.neverNudge) return "never-for-place";
  if (!(await isNudgeEnabled())) return "off";
  const existing = await readNudgeRecord();
  if (existing?.visitClientId === input.visitClientId) return "already-set";
  await dropRecord(existing);

  const wantsGeofence = canWatchForLeaving() && input.placeCoordinates !== null;
  const allowed = await ensureNudgePermissions(wantsGeofence);
  if (!allowed.notifications) return "no-notifications";

  const loggedAt = input.loggedAt.toISOString();
  if (wantsGeofence && allowed.always && (await startsGeofence(input))) {
    await writeNudgeRecord({ visitClientId: input.visitClientId, loggedAt, mode: "geofence", notificationId: null, expiresAt: new Date(input.loggedAt.getTime() + NUDGE_GEOFENCE_LIFETIME_MS).toISOString() });
    return "geofence";
  }
  const at = fallbackNudgeTime(input.loggedAt);
  const notificationId = await scheduleNudgeNotification(input.visitClientId, at);
  await writeNudgeRecord({ visitClientId: input.visitClientId, loggedAt, mode: "timed", notificationId, expiresAt: new Date(at.getTime() + NUDGE_RECORD_KEEP_AFTER_NOTIFICATION_MS).toISOString() });
  return "timed";
}

/**
 * The phone saw the owner leave the restaurant. The geofence has done its job, so it comes down at once; a reminder is
 * scheduled for later (10 minutes on, 45 after the log, not overnight), once, for the visit the geofence was set for.
 * The event carries the region's id and nothing else is read from it.
 */
export async function handleGeofenceExit(visitClientId: string, now: Date): Promise<void> {
  const record = await readNudgeRecord();
  await stopVisitGeofence();
  if (record === null || record.visitClientId !== visitClientId || record.mode !== "geofence") return;
  if (now.getTime() >= new Date(record.expiresAt).getTime()) {
    await clearNudgeRecord();
    return;
  }
  const at = nudgeTimeAfterExit(new Date(record.loggedAt), now);
  const notificationId = await scheduleNudgeNotification(visitClientId, at);
  await writeNudgeRecord({ ...record, mode: "scheduled", notificationId, expiresAt: new Date(at.getTime() + NUDGE_RECORD_KEEP_AFTER_NOTIFICATION_MS).toISOString() });
}

/** On opening the app: a reminder past its time, or one the owner has turned off since, is taken down. */
export async function reconcileNudge(now: Date): Promise<void> {
  const record = await readNudgeRecord();
  if (record === null) {
    await stopVisitGeofence();
    return;
  }
  if (now.getTime() >= new Date(record.expiresAt).getTime() || !(await isNudgeEnabled())) await dropRecord(record);
}

/** The visit was finished (or its reminder opened): nothing more to remind about. */
export async function finishNudge(visitClientId: string): Promise<void> {
  const record = await readNudgeRecord();
  if (record?.visitClientId === visitClientId) await dropRecord(record);
}

/** Turning reminders off takes down the one waiting; turning them on lets the next confirmed visit explain and ask again. */
export async function changeNudgeEnabled(isEnabled: boolean): Promise<void> {
  await setNudgeEnabled(isEnabled);
  if (isEnabled) {
    await forgetAskedAboutNudges();
    return;
  }
  await dropRecord(await readNudgeRecord());
}

/** Signing out: whatever was waiting belonged to the account that left. */
export async function clearNudgeForSignOut(): Promise<void> {
  await dropRecord(await readNudgeRecord());
}
