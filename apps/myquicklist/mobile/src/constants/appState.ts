import type { AppStateStatus } from "react-native";

/** The AppState the app is in while it's on screen; anything else is on its way out or in the background. */
export const APP_STATE = {
  ACTIVE: "active",
} as const satisfies Record<string, AppStateStatus>;
