import {
  NUDGE_FALLBACK_AFTER_LOG_MS,
  NUDGE_MIN_AFTER_EXIT_MS,
  NUDGE_MIN_AFTER_LOG_MS,
  NUDGE_QUIET_END_HOUR,
  NUDGE_QUIET_START_HOUR,
} from "../constants/nudge";

export function isQuietHour(date: Date): boolean {
  const hour = date.getHours();
  return hour >= NUDGE_QUIET_START_HOUR || hour < NUDGE_QUIET_END_HOUR;
}

/** The same moment outside quiet hours, or the next morning's end of them (local time). */
export function outOfQuietHours(date: Date): Date {
  if (!isQuietHour(date)) return date;
  const morning = new Date(date);
  morning.setHours(NUDGE_QUIET_END_HOUR, 0, 0, 0);
  if (date.getHours() >= NUDGE_QUIET_START_HOUR) morning.setDate(morning.getDate() + 1);
  return morning;
}

/** When the reminder goes off after the phone saw the owner leave: at least 10 minutes on, and 45 after the log. */
export function nudgeTimeAfterExit(loggedAt: Date, exitedAt: Date): Date {
  const earliest = Math.max(exitedAt.getTime() + NUDGE_MIN_AFTER_EXIT_MS, loggedAt.getTime() + NUDGE_MIN_AFTER_LOG_MS);
  return outOfQuietHours(new Date(earliest));
}

/** When the timed reminder goes off, where there is no geofence to wait for. */
export function fallbackNudgeTime(loggedAt: Date): Date {
  return outOfQuietHours(new Date(loggedAt.getTime() + NUDGE_FALLBACK_AFTER_LOG_MS));
}
