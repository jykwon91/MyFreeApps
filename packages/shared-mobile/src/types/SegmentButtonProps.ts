import type { LayoutChangeEvent, TextLayoutEvent } from "react-native";
import type { SegmentRole } from "./SegmentRole";

/** How a segment is sized: an equal share of the row, the full width of a stack, or only as wide as its label in a row that scrolls. */
export type SegmentFit = "share" | "stack" | "label";

export interface SegmentButtonProps {
  label: string;
  accessibilityLabel?: string;
  isSelected: boolean;
  role: SegmentRole;
  disabled: boolean;
  fit: SegmentFit;
  onPress: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  onTextLayout?: (event: TextLayoutEvent) => void;
}
