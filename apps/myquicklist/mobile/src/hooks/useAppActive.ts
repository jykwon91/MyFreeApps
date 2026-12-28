import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { APP_STATE } from "../constants/appState";

/** Whether the app is in the foreground, so polling and the keyboard wait while it isn't. */
export function useAppActive(): boolean {
  const [isActive, setIsActive] = useState(AppState.currentState === APP_STATE.ACTIVE);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setIsActive(state === APP_STATE.ACTIVE));
    return () => subscription.remove();
  }, []);
  return isActive;
}
