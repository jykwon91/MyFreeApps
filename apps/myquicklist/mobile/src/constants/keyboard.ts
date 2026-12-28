import { Platform, type ScrollViewProps } from "react-native";

/** Dragging a list lowers the keyboard: with the finger on iOS, at once on Android (which has no interactive mode). */
export const KEYBOARD_DISMISS_MODE: ScrollViewProps["keyboardDismissMode"] = Platform.select({ ios: "interactive", default: "on-drag" });
