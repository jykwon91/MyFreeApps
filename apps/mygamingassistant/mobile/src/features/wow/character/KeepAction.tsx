import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface KeepActionProps {
  label: string;
  /** What pressing it does and keeps. */
  note: string;
  onPress: () => void;
  testID: string;
}

/** An outlined button with what it does written under it. */
export default function KeepAction({ label, note, onPress, testID }: KeepActionProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={testID}>
      <LoadingButton onPress={onPress} variant="secondary">
        {label}
      </LoadingButton>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{note}</Text>
    </View>
  );
}
