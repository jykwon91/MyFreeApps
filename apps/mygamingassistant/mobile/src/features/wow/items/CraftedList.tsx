import { craftedLine } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedText";
import type { CraftedBy } from "@mygamingassistant/api-client/wow/types/itemPages/craftedBy";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import PriceStatusLine from "../prices/PriceStatusLine";
import ReagentLine from "../prices/ReagentLine";
import SourceRowFrame from "../sources/SourceRowFrame";

const WITHOUT_PRICES = "showing the recipes without prices";

/** The recipes that make it: each one's skill and where it is learned (a pattern, a quest or a trainer), and what it takes, with each material's auction price. */
export default function CraftedList({ crafted }: { crafted: readonly CraftedBy[] }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <PriceStatusLine withoutPrices={WITHOUT_PRICES} />
      {crafted.map((recipe) => (
        <SourceRowFrame key={`${recipe.profession}-${recipe.spell}`}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
            <Text style={{ fontWeight: "600" }}>{recipe.recipe}</Text>
            <Text style={{ color: colors.mutedForeground }}> · {craftedLine(recipe)}</Text>
          </Text>
          {recipe.reagents.length > 0 ? <ReagentLine reagents={recipe.reagents} /> : null}
        </SourceRowFrame>
      ))}
    </View>
  );
}
