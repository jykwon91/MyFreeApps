import type { ScrollViewProps } from "react-native";

/**
 * Dragging a list at all lowers the keyboard, on both platforms. Not iOS's "interactive": that only moves the
 * keyboard once the finger reaches it, and on Capture the note box sits between the list and the keyboard, so a drag
 * on the notes never got there and the keyboard stayed up. A short list still drags (it bounces), so it works there too.
 */
export const KEYBOARD_DISMISS_MODE: ScrollViewProps["keyboardDismissMode"] = "on-drag";
