import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

const FACTION_SEGMENTS = PLAYER_FACTION_OPTIONS.map((option) => ({ value: option.id, label: option.label }));

interface FactionPickerProps {
  label: string;
  value: PlayerFaction;
  onChange: (faction: PlayerFaction) => void;
  testID?: string;
}

/** Alliance or Horde, for whichever settings the caller keeps; the radio says it is selected itself, so no announcement. */
export default function FactionPicker({ label, value, onChange, testID }: FactionPickerProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={testID}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>
        {label}
      </Text>
      <SegmentedControl accessibilityLabel={label} onChange={onChange} role="radio" segments={FACTION_SEGMENTS} value={value} />
    </View>
  );
}
