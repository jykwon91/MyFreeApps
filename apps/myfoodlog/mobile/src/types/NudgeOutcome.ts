/** What registering a reminder came to. Only "geofence" and "timed" leave one waiting. */
export type NudgeOutcome = "geofence" | "timed" | "off" | "never-for-place" | "already-set" | "no-notifications";
