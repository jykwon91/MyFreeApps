import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

interface ListEmptyWithClearProps {
  message: string;
  /** What clearing would drop ("Clear search", "Clear filters"...); null when there is nothing to clear, so no button. */
  clearLabel: string | null;
  onClear: () => void;
}

/** What a list says when it has no rows: why, and the button that clears what the reader set. */
export default function ListEmptyWithClear({ message, clearLabel, onClear }: ListEmptyWithClearProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{message}</Text>
      {clearLabel ? (
        <LoadingButton onPress={onClear} variant="secondary">
          {clearLabel}
        </LoadingButton>
      ) : null}
    </View>
  );
}
