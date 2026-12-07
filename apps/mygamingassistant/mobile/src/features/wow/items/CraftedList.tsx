import { craftedLine, craftedReagentsText } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedText";
import type { CraftedBy } from "@mygamingassistant/api-client/wow/types/itemPages/craftedBy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import SourceRowFrame from "../sources/SourceRowFrame";

/** The recipes that make it: each one's skill and where it is learned (a pattern, a quest or a trainer), and what it takes. */
export default function CraftedList({ crafted }: { crafted: readonly CraftedBy[] }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {crafted.map((recipe) => (
        <SourceRowFrame key={`${recipe.profession}-${recipe.spell}`}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
            <Text style={{ fontWeight: "600" }}>{recipe.recipe}</Text>
            <Text style={{ color: colors.mutedForeground }}> · {craftedLine(recipe)}</Text>
          </Text>
          {recipe.reagents.length > 0 ? (
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground, paddingBottom: spacing.xs }}>{craftedReagentsText(recipe.reagents)}</Text>
          ) : null}
        </SourceRowFrame>
      ))}
    </View>
  );
}
