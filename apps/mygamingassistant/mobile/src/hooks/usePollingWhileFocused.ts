import { useScreenFocused } from "@platform/mobile";

/**
 * Query options that poll only while this screen is the one showing and the app is in the foreground
 * (the store's `refetchOnForeground` tells the API layer which).
 */
export function usePollingWhileFocused(intervalMs: number): { pollingInterval: number; skipPollingIfUnfocused: true } {
  const isFocused = useScreenFocused();
  return { pollingInterval: isFocused ? intervalMs : 0, skipPollingIfUnfocused: true };
}
