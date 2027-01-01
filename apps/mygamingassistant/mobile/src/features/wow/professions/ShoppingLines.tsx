import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ShoppingMaterialRow from "./ShoppingMaterialRow";

interface ShoppingLinesProps {
  title: string;
  lines: readonly ShoppingLine[];
  place: CraftPlace;
  professionLabel: string;
  costOf: ((line: ShoppingLine) => number | undefined) | undefined;
}

/** One group of the shopping list: count and item, the easiest way to get it under each. */
export default function ShoppingLines({ title, lines, place, professionLabel, costOf }: ShoppingLinesProps) {
  const { colors, fontSize } = useTheme();
  if (!lines.length) return null;
  return (
    <View>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {title}
      </Text>
      {lines.map((line) => (
        <ShoppingMaterialRow costOf={costOf} key={line.id} line={line} place={place} professionLabel={professionLabel} />
      ))}
    </View>
  );
}
