import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { isForeground } from "../utils/isForeground";

/** Whether the app is in the foreground, so polling and the keyboard wait while it isn't. */
export function useAppActive(): boolean {
  const [isActive, setIsActive] = useState(isForeground(AppState.currentState));
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setIsActive(isForeground(state)));
    return () => subscription.remove();
  }, []);
  return isActive;
}
