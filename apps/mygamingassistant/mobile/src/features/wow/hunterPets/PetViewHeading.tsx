import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** The heading over a Hunter pets list. */
export default function PetViewHeading({ title }: { title: string }) {
  const { colors, fontSize } = useTheme();
  return (
    <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
      {title}
    </Text>
  );
}
