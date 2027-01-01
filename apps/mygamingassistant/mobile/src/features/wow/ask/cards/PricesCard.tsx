import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_LIVE } from "@mygamingassistant/api-client/wow/data/ask/askLiveStates";
import { priceHouseLabel } from "@mygamingassistant/api-client/wow/prices/priceHouseLabel";
import type { AskPricesCard } from "@mygamingassistant/api-client/wow/types/ask/askPricesCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_ICON_SIZE } from "../../../../constants/wowAsk";
import ItemNameWithIcon from "../../items/ItemNameWithIcon";
import PriceCredit from "../../prices/PriceCredit";
import AskCard from "./AskCard";
import AskCardLink from "./AskCardLink";

/**
 * Auction prices for what was asked, always with whose auction house they're from and when Blizzard listed them (warning
 * when they're old); a plain line when there are none or they didn't load.
 */
export default function PricesCard({ card }: { card: AskPricesCard }) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const failed = card.state === ASK_LIVE.error;
  return (
    <AskCard heading={ASK_COPY.pricesHeading(priceHouseLabel(card.house))}>
      {failed ? <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{ASK_COPY.pricesFailed}</Text> : null}
      {card.rows.map((row) => (
        <View key={row.itemId} style={{ gap: spacing.xs }}>
          <ItemNameWithIcon itemId={row.itemId} name={row.name} size={ASK_ICON_SIZE} />
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{row.price}</Text>
          <Text style={muted}>{ASK_COPY.onSale(row.onSale)}</Text>
        </View>
      ))}
      {card.total > card.rows.length ? <Text style={muted}>{ASK_COPY.itemsMore(card.total, card.rows.length)}</Text> : null}
      {failed ? null : <PriceCredit hasPrices={card.state === ASK_LIVE.ready} house={card.house} key={card.sourceUpdatedAt ?? "none"} sourceUpdatedAt={card.sourceUpdatedAt} />}
      <AskCardLink href={card.pageHref} label={ASK_COPY.openAuctionHouse} />
    </AskCard>
  );
}
