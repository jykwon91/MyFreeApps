import type { SegmentRole } from "./SegmentRole";

export interface SegmentedControlProps<Value extends string> {
  /** `accessibilityLabel` is what a screen reader says in place of `label`, for a label with symbols or numbers that read badly ("Arcane 31"). */
  segments: readonly { value: Value; label: string; accessibilityLabel?: string }[];
  value: Value;
  onChange: (value: Value) => void;
  /** What the group is choosing between, for screen readers. */
  accessibilityLabel: string;
  /** Dims the group and ignores presses, for while the choice is being saved. */
  disabled?: boolean;
  /** Tabs (the default) switch what's shown; radios pick a setting. */
  role?: SegmentRole;
}
