import { useCallback } from "react";
import { Linking } from "react-native";
import { LINK_MESSAGES } from "../constants/links";
import { useToast } from "./useToast";

/**
 * Opens a link in the browser or the app that handles it, saying so with a toast if the phone can't, and resolving
 * to whether it opened. A caller inside a sheet, where a toast would show behind it, passes `reportFailure` false and says so itself.
 * Stable across renders.
 */
export function useOpenLink(): (url: string, reportFailure?: boolean) => Promise<boolean> {
  const { showToast } = useToast();
  return useCallback(
    async (url: string, reportFailure = true) => {
      try {
        await Linking.openURL(url);
        return true;
      } catch {
        if (reportFailure) showToast(LINK_MESSAGES.couldntOpen, "error");
        return false;
      }
    },
    [showToast],
  );
}
