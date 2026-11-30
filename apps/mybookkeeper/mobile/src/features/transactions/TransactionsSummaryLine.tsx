import { ClampedText, LoadingButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { transactionCountLabel } from "../../constants/transactionList";
import type { TransactionsSummaryLineProps } from "../../types/TransactionsSummaryLineProps";

export default function TransactionsSummaryLine({ total, summary, onClear }: TransactionsSummaryLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  const parts = [total === undefined ? null : transactionCountLabel(total), summary];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <ClampedText numberOfLines={1} style={{ flex: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {parts.filter(Boolean).join(" · ")}
      </ClampedText>
      {summary ? (
        <LoadingButton onPress={onClear} variant="ghost">
          Clear
        </LoadingButton>
      ) : null}
    </View>
  );
}
