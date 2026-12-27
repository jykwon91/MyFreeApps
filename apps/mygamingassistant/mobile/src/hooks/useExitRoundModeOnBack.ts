import { useEffect } from "react";
import { BackHandler } from "react-native";

/** While round mode is on, Android's Back leaves round mode (the website's Escape) instead of the whole board. */
export function useExitRoundModeOnBack(isRoundMode: boolean, exit: () => void): void {
  useEffect(() => {
    if (!isRoundMode) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      exit();
      return true;
    });
    return () => subscription.remove();
  }, [isRoundMode, exit]);
}
