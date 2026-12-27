import { bisBadgeText } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionBisCopy";
import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { itemLabel } from "@mygamingassistant/api-client/wow/prices/auctionFormat";
import type { BisPick } from "@mygamingassistant/api-client/wow/types/auctionHouse/bisPick";
import type { AuctionPrice } from "@mygamingassistant/api-client/wow/types/auctionPrice";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { AUCTION_MESSAGES, AUCTION_ROW_ICON_SIZE, AUCTION_ROW_NAME_LINES, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import { auctionFigures } from "../../../utils/auctionFigures";
import AuctionBisBadge from "./AuctionBisBadge";
import GameIcon from "../shared/GameIcon";
import LinkRow from "../shared/LinkRow";

interface AuctionRowProps {
  item: AuctionPrice;
  /** Null until the icon map has loaded (or if it can't): the frame shows empty, and the name has no quality colour. */
  icons: WowIconFile | null;
  onPress: (item: AuctionPrice) => void;
  /** Set while the top-picks filter is on and this item is one of the picks. */
  bisPick: BisPick | null;
}

/** One item on the house: icon, name in its quality colour, market value, and the cheapest listing with how many are on sale. A tap opens its details sheet. */
function AuctionRow({ item, icons, onPress, bisPick }: AuctionRowProps) {
  const { colors, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const icon = icons ? itemIcon(item.itemId, icons) : null;
  const name = itemLabel(item.name, item.itemId);
  const { marketValue, cheapest, onSale } = auctionFigures(item);
  const spoken = [
    name,
    icon?.quality ? QUALITY_LABELS[icon.quality] : null,
    `${AUCTION_MESSAGES.marketValue} ${marketValue.spoken}`,
    `${AUCTION_MESSAGES.cheapest} ${cheapest.spoken}`,
    onSale.spoken,
    bisPick ? bisBadgeText(bisPick) : null,
    bisPick?.needs,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <View testID={AUCTION_TEST_IDS.row}>
      <LinkRow isRuled label={spoken} leading={<GameIcon icon={icon} kind="item" size={AUCTION_ROW_ICON_SIZE} />} onPress={() => onPress(item)}>
        <Text numberOfLines={AUCTION_ROW_NAME_LINES} style={{ fontSize: fontSize.md, fontWeight: "600", color: icon?.quality ? qualityColors[icon.quality] : colors.foreground }}>
          {name}
        </Text>
        <Text style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>{marketValue.text}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {AUCTION_MESSAGES.cheapest} {cheapest.text} · {onSale.text}
        </Text>
        {bisPick ? <AuctionBisBadge pick={bisPick} /> : null}
      </LinkRow>
    </View>
  );
}

export default memo(AuctionRow);
