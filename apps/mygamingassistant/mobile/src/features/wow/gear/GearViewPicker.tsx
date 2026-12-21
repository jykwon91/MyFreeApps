import type { GearView } from "@mygamingassistant/api-client/wow/data/gear/gearViews";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { SEGMENT_ROLE, SegmentedControl, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GEAR_TEST_IDS, PHONE_GEAR_VIEWS } from "../../../constants/wowGear";

interface GearViewPickerProps {
  value: GearView;
  onChange: (view: GearView) => void;
}

/** Which table: while leveling, or the level 60 pre-raid one. The radio says it is selected itself, so no announcement. */
export default function GearViewPicker({ value, onChange }: GearViewPickerProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={GEAR_TEST_IDS.views}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>
        {GEAR_COPY.viewLabel}
      </Text>
      <SegmentedControl accessibilityLabel={GEAR_COPY.viewLabel} onChange={onChange} role={SEGMENT_ROLE.radio} segments={PHONE_GEAR_VIEWS} value={value} />
    </View>
  );
}
