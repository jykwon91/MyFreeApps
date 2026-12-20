import { auctionValueText } from "@mygamingassistant/api-client/wow/lib/gold/farmCardText";
import { NO_AUCTION_PRICE_TEXT } from "@mygamingassistant/api-client/wow/lib/itemPages/craftedPriceText";
import type { FarmLine } from "@mygamingassistant/api-client/wow/types/gold/farmLine";
import type { FarmPart } from "@mygamingassistant/api-client/wow/types/gold/farmPart";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GOLD_ITEM_ICON_SIZE, GOLD_TEST_IDS } from "../../../constants/wowGold";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

const PUNCTUATION_START = /^[,.;:)]/;

/** The words between pieces: the row's gap is the space, so a mark that follows an item (", another 2s") closes up to it. */
function Words({ part, isMuted }: { part: Extract<FarmPart, { kind: "text" }>; isMuted: boolean }) {
  const { colors, spacing, fontSize } = useTheme();
  const text = part.text.trim();
  return (
    <Text style={{ flexShrink: 1, marginLeft: PUNCTUATION_START.test(text) ? -spacing.xs : 0, fontSize: fontSize.sm, fontWeight: part.strong ? "600" : "400", color: isMuted ? colors.mutedForeground : colors.foreground }}>
      {text}
    </Text>
  );
}

function Part({ part, isMuted }: { part: FarmPart; isMuted: boolean }) {
  const { colors, fontSize } = useTheme();
  if (part.kind === "text") return <Words isMuted={isMuted} part={part} />;
  // A farm's cloth or skin has no item id (0) when the farm gives none: the name alone then.
  if (part.kind === "item") {
    return part.item.id > 0 ? (
      <ItemNameWithIcon isInline itemId={part.item.id} name={part.item.name} size={GOLD_ITEM_ICON_SIZE} />
    ) : (
      <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{part.item.name}</Text>
    );
  }
  if (part.copper === undefined) return <Text style={{ fontSize: fontSize.sm, fontStyle: "italic", color: colors.mutedForeground }}>{`(${NO_AUCTION_PRICE_TEXT})`}</Text>;
  return <Text style={{ flexShrink: 1, fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{auctionValueText(part.copper).trim()}</Text>;
}

/** One line of a farm card: its words with each item shown with its icon, wrapping as a sentence would. */
export default function GoldFarmLine({ line }: { line: FarmLine }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.xs }} testID={GOLD_TEST_IDS.farmLine}>
      {line.parts.map((part, index) => (
        <Part isMuted={line.muted === true} key={index} part={part} />
      ))}
    </View>
  );
}
