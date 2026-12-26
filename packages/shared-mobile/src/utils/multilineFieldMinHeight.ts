import { StyleSheet } from "react-native";
import type { TextInputProps } from "react-native";
import { MULTILINE_FIELD_MIN_HEIGHT } from "../constants/multilineField";
import { scaledFieldHeight } from "./scaledFieldHeight";

/**
 * The shortest a multi-line field is drawn: the `minHeight` its caller asked for (or the default), grown with the text
 * size, but never past a `maxHeight` the caller set, so a box that caps itself to a share of the screen stays within it.
 */
export function multilineFieldMinHeight(inputStyle: TextInputProps["style"], fontScale: number): number {
  const { minHeight, maxHeight } = StyleSheet.flatten(inputStyle) ?? {};
  const scaled = scaledFieldHeight(typeof minHeight === "number" ? minHeight : MULTILINE_FIELD_MIN_HEIGHT, fontScale);
  return typeof maxHeight === "number" ? Math.min(scaled, maxHeight) : scaled;
}
