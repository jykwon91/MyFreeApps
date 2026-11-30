import { PROPERTY_SPLIT_LABELS as L } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { formatCurrency } from "@platform/core/utils/currency";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { PropertySplitSummaryProps } from "../../types/PropertySplitSummaryProps";

/** Each property's share of a split transaction, with Change and Remove. */
export default function PropertySplitSummary({ splits, propertyNames, canChange, isRemoving, onChange, onRemove }: PropertySplitSummaryProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID="property-split-summary">
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{L.splitAcross(splits.length)}</Text>
      {splits.map((split, index) => (
        <View
          accessible
          key={split.property_id ?? `unassigned-${index}`}
          style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}
        >
          <Text style={{ flexShrink: 1, fontSize: fontSize.md, color: colors.foreground }}>
            {(split.property_id && propertyNames.get(split.property_id)) || L.unassignedShare}
          </Text>
          <Text style={{ fontSize: fontSize.md, fontVariant: ["tabular-nums"], color: colors.foreground }}>{formatCurrency(split.amount)}</Text>
        </View>
      ))}
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{L.removeHelp}</Text>
      <LoadingButton disabled={isRemoving || !canChange} onPress={onChange} variant="secondary">
        {L.change}
      </LoadingButton>
      <LoadingButton isLoading={isRemoving} loadingText={L.removing} onPress={onRemove} variant="secondary">
        {L.remove}
      </LoadingButton>
    </View>
  );
}
