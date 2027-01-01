import { useScreenFocused } from "@platform/mobile";
import { useAppActive } from "./useAppActive";

/** Whether this screen is the one showing and the app is in the foreground: when polling may run. */
export function useActiveScreen(): boolean {
  const isFocused = useScreenFocused();
  const isAppActive = useAppActive();
  return isFocused && isAppActive;
}
