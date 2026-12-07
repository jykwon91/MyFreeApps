import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import { playerSettingsFromCharacter, settingsMatchCharacter } from "@mygamingassistant/api-client/wow/lib/character/characterPlayerSettings";
import { selectCharacter } from "@mygamingassistant/api-client/wow/lib/character/selectCharacter";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { LoadingButton, MIN_TOUCH_TARGET, useTheme, useToast } from "@platform/mobile";
import Check from "lucide-react-native/icons/check";
import { Text, View } from "react-native";
import { CHARACTER_CHECK_ICON_SIZE, CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";

/** "Use for MGA's pages", or that they already do; with what that means on the phone. Nothing for a class or faction MGA can't place. */
export default function UseCharacter({ character }: { character: CharacterResponse }) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const [settings, updateSettings] = usePlayerSettings();
  const wanted = playerSettingsFromCharacter(character);
  if (!wanted) return null;
  const inUse = settingsMatchCharacter(settings, wanted);
  return (
    <View style={{ gap: spacing.sm }}>
      <View testID={CHARACTER_TEST_IDS.use}>
        {inUse ? (
          <View style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Check color={colors.foreground} size={CHARACTER_CHECK_ICON_SIZE} />
            <Text style={{ flex: 1, fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{CHARACTER_COPY.usedByPages}</Text>
          </View>
        ) : (
          <LoadingButton
            onPress={() => {
              selectCharacter(wanted, updateSettings);
              showToast(CHARACTER_MESSAGES.nowUses(characterFullName(character)));
            }}
            variant="secondary"
          >
            {CHARACTER_COPY.useForPages}
          </LoadingButton>
        )}
      </View>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.usePhoneNote}</Text>
    </View>
  );
}
