import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** The heading of one part of the sheet. */
export default function CharacterSectionHeading({ title }: { title: string }) {
  const { colors, fontSize } = useTheme();
  return (
    <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
      {title}
    </Text>
  );
}
