import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { useTheme } from "@platform/mobile";
import { Text, useWindowDimensions, View } from "react-native";
import { ITEM_LEVEL_FIELDS_TEST_ID, LEVEL_FIELDS_STACK_FONT_SCALE } from "../../../constants/wowItems";
import NumberField from "../../../components/NumberField";

interface LevelRangeFieldsProps {
  legend: string;
  min: number | null;
  max: number | null;
  lowest: number;
  highest: number;
  onChange: (min: number | null, max: number | null) => void;
  /** Counted up when the filters are cleared, so text typed and not applied is dropped too. */
  clearToken: number;
}

/**
 * "From" and "to" boxes for one level. A box left empty is no limit. Each applies when its field is left, so a 5 typed on
 * the way to 52 never filters the list, and text outside the range says so and is never applied.
 */
export default function LevelRangeFields({ legend, min, max, lowest, highest, onChange, clearToken }: LevelRangeFieldsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isStacked = useWindowDimensions().fontScale >= LEVEL_FIELDS_STACK_FONT_SCALE;
  return (
    <View accessibilityRole="none" style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {legend}
      </Text>
      <View style={{ flexDirection: isStacked ? "column" : "row", gap: isStacked ? spacing.sm : spacing.md }} testID={ITEM_LEVEL_FIELDS_TEST_ID}>
        <View style={isStacked ? undefined : { flex: 1 }}>
          <NumberField clearToken={clearToken} commitOn="end" label={ITEM_BROWSER_COPY.rangeFromLabel(legend)} max={highest} min={lowest} onChange={(from) => onChange(from, max)} value={min} />
        </View>
        <View style={isStacked ? undefined : { flex: 1 }}>
          <NumberField clearToken={clearToken} commitOn="end" label={ITEM_BROWSER_COPY.rangeToLabel(legend)} max={highest} min={lowest} onChange={(to) => onChange(min, to)} value={max} />
        </View>
      </View>
    </View>
  );
}
