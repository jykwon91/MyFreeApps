import { formatCost, formatNet } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { CRAFT_PROFIT_COPY } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftRouteModeOptions";
import { rowSaleNote } from "@mygamingassistant/api-client/wow/lib/professions/rowSaleNote";
import type { RowSale } from "@mygamingassistant/api-client/wow/types/auctionHouse/rowSale";
import type { ResolvedCraftStep } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS, PROFESSION_CHIP_ICON_SIZE } from "../../../constants/wowProfessions";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

/** A Most profit row's money: what the materials cost, what the made items sell for after the house's cut, and the net (a profit in the success colour, a cost plain). */
export default function CraftRowProfit({ entry, sale }: { entry: Pick<ResolvedCraftStep, "recipe" | "crafts">; sale: RowSale }) {
  const { colors, spacing, fontSize } = useTheme();
  const { recipe, crafts } = entry;
  const net = sale.materials - sale.sells;
  const isProfit = Math.round(net) < 0;
  const made = recipe.creates ? Math.ceil(crafts) * recipe.creates.count : 0;
  const note = rowSaleNote(sale, made);
  const line = { fontSize: fontSize.sm, color: colors.foreground };
  return (
    <View style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.profit}>
      {recipe.creates ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.xs }}>
          <Text style={{ ...line, color: colors.mutedForeground }}>{PROFESSIONS_MESSAGES.makes(made)}</Text>
          <ItemNameWithIcon isInline itemId={recipe.creates.id} name={recipe.creates.name} size={PROFESSION_CHIP_ICON_SIZE} weight="600" />
        </View>
      ) : null}
      <Text style={line}>
        <Text style={{ color: colors.mutedForeground }}>{`${CRAFT_PROFIT_COPY.materials} `}</Text>
        {formatCost(sale.materials)}
        <Text style={{ color: colors.mutedForeground }}>{`  ${CRAFT_PROFIT_COPY.sells} `}</Text>
        {sale.sells > 0 ? formatCost(sale.sells) : PROFESSIONS_MESSAGES.sellsNothing}
      </Text>
      <Text style={{ ...line, fontWeight: "600" }}>
        <Text style={{ color: colors.mutedForeground }}>{`${CRAFT_PROFIT_COPY.net} `}</Text>
        <Text style={{ color: isProfit ? colors.positiveText : colors.foreground }} testID={PROFESSIONS_TEST_IDS.profitNet}>
          {formatNet(net)}
        </Text>
      </Text>
      {note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{note}</Text> : null}
    </View>
  );
}
