import { StyleSheet } from "react-native";
import type { TextInputProps } from "react-native";
import { MULTILINE_FIELD_MAX_SCREEN_SHARE, MULTILINE_FIELD_MIN_HEIGHT } from "../constants/multilineField";
import { scaledFieldHeight } from "./scaledFieldHeight";

/**
 * The shortest a multi-line field is drawn: the `minHeight` its caller asked for (or the default), grown with the text
 * size but not past a share of the window, and never past a `maxHeight` the caller set, so a box that caps itself to a
 * share of the screen stays within it.
 */
export function multilineFieldMinHeight(inputStyle: TextInputProps["style"], fontScale: number, windowHeight: number): number {
  const { minHeight, maxHeight } = StyleSheet.flatten(inputStyle) ?? {};
  const base = typeof minHeight === "number" ? minHeight : MULTILINE_FIELD_MIN_HEIGHT;
  const grown = Math.max(base, Math.min(scaledFieldHeight(base, fontScale), windowHeight * MULTILINE_FIELD_MAX_SCREEN_SHARE));
  return typeof maxHeight === "number" ? Math.min(grown, maxHeight) : grown;
}
