import { BottomTabBarHeightContext } from "expo-router/js-tabs";
import { useContext } from "react";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * How far scroll content must be padded so its last control clears Android's navigation bar. Android draws edge to
 * edge and doesn't pad scroll content for that bar (contentInsetAdjustmentBehavior is iOS only). Inside the tab
 * navigator the tab bar already sits above it, so it's 0 there; SheetModal clears the tab bar's context, since a sheet
 * covers the tab bar. 0 on iOS, and when `enabled` is false (a bar below the scroll view pads for it instead).
 */
export function useNavigationBarInset(enabled = true): number {
  const { bottom } = useSafeAreaInsets();
  // Undefined outside the tab navigator.
  const isInTabs = useContext(BottomTabBarHeightContext) !== undefined;
  return Platform.OS === "android" && enabled && !isInTabs ? bottom : 0;
}
