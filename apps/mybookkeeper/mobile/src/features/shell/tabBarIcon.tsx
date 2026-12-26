import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import type { ColorValue } from "react-native";

type IconName = ComponentProps<typeof Ionicons>["name"];

/**
 * Filled when selected, so the selected tab shows by shape as well as by colour. The glyph is a private-use character a
 * screen reader would read out as part of the tab's name ("\uf2ce, More"), so it is hidden from them: the title names the tab.
 */
export function tabBarIcon(selected: IconName, unselected: IconName = selected) {
  return function TabBarIcon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons accessibilityElementsHidden importantForAccessibility="no-hide-descendants" name={focused ? selected : unselected} size={size} style={{ color }} />;
  };
}
