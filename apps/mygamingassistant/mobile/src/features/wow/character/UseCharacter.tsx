import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import { playerSettingsFromCharacter } from "@mygamingassistant/api-client/wow/lib/character/characterPlayerSettings";
import { selectCharacter } from "@mygamingassistant/api-client/wow/lib/character/selectCharacter";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { Text, View } from "react-native";
import { LoadingButton, MIN_TOUCH_TARGET, useTheme, useToast } from "@platform/mobile";
import Check from "lucide-react-native/icons/check";
import UseCharacterReset from "../shared/UseCharacterReset";
import { CHARACTER_CHECK_ICON_SIZE, CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";

/**
 * "Use for MGA's pages", or that they already do, or that they do with values typed over its own and the button that
 * puts them back; with what that means on the phone. Nothing for a class or faction MGA can't place.
 */
export default function UseCharacter({ character }: { character: CharacterResponse }) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const [, updateSettings] = usePlayerSettings();
  const { use } = useCharacterKeeping(character.slug);
  const wanted = playerSettingsFromCharacter(character);
  if (!wanted) return null;
  const name = characterFullName(character);
  return (
    <View style={{ gap: spacing.sm }}>
      <View testID={CHARACTER_TEST_IDS.use}>
        {use === "changed" ? (
          <UseCharacterReset state={{ characterName: name, overridden: true, reset: () => selectCharacter(wanted, updateSettings) }} />
        ) : null}
        {use === "used" ? (
          <View style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Check color={colors.foreground} size={CHARACTER_CHECK_ICON_SIZE} />
            <Text style={{ flex: 1, fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{CHARACTER_COPY.usedByPages}</Text>
          </View>
        ) : null}
        {use === "unused" ? (
          <LoadingButton
            onPress={() => {
              selectCharacter(wanted, updateSettings);
              showToast(CHARACTER_MESSAGES.nowUses(name));
            }}
            variant="secondary"
          >
            {CHARACTER_COPY.useForPages}
          </LoadingButton>
        ) : null}
      </View>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.usePhoneNote}</Text>
    </View>
  );
}
