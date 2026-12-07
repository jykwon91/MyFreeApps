import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";
import { useForgetCharacterName } from "../../../hooks/useForgetCharacterName";

interface ForgetCharacterNameProps {
  slug: string;
  name: string;
  /** Runs once it is forgotten, for a screen that is of no use without the name. */
  onForgotten?: () => void;
}

/** "Forget Jason Kwon", with what it does; nothing for a name that isn't on the looked-up list. */
export default function ForgetCharacterName({ slug, name, onForgotten }: ForgetCharacterNameProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { isRemembered, forgetName } = useForgetCharacterName(slug, name);
  if (!isRemembered) return null;
  return (
    <View style={{ gap: spacing.xs }} testID={CHARACTER_TEST_IDS.forget}>
      <LoadingButton
        onPress={() => {
          forgetName();
          onForgotten?.();
        }}
        variant="secondary"
      >
        {CHARACTER_COPY.forgetName(name)}
      </LoadingButton>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.forgetNote}</Text>
    </View>
  );
}
