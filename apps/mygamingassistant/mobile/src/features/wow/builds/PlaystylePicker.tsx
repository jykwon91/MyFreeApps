import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { Playstyle } from "@mygamingassistant/api-client/wow/types/builds/playstyle";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";
import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { BUILDS_MESSAGES, BUILDS_TEST_IDS } from "../../../constants/wowBuilds";

interface PlaystylePickerProps {
  options: readonly Playstyle[];
  value: PlaystyleId;
  onChange: (id: PlaystyleId) => void;
}

/** One playstyle from the class's choices, every one in view and wrapping onto more lines. */
export default function PlaystylePicker({ options, value, onChange }: PlaystylePickerProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>
        {BUILDS_COPY.playstyleLabel}
      </Text>
      <View accessibilityLabel={BUILDS_COPY.playstyleLabel} accessibilityRole={SEGMENT_GROUP_ROLE.radio} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} testID={BUILDS_TEST_IDS.playstyles}>
        {options.map((option) => (
          <ChipButton
            accessibilityLabel={BUILDS_MESSAGES.playstyleChoice(option.label)}
            isChecked={option.id === value}
            isSingleChoice
            key={option.id}
            label={option.label}
            onPress={() => onChange(option.id)}
          />
        ))}
      </View>
    </View>
  );
}
