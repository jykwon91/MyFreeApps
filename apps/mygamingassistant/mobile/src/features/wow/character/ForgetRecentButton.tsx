import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import X from "lucide-react-native/icons/x";
import { Pressable } from "react-native";
import { CHARACTER_CHECK_ICON_SIZE, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { useForgetCharacterName } from "../../../hooks/useForgetCharacterName";

/** The cross at the end of a looked-up name: takes it off the list, and a toast puts it back. */
export default function ForgetRecentButton({ slug, name }: { slug: string; name: string }) {
  const { colors } = useTheme();
  const { forgetName } = useForgetCharacterName(slug, name);
  return (
    <Pressable
      accessibilityHint={CHARACTER_COPY.forgetNote}
      accessibilityLabel={CHARACTER_COPY.forgetName(name)}
      accessibilityRole="button"
      onPress={forgetName}
      style={{ width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
      testID={CHARACTER_TEST_IDS.forgetRow}
    >
      <X color={colors.mutedForeground} size={CHARACTER_CHECK_ICON_SIZE} />
    </Pressable>
  );
}
