import { describeAmount, describeWay } from "@mygamingassistant/api-client/wow/food/restoreText";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { RestoreOption } from "@mygamingassistant/api-client/wow/types/restoreOption";
import type { RestoreTrack } from "@mygamingassistant/api-client/wow/types/restoreTrack";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import { restoreAuctionText } from "../../../utils/foodPriceText";
import PriceSlot from "../professionTiers/PriceSlot";
import FoodItemName from "./FoodItemName";

interface RestoreOptionRowProps {
  option: RestoreOption;
  track: RestoreTrack;
  faction: PlayerFaction;
  sources: ItemSources;
  /** Auction house price in copper; undefined = not listed, null = prices not here (yet). */
  auctionCopper: number | undefined | null;
  /** True while the prices come: a loading bar stands where the price will be. */
  isLoading: boolean;
}

/** One option: the item, what it restores, how to get it, and its auction price when we have one. */
export default function RestoreOptionRow({ option, track, faction, sources, auctionCopper, isLoading }: RestoreOptionRowProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const price = auctionCopper === null ? null : restoreAuctionText(auctionCopper);
  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={FOOD_TEST_IDS.restoreOption}>
      <FoodItemName itemId={option.id} name={option.name} />
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{describeAmount(option, track)}</Text>
      <Text style={muted}>{FOOD_MESSAGES.optionFacts(option.level, describeWay(option, sources, faction))}</Text>
      {option.way === "mage" ? null : (
        <PriceSlot fontSize={fontSize.sm} isLoading={isLoading} width="45%">
          {price ? (
            <Text accessibilityLabel={price.spoken} style={muted}>
              {price.text}
            </Text>
          ) : null}
        </PriceSlot>
      )}
    </View>
  );
}
