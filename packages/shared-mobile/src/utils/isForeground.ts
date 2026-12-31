import type { AppStateStatus } from "react-native";
import { APP_STATE } from "../constants/appState";

/** Whether the app is on screen: active, or not yet reported (iOS says "unknown", or nothing, while launching in front). */
export function isForeground(state: AppStateStatus | string | null | undefined): boolean {
  return state === undefined || state === null || state === APP_STATE.ACTIVE || state === APP_STATE.UNKNOWN;
}
