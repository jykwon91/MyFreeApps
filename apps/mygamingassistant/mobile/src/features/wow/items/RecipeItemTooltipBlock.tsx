import { bindText } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { itemStatsBlockLines } from "@mygamingassistant/api-client/wow/lib/itemPages/itemStatsBlockLines";
import { reagentsText, recipeRequiresText, recipeUseText } from "@mygamingassistant/api-client/wow/lib/itemPages/recipeItemText";
import { ITEM_BIND } from "@mygamingassistant/api-client/wow/types/itemPages/itemBind";
import type { RecipeItemTooltipData } from "@mygamingassistant/api-client/wow/types/itemPages/recipeItemTooltipData";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ITEM_MESSAGES, ITEM_SHEET_TEST_IDS } from "../../../constants/wowItems";
import { useWowToneColors } from "../../../hooks/useWowToneColors";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import ItemStatsLine from "./ItemStatsLine";

/**
 * A Pattern / Plans / Formula the Forever item files haven't shown yet, as the game words it: what it needs and teaches, then the
 * item it makes, then the reagents. All of it comes from the profession data; a skill that is only Classic's estimate carries the Classic badge.
 */
export default function RecipeItemTooltipBlock({ data: { recipe, product } }: { data: RecipeItemTooltipData }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  const line = { fontSize: fontSize.md, color: colors.foreground };
  return (
    <View
      accessibilityLabel={ITEM_MESSAGES.recipeLabel}
      style={{ gap: spacing.xs, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={ITEM_SHEET_TEST_IDS.recipe}
    >
      <Text style={{ ...line, fontWeight: "600" }}>{recipe.name}</Text>
      {recipe.bop ? <Text style={line}>{bindText(ITEM_BIND.pickup)}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        <Text style={line}>{recipeRequiresText(recipe)}</Text>
        {recipe.estimated ? <ProvenanceBadge provenance={PROVENANCE.classic} /> : null}
      </View>
      <Text style={{ ...line, color: tones.success }}>{recipeUseText(recipe)}</Text>
      {product ? (
        <View style={{ gap: spacing.xs, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
          {itemStatsBlockLines(product.item, product.facts, { vendorPrice: false }).map((each) => (
            <ItemStatsLine key={each.key} line={each} quality={product.item.quality} />
          ))}
        </View>
      ) : null}
      {recipe.reagents.length > 0 ? <Text style={{ ...line, color: colors.mutedForeground, paddingTop: spacing.xs }}>{reagentsText(recipe.reagents)}</Text> : null}
    </View>
  );
}
