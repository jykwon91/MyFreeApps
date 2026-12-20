import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { PLAYER_FACTION_OPTIONS } from "@mygamingassistant/api-client/wow/data/playerFactionOptions";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { SegmentedControl, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

const FACTION_SEGMENTS = PLAYER_FACTION_OPTIONS.map((option) => ({ value: option.id, label: option.label }));

/** Alliance or Horde, saved with the player's other settings the moment it is chosen; no announcement, the radio says it is selected itself. */
export default function FactionSwitch({ testID }: { testID?: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const [{ faction }, update] = usePlayerSettings();
  return (
    <View style={{ gap: spacing.xs }} testID={testID}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={{ fontSize: fontSize.sm, fontWeight: "500", color: colors.foreground }}>
        {PLAYER_SETTINGS_COPY.faction}
      </Text>
      <SegmentedControl
        accessibilityLabel={PLAYER_SETTINGS_COPY.faction}
        onChange={(next) => update({ faction: next })}
        role="radio"
        segments={FACTION_SEGMENTS}
        value={faction}
      />
    </View>
  );
}
