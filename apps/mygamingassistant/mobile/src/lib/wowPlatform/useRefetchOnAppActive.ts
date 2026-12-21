import { useEffect } from "react";
import { AppState } from "react-native";

/** Calls `refetch` when the player comes back to the app, while `enabled`, so counts and statuses stay current. */
export function useRefetchOnAppActive(refetch: () => void, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return undefined;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refetch();
    });
    return () => subscription.remove();
  }, [refetch, enabled]);
}
