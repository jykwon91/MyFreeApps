import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { LoadingButton, useTheme, useToast } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";

/** "Stop using Jason Kwon", with what it keeps; nothing for a character MGA's pages don't use. */
export default function StopUsingCharacter({ slug, name }: { slug: string; name: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const { isInUse, stopUsing } = useCharacterKeeping(slug);
  if (!isInUse) return null;
  return (
    <View style={{ gap: spacing.xs }} testID={CHARACTER_TEST_IDS.stopUsing}>
      <LoadingButton
        onPress={() => {
          stopUsing();
          // The toast is read out, which matters because the button is gone once it has run.
          showToast(CHARACTER_COPY.stoppedUsing(name));
        }}
        variant="secondary"
      >
        {CHARACTER_COPY.stopUsing(name)}
      </LoadingButton>
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.stopUsingNote}</Text>
    </View>
  );
}
