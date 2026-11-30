export interface DependentsStepButtonProps {
  symbol: string;
  label: string;
  /** The count, as words. */
  valueText: string;
  onPress: () => void;
  disabled: boolean;
  testID: string;
}
