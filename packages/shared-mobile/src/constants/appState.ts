import type { AppStateStatus } from "react-native";

/** AppState values the app checks. "unknown" is iOS before its first report, when the app is starting in front. */
export const APP_STATE = {
  ACTIVE: "active",
  UNKNOWN: "unknown",
} as const satisfies Record<string, AppStateStatus>;
