import { auctionPriceTag } from "@mygamingassistant/api-client/wow/prices/auctionPriceTag";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import type { CraftedReagent } from "@mygamingassistant/api-client/wow/types/itemPages/craftedReagent";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { priceParts } from "../../../utils/priceParts";
import PriceValue from "./PriceValue";

const SEPARATOR = " · ";

/**
 * What a recipe takes, "2 × Linen Cloth · ~48s for 2", with each material's auction price (nothing while prices load or
 * if they failed: the section's status line says why). The spoken label sits on the whole line: Android's screen reader
 * doesn't read a label set on text nested inside other text.
 */
export default function ReagentLine({ reagents }: { reagents: readonly CraftedReagent[] }) {
  const { colors, spacing, fontSize } = useTheme();
  const { prices } = useAuctionPrices();
  const priced = reagents.map((reagent) => ({ reagent, price: prices ? auctionPriceTag(prices, reagent.id, reagent.count) : null }));
  const spoken = priced
    .map(({ reagent, price }) => [`${reagent.count} ${reagent.name}`, price ? priceParts(price.copper, price.suffix).spoken : null].filter(Boolean).join(", "))
    .join(", ");
  return (
    <Text accessibilityLabel={spoken} style={{ fontSize: fontSize.sm, color: colors.mutedForeground, paddingBottom: spacing.xs }}>
      {priced.map(({ reagent, price }, index) => (
        <Text key={reagent.id}>
          {index > 0 ? ", " : ""}
          {reagent.count} × {reagent.name}
          {price ? SEPARATOR : ""}
          {price ? <PriceValue copper={price.copper} suffix={price.suffix} /> : null}
        </Text>
      ))}
    </Text>
  );
}
