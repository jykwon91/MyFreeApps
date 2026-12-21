import type { StyleProp, ViewStyle } from "react-native";
import type { PressHandler } from "./PressHandler";

export interface BannerAction {
  label: string;
  /** What a screen reader says, when the label alone isn't enough. */
  accessibilityHint?: string;
  /** Return the promise for work that takes a while: the action shows a spinner and ignores taps until it settles. */
  onPress: PressHandler;
  /** Shown dimmed and ignoring taps, for an action that can't be used yet (for example, waiting on a check). */
  disabled?: boolean;
}

export interface BannerProps {
  /** Screen readers announce it when it appears or changes, on iOS and Android. */
  message: string;
  /** Defaults to `error`. A `warning` is something to put right that nothing has failed over yet: it's read politely. */
  tone?: "error" | "warning" | "success" | "info";
  /** Read the message only once it has stayed the same this long, for one that changes with every letter typed. */
  announceAfterMs?: number;
  actions?: BannerAction[];
  style?: StyleProp<ViewStyle>;
}
