import * as SecureStore from "expo-secure-store";
import { NUDGE_STORE_KEYS } from "../constants/nudge";
import type { NudgeRecord } from "../types/NudgeRecord";
import { isNudgeRecord } from "../utils/isNudgeRecord";

/** The reminder the phone holds, if any. Anything unreadable counts as none. */
export async function readNudgeRecord(): Promise<NudgeRecord | null> {
  const raw = await SecureStore.getItemAsync(NUDGE_STORE_KEYS.record);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isNudgeRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeNudgeRecord(record: NudgeRecord): Promise<void> {
  return SecureStore.setItemAsync(NUDGE_STORE_KEYS.record, JSON.stringify(record));
}

export function clearNudgeRecord(): Promise<void> {
  return SecureStore.deleteItemAsync(NUDGE_STORE_KEYS.record);
}

/** On unless the owner turned reminders off. */
export async function isNudgeEnabled(): Promise<boolean> {
  return (await SecureStore.getItemAsync(NUDGE_STORE_KEYS.enabled)) !== "off";
}

export function setNudgeEnabled(isEnabled: boolean): Promise<void> {
  return SecureStore.setItemAsync(NUDGE_STORE_KEYS.enabled, isEnabled ? "on" : "off");
}

/** Whether the app has already explained reminders and asked for what they need. It asks once. */
export async function hasAskedAboutNudges(): Promise<boolean> {
  return (await SecureStore.getItemAsync(NUDGE_STORE_KEYS.asked)) === "yes";
}

export function markAskedAboutNudges(): Promise<void> {
  return SecureStore.setItemAsync(NUDGE_STORE_KEYS.asked, "yes");
}

export function forgetAskedAboutNudges(): Promise<void> {
  return SecureStore.deleteItemAsync(NUDGE_STORE_KEYS.asked);
}
