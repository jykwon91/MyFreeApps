import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { HERB_CHEAP_REASON } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { herbPriceTexts, herbSpotLine } from "@mygamingassistant/api-client/wow/lib/gold/herbRowText";
import type { HerbGoldRow } from "@mygamingassistant/api-client/wow/types/gold/herbGoldRow";
import { HERB_VERDICT } from "@mygamingassistant/api-client/wow/types/gold/herbVerdict";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_CHEAP_OPACITY, GOLD_ITEM_ICON_SIZE, GOLD_TEST_IDS } from "../../../constants/wowGold";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import PriceValue from "../prices/PriceValue";
import DirectionsLink from "../shared/DirectionsLink";
import GoldHerbOtherSpots from "./GoldHerbOtherSpots";

interface GoldHerbRowProps {
  row: HerbGoldRow;
  rank: number;
  /** False while the prices didn't load: "no auction price" would then wrongly say nobody is selling it. */
  showPrice: boolean;
}

/**
 * One herb to pick for gold: its name, then its auction price and the subzone with the most of it (with its coordinates), then where else it grows.
 * A herb that sells cheap has everything under its name drawn fainter; the name and its badge keep full contrast.
 */
export default function GoldHerbRow({ row, rank, showPrice }: GoldHerbRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isCheap = row.verdict === HERB_VERDICT.cheap;
  const price = herbPriceTexts(row);
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={GOLD_TEST_IDS.herbRow}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.mutedForeground }}>{`${rank}.`}</Text>
        <View style={{ flex: 1 }}>
          <ItemNameWithIcon itemId={row.itemId} name={row.name} size={GOLD_ITEM_ICON_SIZE} />
        </View>
      </View>
      {isCheap ? (
        <View
          accessible
          accessibilityHint={HERB_CHEAP_REASON}
          accessibilityLabel={GOLD_COPY.herbs.cheap}
          style={{ alignSelf: "flex-start", paddingHorizontal: spacing.sm, borderWidth: 1, borderRadius: radius.full, borderColor: colors.border }}
          testID={GOLD_TEST_IDS.herbCheap}
        >
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GOLD_COPY.herbs.cheap}</Text>
        </View>
      ) : null}
      <View style={{ gap: spacing.sm, opacity: isCheap ? GOLD_CHEAP_OPACITY : 1 }}>
        {showPrice ? (
          <View style={{ gap: spacing.xs }} testID={GOLD_TEST_IDS.herbPrice}>
            <PriceValue copper={row.copper} suffix="each" />
            {price ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{price.where}</Text> : null}
            {price?.cheapest ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{price.cheapest}</Text> : null}
          </View>
        ) : null}
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{herbSpotLine(row)}</Text>
        <DirectionsLink name={`${row.name} in ${row.spot.zoneName}`} spot={row.spot} />
        <GoldHerbOtherSpots herb={row.name} others={row.others} />
      </View>
    </View>
  );
}
