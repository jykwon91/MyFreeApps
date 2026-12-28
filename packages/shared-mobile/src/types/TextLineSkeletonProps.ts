import type { DimensionValue } from "react-native";

export interface TextLineSkeletonProps {
  /** The font size of the text the bar stands in for. */
  fontSize: number;
  /** The weight of that text, if it isn't the default. */
  fontWeight?: "500" | "600";
  /** The text's own words, when it can wrap: the bar then covers the lines they take. Unset, it is one line. */
  text?: string;
  /** How much of the row the bar spans. The words are always laid out across the whole row. */
  width?: DimensionValue;
  testID?: string;
}
