const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/** The one background task geofence exits are delivered to. */
export const NUDGE_GEOFENCE_TASK = "myfoodlog-visit-geofence";
/** About a block: far enough that a restaurant's own parking lot doesn't count as leaving. */
export const NUDGE_GEOFENCE_RADIUS_M = 150;
/** The earliest a reminder arrives after the phone saw the owner leave, and after the visit was logged. */
export const NUDGE_MIN_AFTER_EXIT_MS = 10 * MINUTE_MS;
export const NUDGE_MIN_AFTER_LOG_MS = 45 * MINUTE_MS;
/** With no geofence (not allowed, no position for the place, or Android), the reminder is timed from the log instead. */
export const NUDGE_FALLBACK_AFTER_LOG_MS = 90 * MINUTE_MS;
/** A geofence nobody left within this long is removed the next time the app opens. */
export const NUDGE_GEOFENCE_LIFETIME_MS = 12 * HOUR_MS;
/** A reminder that has gone off is kept this long for the screen it opens, then forgotten. */
export const NUDGE_RECORD_KEEP_AFTER_NOTIFICATION_MS = 24 * HOUR_MS;

/** Local time. A reminder due inside these hours waits for the morning. */
export const NUDGE_QUIET_START_HOUR = 22;
export const NUDGE_QUIET_END_HOUR = 8;

export const NUDGE_STORE_KEYS = {
  record: "myfoodlog.nudge.record",
  enabled: "myfoodlog.nudge.enabled",
  asked: "myfoodlog.nudge.asked",
  askedNotifications: "myfoodlog.nudge.asked-notifications",
} as const;

export const NUDGE_ANDROID_CHANNEL = "visit-reminders";

/** The lock screen shows this, so it never names the restaurant. */
export const NUDGE_COPY = {
  notificationTitle: "Finish your visit?",
  notificationBody: "Add what you had while you still remember it.",
  channelName: "Visit reminders",
  rationaleTitle: "Remind you to finish a visit?",
  rationaleBodyIos:
    "After you log a visit, MyFoodLog can remind you a little later to add what you ate. To notice when you've left, it needs to be allowed to check your location while the app is closed. It only watches one spot, the restaurant you just logged, and it never records where you go. Reminders also need notifications.",
  rationaleBodyTimed: "After you log a visit, MyFoodLog can remind you about 90 minutes later to add what you ate. That needs notifications.",
  rationaleContinue: "Continue",
  rationaleNotNow: "Not now",
  settingsHeading: "Reminders",
  settingLabel: "Remind me to finish a visit",
  settingNoteIos: "A reminder after you leave a restaurant you logged. No reminders overnight (10 pm to 8 am).",
  settingNoteTimed: "A reminder about 90 minutes after you log a visit. No reminders overnight (10 pm to 8 am).",
  settingFailed: "Couldn't change that setting. Try again.",
  settingOn: "Reminders are on.",
  settingOff: "Reminders are off.",
  neverForPlace: "Remind me to finish visits here",
  neverForPlaceNote: "Turn off to stop reminders for this restaurant.",
  neverForPlaceSaved: "Saved.",
  neverForPlaceFailed: "Couldn't change that. Try again.",
} as const;
