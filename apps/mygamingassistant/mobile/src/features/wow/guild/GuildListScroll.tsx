import { KeyboardAwareScroll } from "@platform/mobile";
import type { ScrollViewProps } from "react-native";

/** The scroll view under the roster and recipe lists: it keeps the search box above the keyboard (a plain list leaves it behind). */
export function renderGuildListScroll(props: ScrollViewProps) {
  return <KeyboardAwareScroll {...props} />;
}
