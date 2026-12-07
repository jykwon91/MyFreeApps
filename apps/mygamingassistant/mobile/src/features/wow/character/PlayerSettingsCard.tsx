import { PLAYER_SETTINGS_COPY } from "@mygamingassistant/api-client/wow/data/character/playerSettingsCopy";
import { useCharacterReset } from "@mygamingassistant/api-client/wow/hooks/useCharacterReset";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import PlayerSettingsFields from "../shared/PlayerSettingsFields";
import UseCharacterReset from "../shared/UseCharacterReset";

/** The hub's "Your faction, class and level": the one place on the phone to set them without a Blizzard character. */
export default function PlayerSettingsCard() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const characterDefault = useCharacterReset();
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={CHARACTER_TEST_IDS.player}
    >
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {PLAYER_SETTINGS_COPY.title}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PLAYER_SETTINGS_COPY.intro}</Text>
      <UseCharacterReset state={characterDefault} />
      <PlayerSettingsFields />
    </View>
  );
}
