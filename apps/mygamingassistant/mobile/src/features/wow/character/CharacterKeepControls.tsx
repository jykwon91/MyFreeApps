import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { useLeaveCharacterSheet } from "../../../hooks/useLeaveCharacterSheet";
import ForgetCharacterName from "./ForgetCharacterName";
import StopUsingCharacter from "./StopUsingCharacter";

/**
 * On a character's own screen: stop using it for MGA's pages, and forget its name. Each shows only where it applies.
 * Forgetting leaves the sheet, which would otherwise ask Blizzard for the name again.
 */
export default function CharacterKeepControls({ slug, name }: { slug: string; name: string }) {
  const { spacing } = useTheme();
  const leave = useLeaveCharacterSheet();
  return (
    <View style={{ gap: spacing.md }}>
      <StopUsingCharacter name={name} slug={slug} />
      <ForgetCharacterName name={name} onForgotten={leave} slug={slug} />
    </View>
  );
}
