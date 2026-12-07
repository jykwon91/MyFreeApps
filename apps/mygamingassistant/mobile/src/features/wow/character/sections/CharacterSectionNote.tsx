import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** Why a section has nothing to list: Blizzard didn't send it, or the character has none yet. */
export default function CharacterSectionNote({ children, testID }: { children: string; testID?: string }) {
  const { colors, fontSize } = useTheme();
  return (
    <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={testID}>
      {children}
    </Text>
  );
}
