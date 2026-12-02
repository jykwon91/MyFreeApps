/** A text button in a sheet's header. */
export interface SheetHeaderAction {
  label: string;
  onPress: () => void;
  /** Read instead of `label` when the visible word is too short to say what it does. */
  accessibilityLabel?: string;
}
