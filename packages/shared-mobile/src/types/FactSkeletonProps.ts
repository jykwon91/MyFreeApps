import type { DimensionValue } from "react-native";

export interface FactSkeletonProps {
  /** The label line's words, so a long label wraps as it does on the page. Unset, it is one line. */
  label?: string;
  /** How much of the row the value line's bar spans. */
  width?: DimensionValue;
}
