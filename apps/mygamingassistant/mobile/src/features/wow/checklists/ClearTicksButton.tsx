import { LoadingButton } from "@platform/mobile";

interface ClearTicksButtonProps {
  label: string;
  onPress: () => void;
  testID?: string;
}

/** The button that clears a list's ticks (its caller shows it only when there is something to clear, and follows it with an Undo toast). */
export default function ClearTicksButton({ label, onPress, testID }: ClearTicksButtonProps) {
  return (
    <LoadingButton onPress={onPress} testID={testID} variant="secondary">
      {label}
    </LoadingButton>
  );
}
