import { AccessibilityInfo, findNodeHandle } from "react-native";

/** Moves the screen reader's cursor to a view, so a control that jumps down the page also takes the reader there. */
export function focusForScreenReader(node: Parameters<typeof findNodeHandle>[0] | undefined): void {
  const tag = node ? findNodeHandle(node) : null;
  if (typeof tag === "number") AccessibilityInfo.setAccessibilityFocus(tag);
}
