import type { NudgeRecord } from "../types/NudgeRecord";

const MODES: readonly unknown[] = ["geofence", "timed", "scheduled"];

/** Whether what was read back from the phone's store is a reminder this version wrote. */
export function isNudgeRecord(value: unknown): value is NudgeRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.visitClientId === "string" &&
    typeof record.loggedAt === "string" &&
    typeof record.expiresAt === "string" &&
    MODES.includes(record.mode) &&
    (record.notificationId === null || typeof record.notificationId === "string")
  );
}
