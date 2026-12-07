import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import NumberField from "../../../components/NumberField";

interface LevelRangeFieldsProps {
  legend: string;
  min: number | null;
  max: number | null;
  lowest: number;
  highest: number;
  onChange: (min: number | null, max: number | null) => void;
}

/**
 * "From" and "to" boxes for one level. A box left empty is no limit. Each applies when its field is left, so a 5 typed on
 * the way to 52 never filters the list, and text outside the range says so and is never applied.
 */
export default function LevelRangeFields({ legend, min, max, lowest, highest, onChange }: LevelRangeFieldsProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View accessibilityRole="none" style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {legend}
      </Text>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <NumberField commitOn="end" label={ITEM_BROWSER_COPY.rangeFromLabel(legend)} max={highest} min={lowest} onChange={(from) => onChange(from, max)} value={min} />
        </View>
        <View style={{ flex: 1 }}>
          <NumberField commitOn="end" label={ITEM_BROWSER_COPY.rangeToLabel(legend)} max={highest} min={lowest} onChange={(to) => onChange(min, to)} value={max} />
        </View>
      </View>
    </View>
  );
}
