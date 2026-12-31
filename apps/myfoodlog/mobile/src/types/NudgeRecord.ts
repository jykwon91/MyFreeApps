import type { NudgeMode } from "./NudgeMode";

/**
 * The one reminder the phone is holding: for the visit just logged. It names the visit (by its own id) and the times,
 * never a position and never the place.
 */
export interface NudgeRecord {
  visitClientId: string;
  /** ISO time the visit was saved on the phone. */
  loggedAt: string;
  mode: NudgeMode;
  /** The scheduled local notification, once there is one. */
  notificationId: string | null;
  /** ISO time after which nothing is left to do for it and it is removed. */
  expiresAt: string;
}
