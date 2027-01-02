import * as SecureStore from "expo-secure-store";
import { NUDGE_STORE_KEYS } from "../constants/nudge";
import type { NudgeRecord } from "../types/NudgeRecord";
import { isNudgeRecord } from "../utils/isNudgeRecord";

// Readable once the phone has been unlocked after a restart. The default (only while unlocked) makes the background
// task throw when a geofence exit arrives with the phone locked. Used on EVERY read, write and delete below.
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

/** The reminder the phone holds, if any. Anything unreadable counts as none. */
export async function readNudgeRecord(): Promise<NudgeRecord | null> {
  const raw = await SecureStore.getItemAsync(NUDGE_STORE_KEYS.record, OPTIONS);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isNudgeRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeNudgeRecord(record: NudgeRecord): Promise<void> {
  return SecureStore.setItemAsync(NUDGE_STORE_KEYS.record, JSON.stringify(record), OPTIONS);
}

export function clearNudgeRecord(): Promise<void> {
  return SecureStore.deleteItemAsync(NUDGE_STORE_KEYS.record, OPTIONS);
}

/** On unless the owner turned reminders off. */
export async function isNudgeEnabled(): Promise<boolean> {
  return (await SecureStore.getItemAsync(NUDGE_STORE_KEYS.enabled, OPTIONS)) !== "off";
}

export function setNudgeEnabled(isEnabled: boolean): Promise<void> {
  return SecureStore.setItemAsync(NUDGE_STORE_KEYS.enabled, isEnabled ? "on" : "off", OPTIONS);
}

/**
 * Whether the app has already explained reminders and asked. The explanation that covers Always location is spent only
 * on a visit that can use it (it has a saved position); one that needs notifications alone has its own, so a first
 * visit typed in by hand doesn't use up the Always question.
 */
export async function hasAskedAboutNudges(needsAlways: boolean): Promise<boolean> {
  if ((await SecureStore.getItemAsync(NUDGE_STORE_KEYS.asked, OPTIONS)) === "yes") return true;
  return !needsAlways && (await SecureStore.getItemAsync(NUDGE_STORE_KEYS.askedNotifications, OPTIONS)) === "yes";
}

export function markAskedAboutNudges(needsAlways: boolean): Promise<void> {
  return SecureStore.setItemAsync(needsAlways ? NUDGE_STORE_KEYS.asked : NUDGE_STORE_KEYS.askedNotifications, "yes", OPTIONS);
}

export async function forgetAskedAboutNudges(): Promise<void> {
  await Promise.all([SecureStore.deleteItemAsync(NUDGE_STORE_KEYS.asked, OPTIONS), SecureStore.deleteItemAsync(NUDGE_STORE_KEYS.askedNotifications, OPTIONS)]);
}
