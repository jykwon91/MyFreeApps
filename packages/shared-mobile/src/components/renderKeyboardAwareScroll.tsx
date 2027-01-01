import type { ScrollViewProps } from "react-native";
import KeyboardAwareScroll from "./KeyboardAwareScroll";

/** A list's `renderScrollComponent` that puts a keyboard-aware scroll view under it, so a search box above its rows stays clear of the keyboard. */
export function renderKeyboardAwareScroll(props: ScrollViewProps) {
  return <KeyboardAwareScroll {...props} />;
}
