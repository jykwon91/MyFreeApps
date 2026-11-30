import { PROPERTY_SPLIT_LABELS as L } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { SPLIT_SECTION_MODE } from "@mybookkeeper/api-client/constants/splitSectionModes";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { PropertySplitBodyProps } from "../../types/PropertySplitBodyProps";
import PropertySplitEditor from "./PropertySplitEditor";
import PropertySplitSummary from "./PropertySplitSummary";

/** The editor, the saved split, or the offer to split, by mode. */
export default function PropertySplitBody({ mode, editor, summary, onStart }: PropertySplitBodyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (mode === SPLIT_SECTION_MODE.editing) return <PropertySplitEditor {...editor} />;
  if (mode === SPLIT_SECTION_MODE.split) return <PropertySplitSummary {...summary} />;
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{L.help}</Text>
      <LoadingButton onPress={onStart} variant="secondary">
        {L.start}
      </LoadingButton>
    </View>
  );
}
