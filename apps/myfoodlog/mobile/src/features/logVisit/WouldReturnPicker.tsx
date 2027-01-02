import { ChipButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";
import { WOULD_RETURN_COPY } from "../../constants/logVisit";

interface WouldReturnPickerProps {
  value: boolean | null;
  onChange: (wouldReturn: boolean | null) => void;
}

/** Yes puts the place on the go-back list and no on the skip list (the server does that); tapping the one picked clears it. */
export default function WouldReturnPicker({ value, onChange }: WouldReturnPickerProps) {
  const { spacing } = useTheme();
  return (
    <View accessibilityLabel={WOULD_RETURN_COPY.label} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      <View testID={TEST_IDS.wouldReturn("yes")}>
        <ChipButton isChecked={value === true} isSingleChoice label={WOULD_RETURN_COPY.yes} onPress={() => onChange(value === true ? null : true)} />
      </View>
      <View testID={TEST_IDS.wouldReturn("no")}>
        <ChipButton isChecked={value === false} isSingleChoice label={WOULD_RETURN_COPY.no} onPress={() => onChange(value === false ? null : false)} />
      </View>
    </View>
  );
}
