import { useEffect } from "react";
import { BackHandler } from "react-native";

/**
 * Android's back button goes to the previous question while there is one, as the screen's Back does, instead of
 * leaving the app. On the first question, and while saving, it does what it always does.
 */
export function useStepBackHandler(canGoBack: boolean, goBack: () => void): void {
  useEffect(() => {
    if (!canGoBack) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [canGoBack, goBack]);
}
