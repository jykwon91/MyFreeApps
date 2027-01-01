import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { shoppingMakeText } from "../../../utils/shoppingMakeText";

interface ShoppingMakeLinesProps {
  title: string;
  lines: readonly ShoppingLine[];
}

/** Extra bolts or motes to make, or bars to smelt, on the way; their materials are already in the buy list. */
export default function ShoppingMakeLines({ title, lines }: ShoppingMakeLinesProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (!lines.length) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {title}
      </Text>
      {lines.map((line) => (
        <Text key={line.id} style={{ fontSize: fontSize.sm, color: colors.foreground }}>
          {shoppingMakeText(line)}
        </Text>
      ))}
    </View>
  );
}
