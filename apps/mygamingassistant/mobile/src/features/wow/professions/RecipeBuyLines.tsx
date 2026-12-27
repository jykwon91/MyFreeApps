import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { RECIPE_VENDOR_TEXT } from "@mygamingassistant/api-client/wow/data/recipeVendors/recipeVendorText";
import { stockLabel } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { nearestBuys } from "@mygamingassistant/api-client/wow/lib/recipeVendors/nearestBuys";
import { buyLineDetail } from "@mygamingassistant/api-client/wow/lib/recipeVendors/vendorText";
import type { RecipeBuy } from "@mygamingassistant/api-client/wow/types/recipeVendors/recipeBuy";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_CHIP_ICON_SIZE, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import DirectionsLink from "../shared/DirectionsLink";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface RecipeBuyLinesProps {
  buys: readonly RecipeBuy[];
  place: VendorPlace;
}

/** On a route row: "Buy Recipe: Roast Raptor from <nearest vendor>" with price, stock, distance and Directions, one line per recipe. */
export default function RecipeBuyLines({ buys, place }: RecipeBuyLinesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const lines = nearestBuys(buys, place);
  if (lines.length === 0) return null;
  const markNearest = lines.length > 1 && place.here !== null;
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View accessibilityLabel={RECIPE_VENDOR_TEXT.buyRecipeLabel} style={{ gap: spacing.sm }}>
      {lines.map((line, index) => {
        const icon = <GameIcon icon={icons ? itemIcon(line.buy.itemId, icons) : null} kind="item" size={PROFESSION_CHIP_ICON_SIZE} />;
        if (line.kind === "otherFaction") {
          return (
            <View key={line.buy.itemId} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <Text style={muted}>{RECIPE_VENDOR_TEXT.onlyOtherSells(FACTION_NAME[line.faction])}</Text>
              {icon}
              <Text style={muted}>{`${line.buy.name}.`}</Text>
            </View>
          );
        }
        const { vendor, yards } = line.near;
        return (
          <View key={line.buy.itemId} style={{ gap: spacing.xs }} testID={PROFESSIONS_TEST_IDS.buyLine}>
            {markNearest && index === 0 ? (
              <View style={{ alignSelf: "flex-start" }}>
                <Chip label={RECIPE_VENDOR_TEXT.nearest} />
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{RECIPE_VENDOR_TEXT.buy}</Text>
              {icon}
              <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{line.buy.name}</Text>
              <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{RECIPE_VENDOR_TEXT.from}</Text>
              <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{vendor.name}</Text>
            </View>
            <Text style={muted}>{buyLineDetail(vendor, line.buy.sources.price, yards)}</Text>
            {vendor.limited ? (
              <View style={{ alignSelf: "flex-start" }}>
                <Chip label={RECIPE_VENDOR_TEXT.limited(stockLabel(vendor))} />
              </View>
            ) : null}
            <DirectionsLink name={vendor.name} spot={vendor} />
          </View>
        );
      })}
    </View>
  );
}
